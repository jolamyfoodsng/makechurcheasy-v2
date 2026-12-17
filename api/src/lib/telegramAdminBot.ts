import type { Db } from "mongodb";
import { listBroadcastCampaigns } from "./broadcastEmail";
import { getBroadcastBatches } from "./broadcastTracking";
import { buildSignupReport, buildSignupReportWindow, DEFAULT_SIGNUP_REPORT_TIMEZONE } from "./signupReports";
import { runUserCommand, isAdminUser, USER_COMMAND_HELP, type CommandContext } from "./telegramAdminUsers";
import {
  displayCountry,
  escapeTelegramHtml as esc,
  formatPlanName,
  getCountryFlag,
  type NotificationEnv,
} from "./telegramNotifications";

/**
 * Read-only admin Q&A for the team Telegram chat ("/today", "/paid", ...).
 * Every handler only reads from Mongo; nothing here changes data.
 */

const TELEGRAM_API_BASE_URL = "https://api.telegram.org";
const MAX_MESSAGE_LENGTH = 3900;
const PAID_STATUSES = ["success", "paid", "completed", "succeeded", "successful"];
const FAILED_STATUSES = ["failed", "declined", "abandoned"];

type Range = "today" | "week" | "month";

interface Window {
  start: Date;
  end: Date;
  label: string;
}

export interface TelegramUpdate {
  update_id?: number;
  message?: {
    text?: string;
    chat?: { id?: number | string };
    from?: { id?: number | string };
  };
}

export const ADMIN_COMMANDS: Array<{ command: string; usage: string; description: string }> = [
  { command: "today", usage: "/today", description: "Full snapshot: signups, active, paid, errors" },
  { command: "signups", usage: "/signups [today|week|month]", description: "New signups and who they are" },
  { command: "active", usage: "/active", description: "Users active today and this week" },
  { command: "paid", usage: "/paid [today|week|month]", description: "Who paid, plan and amount" },
  { command: "revenue", usage: "/revenue", description: "Money in today, 7 days, this month" },
  { command: "failed", usage: "/failed [today|week|month]", description: "Failed payments" },
  { command: "users", usage: "/users", description: "Total users and plan breakdown" },
  { command: "countries", usage: "/countries", description: "Top countries" },
  { command: "trials", usage: "/trials", description: "Active trials and ones ending soon" },
  { command: "errors", usage: "/errors", description: "App errors in the last 24 hours" },
  { command: "email", usage: "/email [nickname|number|words]", description: "Email campaigns: sent, opened, clicked, batches" },
  { command: "help", usage: "/help", description: "Show this list" },
];

export function parseCommand(text: string): { command: string; args: string[] } | null {
  const trimmed = String(text ?? "").trim();
  if (!trimmed.startsWith("/")) return null;
  const [head, ...args] = trimmed.split(/\s+/);
  // "/today@MyBot" in groups
  const command = head.slice(1).split("@")[0].toLowerCase();
  return command ? { command, args } : null;
}

export function isAuthorizedChat(chatId: unknown, env: NotificationEnv = process.env): boolean {
  const raw = env.TELEGRAM_ADMIN_CHAT_IDS?.trim() || env.TELEGRAM_CHAT_ID?.trim() || "";
  const allowed = raw.split(",").map((v) => v.trim()).filter(Boolean);
  return allowed.length > 0 && allowed.includes(String(chatId));
}

function parseRange(arg: string | undefined): Range {
  const v = String(arg ?? "").toLowerCase();
  if (v === "week" || v === "7d" || v === "7") return "week";
  if (v === "month" || v === "mtd") return "month";
  return "today";
}

function getWindow(range: Range, now = new Date(), tz = DEFAULT_SIGNUP_REPORT_TIMEZONE): Window {
  const w = buildSignupReportWindow(now, tz);
  if (range === "week") return { start: w.weekStart, end: w.dayEnd, label: "last 7 days" };
  if (range === "month") return { start: w.monthStart, end: w.monthEnd, label: w.monthLabel };
  return { start: w.dayStart, end: w.dayEnd, label: "today" };
}

const asDate = (field: string) => ({
  $convert: { input: field, to: "date", onError: null, onNull: null },
});

