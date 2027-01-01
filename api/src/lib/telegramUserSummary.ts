/**
 * telegramUserSummary.ts — the admin bot's /user reply, written as a short summary.
 *
 * Percentages come from scoreUserEngagement, the same score the admin pages show, and the words next
 * to them cover the same windows (last 24 hours, 7 days and 30 days), so the two always agree.
 */
import dayjs, { type Dayjs } from "dayjs";
import advancedFormat from "dayjs/plugin/advancedFormat";
import isoWeek from "dayjs/plugin/isoWeek";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { ObjectId, type Db } from "mongodb";
import { PROBLEM_AREA_LABELS, describeActivityOrName } from "./activityDescribe";
import { DEFAULT_SIGNUP_REPORT_TIMEZONE } from "./signupReports";
import { escapeTelegramHtml as esc, formatPlanName } from "./telegramNotifications";
import type { ActivityScoreResult, UserEngagement } from "./userEngagement";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(advancedFormat);
dayjs.extend(isoWeek);

const TZ = DEFAULT_SIGNUP_REPORT_TIMEZONE;
const HOUR_MS = 3600_000;

type DateInput = Date | string | number | null | undefined;
export type SummaryWindow = "day" | "week" | "month";

// ── Dates ───────────────────────────────────────────────────────────────────

function toDay(value: DateInput): Dayjs | null {
  if (value === null || value === undefined || value === "") return null;
  const d = dayjs(value);
  return d.isValid() ? d.tz(TZ) : null;
}

/** "10th Jan", with the year only when it is not this year. */
function calendarDate(d: Dayjs, now: Dayjs): string {
  return d.format(d.year() === now.year() ? "Do MMM" : "Do MMM YYYY");
}

/** "today", "2 days ago", "in 3 days", "next week (15th Jan)", "on 10th Jan". Null when there is no date. */
export function humanDate(value: DateInput, nowDate: Date): string | null {
  const d = toDay(value);
  const now = toDay(nowDate);
  if (!d || !now) return null;
  // Compare calendar days as plain UTC dates so the time of day never changes the answer.
  const plain = (x: Dayjs) => dayjs.utc(x.format("YYYY-MM-DD"));
  const a = plain(d);
  const b = plain(now);
  const days = a.diff(b, "day");
  if (days === 0) return "today";
  if (days === -1) return "yesterday";
  if (days === 1) return "tomorrow";
  if (days < 0 && days > -7) return `${-days} days ago`;
  if (days > 0 && days < 7) return `in ${days} days`;
  const date = calendarDate(d, now);
  if (days > 0 && a.startOf("isoWeek").diff(b.startOf("isoWeek"), "week") === 1) return `next week (${date})`;
  if (days > 0 && a.startOf("month").diff(b.startOf("month"), "month") === 1) return `next month (${date})`;
  return `on ${date}`;
}

const isPast = (value: DateInput, now: Date) => {
  const d = toDay(value);
  return Boolean(d && d.valueOf() <= now.getTime());
};

// ── Country ─────────────────────────────────────────────────────────────────

const COUNTRY_ALIASES: Record<string, string> = {
  GB: "UK", "GREAT BRITAIN": "UK", ENGLAND: "UK", USA: "US", "UNITED STATES OF AMERICA": "US",
  "IVORY COAST": "CI", "DEMOCRATIC REPUBLIC OF THE CONGO": "CD",
};
let codesByName: Map<string, string> | null = null;

/** "United States" or "us" becomes "US". Empty when there is no country; unknown names stay as stored. */
export function shortCountry(value: unknown): string {
  const raw = String(value ?? "").trim();
  const key = raw.toUpperCase();
  if (!key || ["UNKNOWN", "—", "-", "XX"].includes(key)) return "";
  if (COUNTRY_ALIASES[key]) return COUNTRY_ALIASES[key];
  if (/^[A-Z]{2}$/.test(key)) return key;
  if (!codesByName) {
    codesByName = new Map();
    const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    for (let i = 65; i <= 90; i += 1) {
      for (let j = 65; j <= 90; j += 1) {
        const code = String.fromCharCode(i, j);
        const name = names.of(code)?.toUpperCase();
        // Retired codes share a name with the current one (UK and GB); the first one found stays.
        if (name && !codesByName.has(name)) codesByName.set(name, COUNTRY_ALIASES[code] || code);
      }
    }
  }
  return codesByName.get(key) || raw;
}

