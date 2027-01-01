import { randomInt } from "node:crypto";
import { ObjectId, type Db, type Document, type WithId } from "mongodb";
import { logAuditEvent } from "./auditLog";
import { getEffectivePlan, type TrialUser } from "./trial";
import { getTrialForUser, updateTrialRecord } from "./trialRecords";
import {
  displayCountry,
  escapeTelegramHtml as esc,
  formatPlanName,
  getCountryFlag,
  type NotificationEnv,
} from "./telegramNotifications";
import { buildUserSummary, loadActivityRows, PAYMENTS_TO_READ, type SummaryPayment } from "./telegramUserSummary";
import { loadUserEngagement, scoreUserEngagement } from "./userEngagement";

/**
 * Per-user lookups and edits for the admin Telegram bot.
 *
 * - Lookups (/find, /user, /payments, /devices, /emails) and every edit need the sender's Telegram
 *   user id to be listed in TELEGRAM_ADMIN_USER_IDS.
 * - Edits never run directly: they are saved as a pending action and only executed when the same
 *   person sends /confirm <code> within 5 minutes. Each executed edit is written to audit_events.
 * - Admin accounts cannot be edited from here, and there are no delete, role or money commands.
 */

const PENDING_COLLECTION = "telegram_bot_pending";
const PENDING_TTL_MS = 5 * 60_000;
const PAID_STATUSES = ["success", "paid", "completed", "succeeded", "successful"];

export interface CommandContext {
  fromId: string;
  chatId: string;
  env: NotificationEnv;
}

type PendingType =
  | "setemail" | "setname" | "setchurch" | "setcountry" | "verifyemail"
  | "suspend" | "unsuspend" | "logout" | "extendtrial";

interface PendingAction {
  code: string;
  fromId: string;
  type: PendingType;
  userId: string;
  params: Record<string, string | number>;
  summary: string;
  expiresAt: Date;
  createdAt: Date;
}

const LOOKUP_COMMANDS = new Set(["find", "user", "payments", "devices", "emails"]);
const WRITE_COMMANDS = new Set([
  "setemail", "setname", "setchurch", "setcountry", "verifyemail",
  "suspend", "unsuspend", "logout", "extendtrial",
]);

export const USER_COMMAND_HELP: Array<[string, string]> = [
  ["/find text", "Search by name, email, church, phone or referral code"],
  ["/user email|id|name", "Short summary: who they are, activity score, what they did, payments"],
  ["/payments user", "Last 10 payments for a user"],
  ["/devices user", "Devices registered to a user"],
  ["/emails user", "Last emails we sent a user"],
  ["/setemail user new@email", "Change a user's email"],
  ["/setname user New Name", "Change a user's name"],
  ["/setchurch user Church Name", "Change a user's church name"],
  ["/setcountry user NG", "Change a user's country (2-letter code)"],
  ["/verifyemail user", "Mark a user's email as verified"],
  ["/extendtrial user days", "Add days to an active trial (1-90)"],
  ["/suspend user [reason]", "Suspend an account and sign it out"],
  ["/unsuspend user", "Restore a suspended account"],
  ["/logout user", "Sign a user out of every device"],
  ["/confirm code · /cancel", "Run or drop the edit waiting for you"],
];

export function adminUserIds(env: NotificationEnv): string[] {
  return (env.TELEGRAM_ADMIN_USER_IDS || "").split(",").map((v) => v.trim()).filter(Boolean);
}

export function isAdminUser(fromId: unknown, env: NotificationEnv): boolean {
  return adminUserIds(env).includes(String(fromId));
}