function money(amount: number, currency: string): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return `${currency || ""} ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`.trim();
}

function personLabel(u: Record<string, unknown>): string {
  return String(u.churchName || u.name || u.email || "Unknown").trim();
}

async function userLabels(db: Db, ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const { ObjectId } = await import("mongodb");
  const oids = ids.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  if (!oids.length) return out;
  const users = await db.collection("users")
    .find({ _id: { $in: oids } }, { projection: { name: 1, churchName: 1, email: 1, country: 1 } })
    .toArray();
  for (const u of users) {
    const flag = u.country ? `${getCountryFlag(String(u.country))} ` : "";
    out.set(String(u._id), `${flag}${personLabel(u)}`);
  }
  return out;
}

async function paidTransactions(db: Db, w: Window) {
  return db.collection("billing_transactions").aggregate([
    { $addFields: { _at: asDate({ $ifNull: ["$paidAt", "$createdAt"] } as never) } },
    {
      $match: {
        status: { $in: PAID_STATUSES },
        amount: { $gt: 0 },
        $expr: { $and: [{ $gte: ["$_at", w.start] }, { $lt: ["$_at", w.end] }] },
      },
    },
    { $sort: { _at: -1 } },
    { $limit: 200 },
  ]).toArray();
}

// ── Handlers ────────────────────────────────────────────────────────────────

async function cmdSignups(db: Db, range: Range): Promise<string> {
  const w = getWindow(range);
  const createdAt = asDate({ $ifNull: ["$createdAt", "$signupDate"] } as never);
  const filter = { $expr: { $and: [{ $gte: [createdAt, w.start] }, { $lt: [createdAt, w.end] }] } };
  const [count, list] = await Promise.all([
    db.collection("users").countDocuments(filter),
    db.collection("users").find(filter, {
      projection: { name: 1, churchName: 1, email: 1, country: 1, plan: 1 },
      limit: 15,
    }).toArray(),
  ]);
  const lines = [`🆕 <b>Signups (${esc(w.label)}):</b> ${count}`];
  for (const u of list) {
    const flag = u.country ? getCountryFlag(String(u.country)) : "🌐";
    lines.push(`• ${esc(personLabel(u))} — ${flag} ${esc(displayCountry(u.country))} (${esc(formatPlanName(String(u.plan || "free")))})`);
  }
  if (count > list.length) lines.push(`…and ${count - list.length} more`);
  return lines.join("\n");
}

async function cmdActive(db: Db): Promise<string> {
  const r = await buildSignupReport(db);
  const pct = (n: number) => (r.totalUsers > 0 ? ` (${((n / r.totalUsers) * 100).toFixed(1)}%)` : "");
  return [
    "⚡ <b>Active users</b>",
    `• Today: <b>${r.activeUsersToday ?? 0}</b>${pct(r.activeUsersToday ?? 0)}`,
    `• Last 7 days: <b>${r.activeUsersWeek ?? 0}</b>${pct(r.activeUsersWeek ?? 0)}`,
    `• Total users: ${r.totalUsers.toLocaleString("en-US")}`,
  ].join("\n");
}

async function cmdPaid(db: Db, range: Range): Promise<string> {
  const w = getWindow(range);
  const txns = await paidTransactions(db, w);
  if (!txns.length) return `💳 Nobody has paid ${esc(w.label)} yet.`;
  const labels = await userLabels(db, [...new Set(txns.map((t) => String(t.userId)))]);
  const lines = [`💳 <b>Paid (${esc(w.label)}):</b> ${txns.length}`];
  for (const t of txns.slice(0, 20)) {
    const who = labels.get(String(t.userId)) || "Unknown user";
    lines.push(
      `• ${esc(who)} — ${esc(formatPlanName(String(t.plan || "")))} ${esc(String(t.billingCycle || ""))} · <b>${esc(money(Number(t.amount), String(t.currency || "")))}</b> via ${esc(String(t.paymentProvider || "?"))}`,
    );
  }
  if (txns.length > 20) lines.push(`…and ${txns.length - 20} more`);
  return lines.join("\n");
}