// ── Activity ────────────────────────────────────────────────────────────────

export interface ActivityRow {
  event: string;
  /** Only for app_problem: which part of the app. */
  area?: string | null;
  day: number;
  week: number;
  month: number;
  /** Songs brought in by imports, which can be many per event. */
  songsDay?: number;
  songsWeek?: number;
  songsMonth?: number;
}

/** Where each window starts. On the hour, because the admin score counts whole hours. */
export function windowStarts(now: Date): Record<SummaryWindow, Date> {
  const start = (hours: number) => new Date(Math.ceil((now.getTime() - hours * HOUR_MS) / HOUR_MS) * HOUR_MS);
  return { day: start(24), week: start(24 * 7), month: start(24 * 30) };
}

/** One small row per kind of event for one person, counted by the database. Uses the userId + timestamp index. */
export async function loadActivityRows(db: Db, userId: string, now: Date): Promise<ActivityRow[]> {
  const starts = windowStarts(now);
  const songs = { $convert: { input: "$properties.count", to: "double", onError: 1, onNull: 1 } };
  const since = (start: Date, value: unknown) => ({ $sum: { $cond: [{ $gte: ["$timestamp", start] }, value, 0] } });
  const sinceSongs = (start: Date) => since(start, { $cond: [{ $eq: ["$event", "worship_song_imported"] }, songs, 0] });
  return db.collection("activity_events").aggregate<ActivityRow>([
    {
      $match: {
        // Older events may store the user id as an ObjectId; match both.
        userId: { $in: [userId, ...(ObjectId.isValid(userId) ? [new ObjectId(userId)] : [])] },
        timestamp: { $gte: starts.month, $lte: now },
        // Second copies of a connection, saved by the trial check until 30 Dec 2026.
        $nor: [{ event: "obs_connected", "properties.source": "trial_activation" }],
      },
    },
    {
      $group: {
        _id: { event: "$event", area: { $cond: [{ $eq: ["$event", "app_problem"] }, "$properties.area", null] } },
        day: since(starts.day, 1),
        week: since(starts.week, 1),
        month: { $sum: 1 },
        songsDay: sinceSongs(starts.day),
        songsWeek: sinceSongs(starts.week),
        songsMonth: sinceSongs(starts.month),
      },
    },
    {
      $project: {
        _id: 0, event: "$_id.event", area: "$_id.area", day: 1, week: 1, month: 1, songsDay: 1, songsWeek: 1, songsMonth: 1,
      },
    },
  ]).toArray();
}