export function isUserCommand(command: string): boolean {
  return LOOKUP_COMMANDS.has(command) || WRITE_COMMANDS.has(command) || command === "confirm" || command === "cancel";
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function label(u: Document): string {
  return String(u.churchName || u.name || u.email || "Unknown").trim();
}

function short(u: WithId<Document>): string {
  const flag = u.country ? `${getCountryFlag(String(u.country))} ` : "";
  return `${flag}<b>${esc(label(u))}</b> · ${esc(String(u.email || "no email"))} · ${esc(formatPlanName(String(u.plan || "free")))}\n   <code>${u._id.toString()}</code>`;
}

async function searchUsers(db: Db, query: string, limit = 10): Promise<WithId<Document>[]> {
  const q = query.trim();
  if (!q) return [];
  if (ObjectId.isValid(q) && q.length === 24) {
    const byId = await db.collection("users").findOne({ _id: new ObjectId(q) });
    if (byId) return [byId];
  }
  if (q.includes("@") && !/\s/.test(q)) {
    const exact = await db.collection("users").findOne({ email: q.toLowerCase() });
    if (exact) return [exact];
  }
  const re = new RegExp(escapeRegex(q), "i");
  return db.collection("users").find({
    status: { $ne: "deleted" },
    $or: [
      { name: re }, { email: re }, { churchName: re }, { phone: re }, { referralCode: re },
    ],
  }).limit(limit).toArray();
}

/** Resolves a reference to exactly one user, or returns a message to show instead. */
async function resolveOne(db: Db, ref: string): Promise<{ user: WithId<Document> } | { message: string }> {
  if (!ref.trim()) return { message: "Tell me which user (email, id or name)." };
  const found = await searchUsers(db, ref, 6);
  if (found.length === 0) return { message: `No user found for “${esc(ref)}”.` };
  if (found.length > 1) {
    return { message: `More than one match for “${esc(ref)}”. Use the email or id:\n\n${found.map(short).join("\n")}` };
  }
  return { user: found[0] };
}

// ── Lookups ─────────────────────────────────────────────────────────────────

async function cmdFind(db: Db, args: string[]): Promise<string> {
  const q = args.join(" ");
  if (!q) return "Usage: <code>/find name, email, church or phone</code>";
  const users = await searchUsers(db, q, 10);
  if (!users.length) return `No users found for “${esc(q)}”.`;
  return [`🔎 <b>${users.length} match${users.length === 1 ? "" : "es"}</b> for “${esc(q)}”`, "", ...users.map(short)].join("\n");
}

async function cmdUser(db: Db, args: string[]): Promise<string> {
  const r = await resolveOne(db, args.join(" "));
  if ("message" in r) return r.message;
  const u = r.user;
  const id = u._id.toString();
  const now = new Date();
  const since7 = new Date(now.getTime() - 7 * 86400_000);
  const [trial, payments, activity, engagements, errors7, referrals, sub] = await Promise.all([
    getTrialForUser(id).catch(() => null),
    db.collection<SummaryPayment & Document>("billing_transactions").find(
      { userId: id, status: { $in: PAID_STATUSES }, amount: { $gt: 0 } },
      { projection: { amount: 1, currency: 1, plan: 1, planName: 1, billingCycle: 1, paidAt: 1, createdAt: 1 } },
    ).sort({ createdAt: -1 }).limit(PAYMENTS_TO_READ).toArray(),
    // Not caught: "no activity" must never be shown when the activity could not be read.
    loadActivityRows(db, id, now),
    loadUserEngagement(db, [id], now),
    db.collection("error_logs").countDocuments({ userId: id, createdAt: { $gte: since7 } }).catch(() => 0),
    db.collection("referrals").countDocuments({ referrerUserId: id }).catch(() => 0),
    db.collection("subscriptions").findOne({ userId: id }, { sort: { createdAt: -1 }, projection: { currentPeriodEnd: 1 } }).catch(() => null),
  ]);
  const engagement = engagements.get(id) ?? null;
  const planEndsAt = u.adminManagedSubscription?.active && u.adminManagedSubscription.expiresAt
    ? u.adminManagedSubscription.expiresAt
    : u.adminTemporaryPlan?.active && u.adminTemporaryPlan.expiresAt
      ? u.adminTemporaryPlan.expiresAt
      : u.subscriptionExpiresAt || sub?.currentPeriodEnd;

  return buildUserSummary({
    name: u.name,
    churchName: u.churchName,
    email: u.email,
    emailVerified: Boolean(u.emailVerified),
    phone: u.phone,
    country: u.country,
    isAdmin: u.role === "admin",
    suspended: u.isActive === false,
    suspensionReason: u.suspensionReason,
    joinedAt: u.createdAt || u.signupDate,
    activeAt: [u.lastActive, u.lastLogin, engagement?.month.lastUseAt],
    plan: getEffectivePlan(u as TrialUser),
    planEndsAt,
    trial,
    activity,
    engagement,
    score: engagement ? scoreUserEngagement(engagement) : null,
    payments,
    referrals,
    errors7,
  }, now);
}

async function cmdPayments(db: Db, args: string[]): Promise<string> {
  const r = await resolveOne(db, args.join(" "));
  if ("message" in r) return r.message;
  const id = r.user._id.toString();
  const txns = await db.collection("billing_transactions").find({ userId: id }).sort({ createdAt: -1 }).limit(10).toArray();
  if (!txns.length) return `${esc(label(r.user))} has no payments.`;
  const lines = [`💳 <b>${esc(label(r.user))}</b> — last ${txns.length}`];
  for (const t of txns) {
    lines.push(`• ${esc(String(t.createdAt).slice(0, 10))} · ${esc(`${t.currency || ""} ${t.amount}`.trim())} · ${esc(formatPlanName(String(t.plan || "")))} ${esc(String(t.billingCycle || ""))} · ${esc(String(t.status))} · ${esc(String(t.paymentProvider || "?"))}`);
  }
  return lines.join("\n");
}

async function cmdDevices(db: Db, args: string[]): Promise<string> {
  const r = await resolveOne(db, args.join(" "));
  if ("message" in r) return r.message;
  const id = r.user._id.toString();
  const devices = await db.collection("devices").find({ userId: id, status: { $ne: "deleted" } }).limit(15).toArray();
  if (!devices.length) return `${esc(label(r.user))} has no devices.`;
  const lines = [`💻 <b>${esc(label(r.user))}</b> — ${devices.length} device${devices.length === 1 ? "" : "s"}`];
  for (const d of devices) {
    lines.push(`• ${esc(String(d.name || d.deviceName || d.hostname || d.platform || "Device"))} · ${esc(String(d.os || d.platform || ""))} · v${esc(String(d.appVersion || "?"))} · seen ${esc(String(d.lastSeen || "never").slice(0, 16).replace("T", " "))}`);
  }
  return lines.join("\n");
}

async function cmdEmails(db: Db, args: string[]): Promise<string> {
  const r = await resolveOne(db, args.join(" "));
  if ("message" in r) return r.message;
  const email = String(r.user.email || "").toLowerCase();
  const logs = await db.collection("email_logs").find({
    $or: [{ userId: r.user._id.toString() }, ...(email ? [{ to: email }, { recipientEmail: email }] : [])],
  }).sort({ createdAt: -1 }).limit(8).toArray();
  if (!logs.length) return `No emails logged for ${esc(label(r.user))}.`;
  const lines = [`✉️ <b>${esc(label(r.user))}</b> — last ${logs.length}`];
  for (const l of logs) {
    lines.push(`• ${esc(String(l.createdAt).slice(0, 16).replace("T", " "))} · ${esc(String(l.subject || l.template || "email").slice(0, 60))} · ${esc(String(l.status || "?"))}`);
  }
  return lines.join("\n");
}

// ── Edits (staged, then /confirm) ───────────────────────────────────────────

async function stage(
  db: Db, ctx: CommandContext, user: WithId<Document>,
  type: PendingType, params: Record<string, string | number>, summary: string,
): Promise<string> {
  if (user.role === "admin") {
    return "🛡 That is an admin account. Admin accounts can only be changed from the dashboard.";
  }
  const col = db.collection<PendingAction>(PENDING_COLLECTION);
  await col.deleteMany({ fromId: ctx.fromId }); // one waiting edit per person
  const code = String(randomInt(1000, 10000));
  const now = new Date();
  await col.insertOne({
    code, fromId: ctx.fromId, type, userId: user._id.toString(), params, summary,
    expiresAt: new Date(now.getTime() + PENDING_TTL_MS), createdAt: now,
  });
  return [
    "⚠️ <b>Please confirm</b>",
    summary,
    "",
    `Send <code>/confirm ${code}</code> within 5 minutes to apply it, or /cancel.`,
  ].join("\n");
}

async function stageEdit(db: Db, ctx: CommandContext, command: string, args: string[]): Promise<string> {
  const [ref, ...rest] = args;
  const r = await resolveOne(db, ref || "");
  if ("message" in r) return r.message;
  const u = r.user;
  const who = `<b>${esc(label(u))}</b> (${esc(String(u.email || u._id))})`;
  const value = rest.join(" ").trim();

  switch (command) {
    case "setemail": {
      const email = value.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Usage: <code>/setemail user new@email.com</code>";
      const taken = await db.collection("users").findOne({ email, _id: { $ne: u._id } }, { projection: { _id: 1 } });
      if (taken) return `❌ ${esc(email)} already belongs to another account.`;
      return stage(db, ctx, u, "setemail", { email }, `Change email of ${who}\nfrom <code>${esc(String(u.email || "—"))}</code>\nto <code>${esc(email)}</code>\n(they will be signed out everywhere)`);
    }
    case "setname":
      if (!value || value.length > 100) return "Usage: <code>/setname user New Name</code>";
      return stage(db, ctx, u, "setname", { name: value }, `Change name of ${who} to <b>${esc(value)}</b>`);
    case "setchurch":
      if (!value || value.length > 120) return "Usage: <code>/setchurch user Church Name</code>";
      return stage(db, ctx, u, "setchurch", { churchName: value }, `Change church name of ${who} to <b>${esc(value)}</b>`);
    case "setcountry": {
      const code = value.toUpperCase();
      if (!/^[A-Z]{2}$/.test(code)) return "Usage: <code>/setcountry user NG</code> (2-letter code)";
      return stage(db, ctx, u, "setcountry", { country: code }, `Change country of ${who} to ${getCountryFlag(code)} ${esc(displayCountry(code))}`);
    }
    case "verifyemail":
      return stage(db, ctx, u, "verifyemail", {}, `Mark the email of ${who} as verified`);
    case "extendtrial": {
      const days = Number(value);
      if (!Number.isInteger(days) || days < 1 || days > 90) return "Usage: <code>/extendtrial user days</code> (1-90)";
      const trial = await getTrialForUser(u._id.toString());
      if (!trial || trial.status !== "active") return `${esc(label(u))} has no active trial to extend.`;
      return stage(db, ctx, u, "extendtrial", { days }, `Add <b>${days} day${days === 1 ? "" : "s"}</b> to the trial of ${who}\n(now ends ${esc(trial.endsAt.slice(0, 10))})`);
    }
    case "suspend":
      return stage(db, ctx, u, "suspend", { reason: value || "Suspended by admin" }, `<b>Suspend</b> ${who} and sign them out\nReason: ${esc(value || "Suspended by admin")}`);
    case "unsuspend":
      return stage(db, ctx, u, "unsuspend", {}, `Restore access for ${who}`);
    case "logout":
      return stage(db, ctx, u, "logout", {}, `Sign ${who} out of every device`);
    default:
      return "Unknown edit.";
  }
}

async function applyPending(db: Db, p: PendingAction, ctx: CommandContext): Promise<string> {
  const users = db.collection("users");
  const _id = new ObjectId(p.userId);
  const now = new Date();
  const adminId = `telegram:${ctx.fromId}`;
  const current = await users.findOne({ _id });
  if (!current) return "That user no longer exists.";
  if (current.role === "admin") return "🛡 That account is an admin account. Nothing changed.";

  let auditAction: "profile_update" | "account_suspend" | "account_unsuspend" | "force_logout" | "trial_action" = "profile_update";
  const details: Record<string, unknown> = { via: "telegram", type: p.type };

  switch (p.type) {
    case "setemail": {
      const email = String(p.params.email);
      const taken = await users.findOne({ email, _id: { $ne: _id } }, { projection: { _id: 1 } });
      if (taken) return `❌ ${esc(email)} was taken in the meantime. Nothing changed.`;
      await users.updateOne({ _id }, { $set: { email, updatedAt: now }, $inc: { tokenVersion: 1 } });
      await db.collection("loginCodes").deleteMany({ userId: p.userId }).catch(() => undefined);
      details.from = current.email; details.to = email;
      break;
    }
    case "setname":
      await users.updateOne({ _id }, { $set: { name: String(p.params.name), updatedAt: now } });
      details.from = current.name; details.to = p.params.name;
      break;
    case "setchurch":
      await users.updateOne({ _id }, { $set: { churchName: String(p.params.churchName), updatedAt: now } });
      details.from = current.churchName; details.to = p.params.churchName;
      break;
    case "setcountry":
      await users.updateOne({ _id }, { $set: { country: String(p.params.country), updatedAt: now } });
      details.from = current.country; details.to = p.params.country;
      break;
    case "verifyemail":
      await users.updateOne({ _id }, { $set: { emailVerified: true, updatedAt: now } });
      break;
    case "suspend":
      auditAction = "account_suspend";
      await users.updateOne({ _id }, {
        $set: { isActive: false, suspendedAt: now.toISOString(), suspendedBy: adminId, suspensionReason: String(p.params.reason), updatedAt: now },
        $inc: { tokenVersion: 1 },
      });
      details.reason = p.params.reason;
      break;
    case "unsuspend":
      auditAction = "account_unsuspend";
      await users.updateOne({ _id }, {
        $set: { isActive: true, unsuspendedAt: now.toISOString(), unsuspendedBy: adminId, updatedAt: now },
        $unset: { suspendedAt: "", suspendedBy: "", suspensionReason: "" },
      });
      break;
    case "logout":
      auditAction = "force_logout";
      await users.updateOne({ _id }, { $inc: { tokenVersion: 1 }, $set: { updatedAt: now } });
      await db.collection("devices").updateMany(
        { userId: p.userId, status: { $ne: "deleted" } },
        { $set: { forceDisconnectAt: now, forceDisconnectBy: adminId } },
      );
      await db.collection("loginCodes").deleteMany({ userId: p.userId }).catch(() => undefined);
      break;
    case "extendtrial": {
      auditAction = "trial_action";
      const trial = await getTrialForUser(p.userId);
      if (!trial || trial.status !== "active" || !trial.endsAt || !trial._id) return "The trial is no longer active. Nothing changed.";
      const addDays = Number(p.params.days);
      const endsAt = new Date(new Date(trial.endsAt).getTime() + addDays * 86400_000).toISOString();
      await updateTrialRecord(trial._id.toString(), {
        endsAt,
        extendedDays: (trial.extendedDays || 0) + addDays,
        extensionCount: (trial.extensionCount || 0) + 1,
        lastModifiedBy: adminId,
      });
      details.days = addDays; details.newEndsAt = endsAt;
      break;
    }
  }

  await logAuditEvent({ adminId, action: auditAction, targetUserId: p.userId, details, timestamp: now });
  return `✅ Done.\n${p.summary}`;
}

async function cmdConfirm(db: Db, ctx: CommandContext, args: string[]): Promise<string> {
  const code = (args[0] || "").trim();
  if (!code) return "Usage: <code>/confirm 1234</code>";
  const p = await db.collection<PendingAction>(PENDING_COLLECTION).findOneAndDelete({
    fromId: ctx.fromId, code, expiresAt: { $gt: new Date() },
  });
  if (!p) return "No waiting edit with that code (it may have expired). Start it again.";
  return applyPending(db, p, ctx);
}

async function cmdCancel(db: Db, ctx: CommandContext): Promise<string> {
  const res = await db.collection(PENDING_COLLECTION).deleteMany({ fromId: ctx.fromId });
  return res.deletedCount ? "Cancelled. Nothing was changed." : "Nothing was waiting.";
}

/** Returns the reply for a user command, or null when the command is not one of these. */
export async function runUserCommand(
  db: Db, command: string, args: string[], ctx: CommandContext,
): Promise<string | null> {
  if (!isUserCommand(command)) return null;
  if (adminUserIds(ctx.env).length === 0) {
    return "🔒 User lookups and edits are switched off. Set <code>TELEGRAM_ADMIN_USER_IDS</code> to your Telegram user id to enable them.";
  }
  if (!isAdminUser(ctx.fromId, ctx.env)) return "🔒 You are not allowed to use user lookups or edits.";

  switch (command) {
    case "find": return cmdFind(db, args);
    case "user": return cmdUser(db, args);
    case "payments": return cmdPayments(db, args);
    case "devices": return cmdDevices(db, args);
    case "emails": return cmdEmails(db, args);
    case "confirm": return cmdConfirm(db, ctx, args);
    case "cancel": return cmdCancel(db, ctx);
    default: return stageEdit(db, ctx, command, args);
  }
}