async function cmdRevenue(db: Db): Promise<string> {
  const ranges: Range[] = ["today", "week", "month"];
  const lines = ["💰 <b>Revenue</b>"];
  for (const range of ranges) {
    const w = getWindow(range);
    const txns = await paidTransactions(db, w);
    const totals = new Map<string, number>();
    for (const t of txns) {
      const cur = String(t.currency || "?").toUpperCase();
      totals.set(cur, (totals.get(cur) || 0) + (Number(t.amount) || 0));
    }
    const text = totals.size
      ? [...totals].map(([cur, amt]) => money(amt, cur)).join(" + ")
      : "none";
    lines.push(`• ${esc(w.label)}: <b>${esc(text)}</b> (${txns.length} payment${txns.length === 1 ? "" : "s"})`);
  }
  lines.push("<i>Amounts are in each payment's own currency, not converted.</i>");
  return lines.join("\n");
}

async function cmdFailed(db: Db, range: Range): Promise<string> {
  const w = getWindow(range);
  const txns = await db.collection("billing_transactions").aggregate([
    { $addFields: { _at: asDate({ $ifNull: ["$createdAt", "$paidAt"] } as never) } },
    {
      $match: {
        status: { $in: FAILED_STATUSES },
        $expr: { $and: [{ $gte: ["$_at", w.start] }, { $lt: ["$_at", w.end] }] },
      },
    },
    { $sort: { _at: -1 } },
    { $limit: 15 },
  ]).toArray();
  if (!txns.length) return `✅ No failed payments ${esc(w.label)}.`;
  const labels = await userLabels(db, [...new Set(txns.map((t) => String(t.userId)))]);
  const lines = [`⚠️ <b>Failed payments (${esc(w.label)}):</b>`];
  for (const t of txns) {
    lines.push(
      `• ${esc(labels.get(String(t.userId)) || "Unknown user")} — ${esc(money(Number(t.amount), String(t.currency || "")))} · ${esc(String(t.failureReason || t.failureCode || "no reason given").slice(0, 80))}`,
    );
  }
  return lines.join("\n");
}

async function cmdUsers(db: Db): Promise<string> {
  const r = await buildSignupReport(db);
  const lines = [`👥 <b>Users:</b> ${r.totalUsers.toLocaleString("en-US")}`];
  for (const p of r.planBreakdown ?? []) {
    lines.push(`• ${esc(formatPlanName(p.plan))}: ${p.count.toLocaleString("en-US")} (${p.percentage ?? 0}%)`);
  }
  return lines.join("\n");
}

async function cmdCountries(db: Db): Promise<string> {
  const r = await buildSignupReport(db);
  const lines = ["🌍 <b>Top countries</b>"];
  for (const c of r.countryBreakdown ?? []) {
    lines.push(`• ${c.flag || getCountryFlag(c.countryCode)} ${esc(c.countryName)}: ${c.count.toLocaleString("en-US")} (${c.percentage ?? 0}%)`);
  }
  return lines.join("\n");
}

async function cmdTrials(db: Db): Promise<string> {
  const now = new Date();
  const soon = new Date(now.getTime() + 48 * 3600_000);
  const trials = await db.collection("trials").find({ status: "active" }).toArray();
  const ending = trials.filter((t) => {
    const e = new Date(String(t.endsAt));
    return Number.isFinite(e.getTime()) && e >= now && e <= soon;
  });
  const labels = await userLabels(db, ending.slice(0, 10).map((t) => String(t.userId)));
  const lines = [
    "🧪 <b>Trials</b>",
    `• Active: <b>${trials.length}</b>`,
    `• Ending in 48h: <b>${ending.length}</b>`,
  ];
  for (const t of ending.slice(0, 10)) {
    lines.push(`   – ${esc(labels.get(String(t.userId)) || "Unknown")} (ends ${esc(String(t.endsAt).slice(0, 16).replace("T", " "))} UTC)`);
  }
  return lines.join("\n");
}