const num = (n: number) => n.toLocaleString("en-US");
const some = (n: number, one: string, many = `${one}s`) => `${n === 1 ? (/^[aeiou]/i.test(one) ? "an" : "a") : num(n)} ${n === 1 ? one : many}`;
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${num(n)} times`);

export function joinWords(parts: string[]): string {
  if (parts.length < 2) return parts[0] || "";
  // A comma keeps "showed 4 verses and a clock, and opened the app" readable.
  const comma = parts.some((p) => p.includes(" and ")) ? "," : "";
  return `${parts.slice(0, -1).join(", ")}${comma} and ${parts[parts.length - 1]}`;
}

function length(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return "";
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const hours = Math.round(minutes / 6) / 10;
  return `${num(hours)} ${hours === 1 ? "hour" : "hours"}`;
}

/** Things put on screen, said together: "showed 4 Bible verses and a countdown". */
const SHOWN: Array<[string[], string, string?]> = [
  [["bible_present"], "Bible verse"],
  // Recorded each time song words change on screen, so this is not a number of songs.
  [["worship_song_presented", "song_presented"], "song slide"],
  [["sts_push_to_live"], "Verse AI verse"],
  [["media_presented"], "media item"],
  [["note_shown"], "note"],
  [["countdown_shown"], "countdown"],
  [["clock_shown"], "clock"],
  [["rundown_shown"], "rundown timer"],
  [["lower_third_shown"], "lower third"],
  [["ticker_shown"], "ticker"],
  [["broadcast_graphic_shown"], "broadcast graphic"],
];

/** Everything else worth saying, most telling first. */
const DID: Array<[string[], (n: number) => string]> = [
  [["worship_song_created"], (n) => `created ${some(n, "song")}`],
  [["media_uploaded"], (n) => `added ${some(n, "media file")}`],
  [["bible_search"], (n) => `searched the Bible ${times(n)}`],
  [["transcript_created"], (n) => `created ${some(n, "transcript")}`],
  [["translation_generated"], (n) => `translated text ${times(n)}`],
  [["theme_created"], (n) => `created ${some(n, "theme")}`],
  [["broadcast_graphic_added_to_obs"], (n) => `added ${some(n, "broadcast graphic")} to the Dock`],
  [["user_signup"], () => "signed up"],
  [["onboarding_completed"], () => "finished setup"],
  [["obs_setup_completed"], () => "set up OBS"],
  [["vmix_setup_completed"], () => "worked on the vMix setup"],
  [["obs_connected"], (n) => `connected to OBS ${times(n)}`],
  [["vmix_connected"], (n) => `connected to vMix ${times(n)}`],
  [["studio_opened"], (n) => `opened Studio ${times(n)}`],
  [["trial_activated", "trial_started"], () => "started the free trial"],
  [["paywall_viewed", "trial_paywall_viewed", "upgrade_modal_viewed", "trial_expired_upgrade_viewed"], () => "looked at the plans"],
  [["checkout_started"], (n) => `started paying ${times(n)}`],
  [["payment_completed"], (n) => `completed ${some(n, "payment")}`],
  [["app_started"], (n) => `opened the app ${times(n)}`],
  [["user_login"], (n) => `signed in ${times(n)}`],
];

const MAX_THINGS = 6;
const FAILED_PAYMENT = ["payment_failed", "payment_failure", "billing_failed"];

const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lowerFirst = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

/** What the person did in one window, as plain sentences (not escaped). Empty when nothing was recorded. */
export function describeWindow(rows: ActivityRow[], w: SummaryWindow, use?: UserEngagement[SummaryWindow] | null): string {
  const count = (events: string[]) => rows.reduce((sum, r) => sum + (events.includes(r.event) ? r[w] : 0), 0);
  const things: string[] = [];

  const shown = SHOWN.flatMap(([events, one, many]) => {
    const n = count(events);
    return n ? [some(n, one, many)] : [];
  });
  if (shown.length) things.push(`showed ${joinWords(shown)}`);
  if (use?.multistreamSessions) {
    const long = length(use.multistreamSeconds);
    things.push(`went live with Multi-Stream ${times(use.multistreamSessions)}${long ? ` (${long})` : ""}`);
  }
  const listened = count(["voice_session_completed"]);
  if (listened) {
    const long = length(use?.voiceSeconds || 0);
    things.push(`used Verse AI ${times(listened)}${long ? ` (${long})` : ""}`);
  }
  const songsKey = ({ day: "songsDay", week: "songsWeek", month: "songsMonth" } as const)[w];
  const imported = rows.reduce((sum, r) => sum + (r.event === "worship_song_imported" && r[w] ? Number(r[songsKey]) || r[w] : 0), 0);
  if (imported) things.push(`imported ${some(imported, "song")}`);
  for (const [events, say] of DID) {
    const n = count(events);
    if (n) things.push(say(n));
  }

  const sentences: string[] = [];
  if (things.length > MAX_THINGS) {
    sentences.push(`${upperFirst(things.slice(0, MAX_THINGS).join(", "))}, and a few smaller things.`);
  } else if (things.length) {
    sentences.push(`${upperFirst(joinWords(things))}.`);
  }

  const problems = rows.filter((r) => r.event === "app_problem" && r[w] > 0);
  if (problems.length) {
    const total = problems.reduce((sum, r) => sum + r[w], 0);
    const areas = [...new Set(problems.map((r) => PROBLEM_AREA_LABELS[String(r.area)]).filter(Boolean).map(lowerFirst))];
    sentences.push(`Had ${some(total, "problem")}${areas.length ? ` (${areas.slice(0, 3).join(", ")})` : ""}.`);
  }
  const failed = count(FAILED_PAYMENT);
  if (failed) sentences.push(failed === 1 ? "A payment did not go through." : `${num(failed)} payments did not go through.`);

  if (!sentences.length) {
    // Something was recorded, just nothing from the lists above (closing the app, a setup step...).
    const other = rows.filter((r) => r[w] > 0).slice(0, 3)
      .map((r) => lowerFirst(describeActivityOrName(r.event).title.slice(0, 80)));
    if (other.length) sentences.push(`Only small things: ${joinWords(other)}.`);
  }
  return sentences.join(" ");
}

// ── The message ─────────────────────────────────────────────────────────────

export interface SummaryPayment {
  amount?: unknown;
  currency?: unknown;
  plan?: unknown;
  planName?: unknown;
  billingCycle?: unknown;
  paidAt?: DateInput;
  createdAt?: DateInput;
}

export interface UserSummaryInput {
  name?: unknown;
  churchName?: unknown;
  email?: unknown;
  emailVerified?: boolean;
  phone?: unknown;
  country?: unknown;
  isAdmin?: boolean;
  suspended?: boolean;
  suspensionReason?: unknown;
  joinedAt?: DateInput;
  /** Every known sign of life; the newest one is used. */
  activeAt: DateInput[];
  /** Plan they can really use now; "trial" while a trial runs. */
  plan: string;
  planEndsAt?: DateInput;
  trial?: { status: string; endsAt?: DateInput; stoppedAt?: DateInput } | null;
  activity: ActivityRow[];
  engagement?: UserEngagement | null;
  score?: ActivityScoreResult | null;
  /** Newest first. */
  payments: SummaryPayment[];
  referrals?: number;
  errors7?: number;
}

const MAX_PAYMENTS = 3;
const CYCLE: Record<string, string> = {
  monthly: "monthly", yearly: "yearly", lifetime: "lifetime", gift_3m: "3 months", gift_6m: "6 months", gift_12m: "12 months",
};

function money(amount: unknown, currency: unknown): string {
  const n = Number(amount) || 0;
  const code = String(currency ?? "").trim().toUpperCase();
  const digits = Number.isInteger(n) ? 0 : 2;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code, minimumFractionDigits: digits, maximumFractionDigits: digits })
      .format(n).replace(/\u00a0/g, " ");
  } catch {
    return `${code} ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`.trim();
  }
}

function paymentWords(p: SummaryPayment, now: Date): string {
  const plan = String(p.planName || "").trim() || formatPlanName(String(p.plan || ""));
  const cycle = CYCLE[String(p.billingCycle)] || "";
  const when = humanDate(p.paidAt || p.createdAt, now);
  return [`<b>${esc(money(p.amount, p.currency))}</b> for ${esc(plan)}`, cycle && `(${cycle})`, when].filter(Boolean).join(" ");
}

function planSentence(u: UserSummaryInput, now: Date): string {
  const trialEnd = u.trial ? humanDate(u.trial.endsAt, now) : null;
  if (u.plan === "trial" || (u.plan === "free" && u.trial?.status === "active" && u.trial.endsAt && !isPast(u.trial.endsAt, now))) {
    return `On a free trial${trialEnd ? ` that ends ${trialEnd}` : ""}.`;
  }
  if (u.plan === "free") {
    if (!u.trial) return "On the Free plan.";
    if (u.trial.status === "stopped" || u.trial.status === "cancelled") {
      const stopped = humanDate(u.trial.stoppedAt, now);
      return `On the Free plan; their trial was stopped${stopped ? ` ${stopped}` : ""}.`;
    }
    return `On the Free plan; their trial ended${trialEnd && isPast(u.trial.endsAt, now) ? ` ${trialEnd}` : ""}.`;
  }
  const end = u.planEndsAt && !isPast(u.planEndsAt, now) ? humanDate(u.planEndsAt, now) : null;
  return `On the ${esc(formatPlanName(u.plan))} plan${end ? `; the current period ends ${end}` : ""}.`;
}

export function buildUserSummary(u: UserSummaryInput, now: Date): string {
  const clean = (v: unknown) => String(v ?? "").trim();
  const name = clean(u.name);
  const church = clean(u.churchName);
  const email = clean(u.email);
  const country = shortCountry(u.country);

  const title = `👤 <b>${esc(name || church || email || "Unknown")}</b>`
    + (name && church && church !== name ? ` from ${esc(church)}` : "")
    + (country ? `, ${esc(country)}` : "")
    + (u.isAdmin ? " 🛡 admin" : "");
  const contact = [
    email ? `${esc(email)}${u.emailVerified ? "" : " (not verified)"}` : "No email",
    clean(u.phone) && esc(clean(u.phone)),
  ].filter(Boolean).join(" · ");

  const joined = humanDate(u.joinedAt, now);
  // A computer with a wrong clock can report a time in the future; ignore those.
  const seen = u.activeAt.map(toDay).filter((d): d is Dayjs => d !== null && d.valueOf() <= now.getTime())
    .sort((a, b) => b.valueOf() - a.valueOf())[0];
  const active = seen ? `last active ${humanDate(seen.valueOf(), now)}` : "";
  const dates = joined && active ? `Joined ${joined}, ${active}.`
    : joined ? `Joined ${joined}. No record of when they were last active.`
      : active ? `${upperFirst(active)}.` : "";

  const about = [dates, planSentence(u, now)];
  if (u.referrals) about.push(`Has referred ${u.referrals === 1 ? "1 person" : `${num(u.referrals)} people`}.`);

  const lines = [title, contact, "", about.filter(Boolean).join(" ")];
  if (u.suspended) {
    const reason = clean(u.suspensionReason).replace(/\.+$/, "");
    lines.push(`⛔ This account is suspended${reason ? `: ${esc(reason)}` : ""}.`);
  }

  const windows: Array<[SummaryWindow, string, string, "daily" | "weekly" | "monthly"]> = [
    ["day", "Today", "last 24 hours", "daily"],
    ["week", "This week", "last 7 days", "weekly"],
    ["month", "This month", "last 30 days", "monthly"],
  ];
  const said = Object.fromEntries(windows.map(([w]) => [w, describeWindow(u.activity, w, u.engagement?.[w])])) as Record<SummaryWindow, string>;
  const percent = (key: "daily" | "weekly" | "monthly") => (u.score ? ` · <b>${u.score[key].score}%</b> ${u.score[key].grade}` : "");

  if (!said.month) {
    lines.push("", `📊 <b>Activity</b>${percent("monthly")}`, "No activity in the last 30 days.");
  } else {
    windows.forEach(([w, label, range, key], i) => {
      const shorter = i > 0 ? windows[i - 1] : null;
      let text = esc(said[w]) || "No activity.";
      if (shorter && said[w] && said[w] === said[shorter[0]]) text = `Nothing more than the ${shorter[2]}.`;
      const days = u.engagement?.[w].activeDays || 0;
      if (w !== "day" && days > 1) text = `Used it on ${days} days. ${text}`;
      lines.push("", `📊 <b>${label}</b> (${range})${percent(key)}`, text);
    });
  }
  if (u.errors7) lines.push("", `🐞 ${u.errors7 === 1 ? "1 error was" : `${num(u.errors7)} errors were`} logged for them in the last 7 days.`);

  lines.push("");
  if (!u.payments.length) {
    lines.push("💳 No payments yet.");
  } else {
    const list = u.payments.slice(0, MAX_PAYMENTS).map((p) => paymentWords(p, now));
    const more = u.payments.length > MAX_PAYMENTS
      ? ` There are older ones too${email ? `: <code>/payments ${esc(email)}</code>` : "."}`
      : "";
    lines.push(`💳 Paid ${joinWords(list)}.${more}`);
  }
  return lines.join("\n");
}

/** How many payments to read: one more than shown, to know whether there are older ones. */
export const PAYMENTS_TO_READ = MAX_PAYMENTS + 1;