async function cmdErrors(db: Db): Promise<string> {
  const since = new Date(Date.now() - 24 * 3600_000);
  const filter = { createdAt: { $gte: since } };
  const col = db.collection("error_logs");
  const [count, latest] = await Promise.all([
    col.countDocuments(filter),
    col.find(filter, { projection: { message: 1, pathname: 1, userEmail: 1, createdAt: 1 } })
      .sort({ createdAt: -1 }).limit(5).toArray(),
  ]);
  if (!count) return "✅ No app errors in the last 24 hours.";
  const lines = [`🐞 <b>Errors (24h):</b> ${count}`];
  for (const e of latest) {
    lines.push(`• ${esc(String(e.message || "").slice(0, 100))} <i>${esc(String(e.pathname || ""))}</i>`);
  }
  return lines.join("\n");
}

// ── Email campaigns ─────────────────────────────────────────────────────────

const CAMPAIGN_STATUS_LABEL: Record<string, string> = {
  scheduled: "Scheduled",
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
  cancelled: "Stopped",
};

const pct = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)}%` : "0%");

function whenLabel(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: DEFAULT_SIGNUP_REPORT_TIMEZONE,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** A name for the list: the nickname when there is one, else the start of the subject. */
function campaignName(c: { nickname?: string | null; subject: string }): string {
  return esc(c.nickname || String(c.subject).slice(0, 40));
}

async function cmdEmail(db: Db, args: string[]): Promise<string> {
  const campaigns = await listBroadcastCampaigns(30);
  if (!campaigns.length) return "📧 No email campaigns have been sent yet.";

  const query = args.join(" ").trim().toLowerCase();
  if (!query) {
    const lines = ["📧 <b>Email campaigns</b> (latest 5)"];
    campaigns.slice(0, 5).forEach((c, i) => {
      const e = c.engagement || { delivered: 0, opened: 0, clicked: 0 };
      lines.push(
        `${i + 1}. <b>${campaignName(c)}</b> · ${CAMPAIGN_STATUS_LABEL[c.status] || c.status}\n    ${c.stats.sent}/${c.stats.recipients} sent · 👀 ${e.opened} (${pct(e.opened, e.delivered)}) · 🖱 ${e.clicked}`,
      );
    });
    lines.push("", "Details: /email 1  or  /email &lt;nickname&gt;");
    return lines.join("\n");
  }

  // A number picks the Nth latest; otherwise match the nickname, then words in the subject.
  const number = /^\d+$/.test(query) ? Number(query) : 0;
  const found = number
    ? campaigns[number - 1]
    : campaigns.find((c) => (c.nickname || "").toLowerCase() === query)
      ?? campaigns.find((c) => (c.nickname || "").toLowerCase().includes(query))
      ?? campaigns.find((c) => String(c.subject).toLowerCase().includes(query));
  if (!found) return `📧 No campaign matches "${esc(query)}". Send /email to see the latest ones.`;

  const e = found.engagement || { delivered: 0, opened: 0, clicked: 0 };
  const lines = [
    `📧 <b>${esc(found.nickname || "Email campaign")}</b>`,
    esc(found.subject),
    `${CAMPAIGN_STATUS_LABEL[found.status] || found.status} · started ${esc(whenLabel(found.sendStartedAt || found.createdAt))}`,
    "",
    `📤 Sent: <b>${found.stats.sent}</b> of ${found.stats.recipients}${found.stats.failed ? ` (${found.stats.failed} failed)` : ""}`,
    `👀 Opened: <b>${e.opened}</b> (${pct(e.opened, e.delivered)} of delivered)`,
    `🖱 Clicked: <b>${e.clicked}</b> (${pct(e.clicked, e.delivered)})`,
  ];

  if (found.dripBatchSize) {
    const batches = await getBroadcastBatches(String(found._id));
    const total = Math.max(1, Math.ceil(found.stats.recipients / found.dripBatchSize));
    lines.push("", `📦 Batches: <b>${batches.length} of ${total}</b> sent (${found.dripBatchSize} per batch)`);
    if (found.status === "sending" && found.nextBatchAt) lines.push(`⏭ Next batch about ${esc(whenLabel(found.nextBatchAt))}`);
    batches.slice(-6).forEach((b) => {
      lines.push(`• Batch ${b.number} · ${esc(whenLabel(b.startedAt))} · ${b.sent} sent · 👀 ${b.opened} (${pct(b.opened, b.sent)}) · 🖱 ${b.clicked}`);
    });
  }
  return lines.join("\n");
}

async function cmdToday(db: Db): Promise<string> {
  const w = getWindow("today");
  const [report, paid, errors] = await Promise.all([
    buildSignupReport(db),
    paidTransactions(db, w),
    db.collection("error_logs").countDocuments({ createdAt: { $gte: new Date(Date.now() - 24 * 3600_000) } }),
  ]);
  const totals = new Map<string, number>();
  for (const t of paid) {
    const cur = String(t.currency || "?").toUpperCase();
    totals.set(cur, (totals.get(cur) || 0) + (Number(t.amount) || 0));
  }
  const revenue = totals.size ? [...totals].map(([c, a]) => money(a, c)).join(" + ") : "none";
  return [
    `📊 <b>Today</b> — ${esc(report.dateLabel)}`,
    `• New signups: <b>${report.dailySignups}</b>`,
    `• Active today: <b>${report.activeUsersToday ?? 0}</b>`,
    `• Paid today: <b>${paid.length}</b> (${esc(revenue)})`,
    `• Month signups: ${report.monthlySignups}`,
    `• Total users: ${report.totalUsers.toLocaleString("en-US")}`,
    `• App errors (24h): ${errors}`,
  ].join("\n");
}

export function buildHelpMessage(): string {
  return [
    "🤖 <b>MakeChurchEazy admin bot</b> (read-only)",
    ...ADMIN_COMMANDS.map((c) => `${esc(c.usage)} — ${esc(c.description)}`),
    "",
    "👤 <b>Users</b> (admins only, edits need /confirm)",
    ...USER_COMMAND_HELP.map(([u, d]) => `${esc(u)} — ${esc(d)}`),
  ].join("\n");
}

export async function runAdminCommand(db: Db, command: string, args: string[]): Promise<string> {
  const range = parseRange(args[0]);
  switch (command) {
    case "start":
    case "help": return buildHelpMessage();
    case "today": return cmdToday(db);
    case "signups": return cmdSignups(db, range);
    case "active": return cmdActive(db);
    case "paid": return cmdPaid(db, range);
    case "revenue": return cmdRevenue(db);
    case "failed": return cmdFailed(db, range);
    case "users": return cmdUsers(db);
    case "countries": return cmdCountries(db);
    case "trials": return cmdTrials(db);
    case "errors": return cmdErrors(db);
    case "email":
    case "emails":
    case "campaign": return cmdEmail(db, args);
    default: return `Unknown command /${esc(command)}.\n\n${buildHelpMessage()}`;
  }
}

export async function replyTelegram(
  chatId: number | string,
  text: string,
  env: NotificationEnv = process.env,
): Promise<boolean> {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return false;
  const body = text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH)}\n…(truncated)` : text;
  try {
    const res = await fetch(`${TELEGRAM_API_BASE_URL}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: body, parse_mode: "HTML", disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok;
  } catch (error) {
    console.warn("[telegram-bot] reply failed:", error instanceof Error ? error.message : error);
    return false;
  }
}

/** Handles one Telegram update. Never throws. */
export async function handleTelegramUpdate(
  db: Db,
  update: TelegramUpdate,
  env: NotificationEnv = process.env,
): Promise<void> {
  const chatId = update.message?.chat?.id;
  const parsed = parseCommand(update.message?.text ?? "");
  const fromId = update.message?.from?.id;
  if (chatId === undefined || !parsed) return;
  // Answer the team chat, or any listed admin user (e.g. in a private chat with the bot).
  if (!isAuthorizedChat(chatId, env) && !isAdminUser(fromId, env)) return; // silent to strangers

  const ctx: CommandContext = { fromId: String(fromId ?? ""), chatId: String(chatId), env };
  let reply: string;
  try {
    reply = (await runUserCommand(db, parsed.command, parsed.args, ctx))
      ?? (await runAdminCommand(db, parsed.command, parsed.args));
  } catch (error) {
    console.error("[telegram-bot] command failed:", parsed.command, error);
    reply = "⚠️ Something went wrong running that command. Check the API logs.";
  }
  await replyTelegram(chatId, reply, env);
}
