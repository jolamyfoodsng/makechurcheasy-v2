/**
 * Cron monitoring: records every scheduled job run (ok / failed, how long, what went wrong),
 * sends a Telegram alert when a job fails, and builds a daily health summary.
 * Monitoring never throws: a monitoring problem must not break the job itself.
 */

import clientPromise from "@/lib/mongodb";
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/telegramNotifications";

const COLLECTION = "cron_runs";
const RETENTION_DAYS = 30;
const MAX_ERROR_LENGTH = 600;
const MAX_SUMMARY_LENGTH = 700;

export type CronRunStatus = "ok" | "failed";

export interface CronRunRecord {
  step: string;
  cron: string;
  status: CronRunStatus;
  durationMs: number;
  error?: string;
  summary?: string;
  alerted?: boolean;
  at: Date;
}

/**
 * How often each job should run, to spot jobs that silently stopped.
 * perDay is the expected number of runs in 24 hours.
 */
const EXPECTED_PER_DAY: Record<string, number> = {
  userTrialAndPayments: 96,
  flutterwavePayments: 96,
  broadcastDispatch: 96,
  liveSessionReminders: 96,
  subscriptionLifecycle: 1,
  trialCheck: 1,
  staleDataCleanup: 1,
  lifecycleEmails: 1,
  ambassadorExpiry: 1,
  temporaryPlanExpiry: 1,
  reactivationAudience: 1,
  offerJourneys: 1,
  signupReport: 1,
  referralPayoutDigest: 1,
};

const STEP_LABELS: Record<string, string> = {
  userTrialAndPayments: "Trial and payment reminders (every 15 min)",
  flutterwavePayments: "Flutterwave payment check (every 15 min)",
  broadcastDispatch: "Scheduled broadcast emails (every 15 min)",
  liveSessionReminders: "Live help reminders (every 15 min)",
  subscriptionLifecycle: "Renewals, auto-charges and expiry (02:00)",
  trialCheck: "Trial check (03:00)",
  staleDataCleanup: "Old data cleanup (03:00)",
  lifecycleEmails: "Lifecycle emails (03:15)",
  ambassadorExpiry: "Ambassador expiry (03:30)",
  temporaryPlanExpiry: "Temporary plan expiry (03:45)",
  reactivationAudience: "Reactivation audience (04:15)",
  offerJourneys: "Win-back offers (04:15)",
  signupReport: "Daily signup report (22:00)",
  referralPayoutDigest: "Referral payout digest (22:00)",
};

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function errorText(error: unknown): string {
  if (error instanceof Error) return clip(`${error.name}: ${error.message}`, MAX_ERROR_LENGTH);
  if (typeof error === "string") return clip(error, MAX_ERROR_LENGTH);
  try {
    return clip(JSON.stringify(error), MAX_ERROR_LENGTH);
  } catch {
    return "Unknown error";
  }
}

/** A job result counts as failed when it carries an error or success:false. */
export function detectFailure(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const r = result as Record<string, unknown>;
  if (r.error) return errorText(r.error);
  if (r.success === false) return errorText(r.message || r.reason || "Job reported success:false");
  const status = typeof r.status === "number" ? r.status : null;
  if (status !== null && status >= 400) return `HTTP ${status}`;
  return null;
}

function summarise(result: unknown): string | undefined {
  if (result === undefined || result === null) return undefined;
  try {
    return clip(JSON.stringify(result), MAX_SUMMARY_LENGTH);
  } catch {
    return undefined;
  }
}

let indexEnsured = false;

async function collection() {
  const client = await clientPromise;
  const col = client.db().collection<CronRunRecord>(COLLECTION);
  if (!indexEnsured) {
    indexEnsured = true;
    await col.createIndex({ at: 1 }, { expireAfterSeconds: RETENTION_DAYS * 86_400 }).catch(() => {});
    await col.createIndex({ step: 1, at: -1 }).catch(() => {});
  }
  return col;
}

async function record(entry: CronRunRecord): Promise<void> {
  try {
    const col = await collection();
    await col.insertOne(entry);
  } catch (err) {
    console.warn("[cronMonitor] could not record run:", err instanceof Error ? err.message : err);
  }
}

/**
 * Runs one job, records the outcome and returns its result. If the job throws, the error is
 * stored and returned as { error } so the dispatcher keeps going with the next job.
 */
export interface CronStepOutcome {
  step: string;
  status: CronRunStatus;
  durationMs: number;
  error?: string;
  did?: string;
}

export async function runCronStep<T>(
  step: string,
  cron: string,
  job: () => Promise<T>,
  outcomes?: CronStepOutcome[],
): Promise<T | { error: string }> {
  const started = Date.now();
  let result: T | { error: string };
  let failure: string | null = null;
  try {
    result = await job();
    failure = detectFailure(result);
  } catch (err) {
    failure = errorText(err);
    result = { error: failure };
    console.error(`[Cron] ${step} failed:`, err);
  }
  outcomes?.push({
    step,
    status: failure ? "failed" : "ok",
    durationMs: Date.now() - started,
    error: failure || undefined,
    did: failure ? undefined : describeStepResult(step, result),
  });
  await record({
    step,
    cron,
    status: failure ? "failed" : "ok",
    durationMs: Date.now() - started,
    error: failure || undefined,
    summary: failure ? undefined : summarise(result),
    at: new Date(),
  });
  return result;
}

/** Short plain-words list of what a job did, from the counts in its result. */
export function describeResult(result: unknown): string | undefined {
  const parts: string[] = [];
  const walk = (value: unknown, prefix: string, depth: number) => {
    if (parts.length >= 8 || !value || typeof value !== "object" || Array.isArray(value)) return;
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (parts.length >= 8) return;
      if (["success", "dispatcherTimestamp", "matchedCron", "timestamp", "status"].includes(key)) continue;
      const name = (prefix ? `${prefix} ` : "") + key.replace(/([A-Z])/g, " $1").toLowerCase();
      if (typeof v === "number" && v !== 0) parts.push(`${name}: ${v}`);
      else if (Array.isArray(v) && v.length > 0) parts.push(`${name}: ${v.length}`);
      else if (v && typeof v === "object" && depth < 2) walk(v, name, depth + 1);
    }
  };
  walk(result, "", 0);
  return parts.length ? parts.join(", ") : "nothing to do this time";
}

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** "1 person was..." / "4 people were..." — one line per thing that actually happened. */
function plural(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}

/** What each job did, in sentences a non-technical person can read. Empty list = it had nothing to do. */
const PLAIN_SUMMARIES: Record<string, (r: any) => string[]> = {
  userTrialAndPayments: (r) => {
    const lines: string[] = [];
    const add = (n: number, one: string, many: string) => n > 0 && lines.push(plural(n, one, many));
    add(count(r?.trials?.reminder3Sent), "person was told their free trial ends in 3 days", "people were told their free trial ends in 3 days");
    add(count(r?.trials?.reminder1Sent), "person was told their free trial ends tomorrow", "people were told their free trial ends tomorrow");
    add(count(r?.trials?.expired), "free trial ended; that church moved to the Free plan", "free trials ended; those churches moved to the Free plan");
    add(count(r?.nearPayment?.remindersSent), "person was reminded a payment is coming up", "people were reminded a payment is coming up");
    add(count(r?.nearPayment?.warningsSent), "person got a payment warning", "people got a payment warning");
    add(count(r?.lowCredit?.alertsSent), "person saw an in-app 'credits running low' notice (no email)", "people saw an in-app 'credits running low' notice (no email)");
    const errors = count(r?.trials?.errors) + count(r?.nearPayment?.errors) + count(r?.lowCredit?.errors);
    if (errors > 0) lines.push(`⚠️ ${plural(errors, "person could not be checked", "people could not be checked")}. Everyone else was checked fine.`);
    return lines;
  },
};

/** Words for the fields the generic summary can meet, so it never prints raw field names. */
const FIELD_WORDS: Record<string, string> = {
  sent: "emails sent",
  failed: "failed",
  skipped: "skipped",
  processed: "checked",
  expired: "expired",
  errors: "problems",
};

/** Plain-words summary of a job's result, one "• line" per thing it did. */
export function describeStepResult(step: string, result: unknown): string {
  const custom = PLAIN_SUMMARIES[step] as ((r: unknown) => string[]) | undefined;
  const lines = custom ? custom(result) : [];
  if (custom) return lines.length ? lines.map((l) => `• ${l}`).join("\n") : "Nothing needed doing this time.";
  const generic = describeResult(result);
  if (!generic || generic === "nothing to do this time") return "Nothing needed doing this time.";
  const words = generic
    .split(", ")
    .map((part) => {
      const [name, n] = part.split(": ");
      const last = name.split(" ").pop() || name;
      return `• ${n} ${FIELD_WORDS[last] ? name.replace(new RegExp(`${last}$`), FIELD_WORDS[last]) : name}`;
    });
  return words.join("\n");
}

// Turns a schedule like every-15-minutes or a daily time into words.
export function describeSchedule(cron: string): string {
  const every = cron.match(/^\*\/(\d+) \* \* \* \*$/);
  if (every) return `Every ${every[1]} minutes`;
  const daily = cron.match(/^(\d+) (\d+) \* \* \*$/);
  if (daily) return `Daily at ${daily[2].padStart(2, "0")}:${daily[1].padStart(2, "0")} UTC`;
  return cron;
}

function takenText(ms: number): string {
  return ms >= 60_000 ? `${(ms / 60_000).toFixed(1)} min` : `${Math.max(1, Math.round(ms / 1000))} sec`;
}

/**
 * Cron run reports and the daily health digest go only to their own bot (TELEGRAM_CRON_BOT_TOKEN
 * and TELEGRAM_CRON_CHAT_ID). They never fall back to the main alerts bot: if the cron bot is not
 * configured, nothing is sent.
 */
export function cronTelegramEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return {
    ...env,
    TELEGRAM_BOT_TOKEN: env.TELEGRAM_CRON_BOT_TOKEN?.trim() || "",
    TELEGRAM_CHAT_ID: env.TELEGRAM_CRON_CHAT_ID?.trim() || "",
  };
}

/**
 * Sends one Telegram message per scheduled run, as soon as it finishes: which schedule fired,
 * what each job did, and for a failed job the exact error.
 */
export async function sendCronRunReport(cron: string, outcomes: CronStepOutcome[], totalMs: number): Promise<boolean> {
  try {
    if (outcomes.length === 0) return false;
    const failed = outcomes.filter((o) => o.status === "failed");
    // Every run is announced, successful or not, so the team can see the schedule is alive.
    const header = failed.length
      ? `🔴 <b>Something went wrong: ${failed.length} of ${outcomes.length} automatic task${outcomes.length === 1 ? "" : "s"} failed</b>`
      : `🟢 <b>All good: ${outcomes.length === 1 ? "the automatic task" : `all ${outcomes.length} automatic tasks`} finished fine</b>`;
    const lines = outcomes.map((o) => {
      const label = escapeTelegramHtml((STEP_LABELS[o.step] || o.step).replace(/\s*\([^)]*\)\s*$/, ""));
      const took = takenText(o.durationMs);
      if (o.status === "failed") {
        return `🔴 <b>${label}</b> (took ${took})\n    It failed. Technical detail for the developer: <code>${escapeTelegramHtml(o.error || "Unknown")}</code>`;
      }
      return `🟢 <b>${label}</b> (took ${took})\n${escapeTelegramHtml(o.did || "Nothing needed doing this time.")}`;
    });
    const now = new Date();
    const lagos = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
    const text = [
      header,
      `${escapeTelegramHtml(describeSchedule(cron))} · ${now.toISOString().slice(11, 16)} UTC (${lagos} Lagos) · ${takenText(totalMs)} in total`,
      "",
      ...lines,
    ].join("\n");
    return await sendTelegramMessage(text.slice(0, 3900), cronTelegramEnv(), { ignoreNotificationsToggle: true });
  } catch (err) {
    console.warn("[cronMonitor] run report failed:", err instanceof Error ? err.message : err);
    return false;
  }
}

function pct(ok: number, total: number): string {
  return total === 0 ? "n/a" : `${Math.round((ok / total) * 100)}%`;
}

/** Builds and sends the daily Telegram health summary for the last 24 hours. */
export async function sendCronHealthDigest(): Promise<{ sent: boolean; steps: number; failed: number }> {
  const col = await collection();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const runs = await col.find({ at: { $gte: since } }).toArray();

  const byStep = new Map<string, CronRunRecord[]>();
  for (const run of runs) {
    const list = byStep.get(run.step) || [];
    list.push(run);
    byStep.set(run.step, list);
  }

  let totalOk = 0;
  let totalFailed = 0;
  const lines: string[] = [];
  const problems: string[] = [];

  for (const step of Object.keys(EXPECTED_PER_DAY)) {
    const list = (byStep.get(step) || []).sort((a, b) => b.at.getTime() - a.at.getTime());
    const ok = list.filter((r) => r.status === "ok").length;
    const failed = list.length - ok;
    totalOk += ok;
    totalFailed += failed;
    const expected = EXPECTED_PER_DAY[step];
    const label = STEP_LABELS[step] || step;
    const missing = list.length < Math.floor(expected * 0.8);
    const icon = failed > 0 ? "🔴" : missing ? "🟠" : "🟢";
    lines.push(`${icon} ${escapeTelegramHtml(label)}: ${ok}/${list.length} ok (${pct(ok, list.length)})`);
    if (failed > 0) {
      const lastFail = list.find((r) => r.status === "failed");
      problems.push(
        `• <b>${escapeTelegramHtml(label)}</b> failed ${failed}×. Last: <code>${escapeTelegramHtml(lastFail?.error || "Unknown")}</code>`,
      );
    }
    if (missing) {
      problems.push(
        list.length === 0
          ? `• <b>${escapeTelegramHtml(label)}</b> did not run at all in 24 hours`
          : `• <b>${escapeTelegramHtml(label)}</b> ran ${list.length} of ${expected} expected times`,
      );
    }
  }

  const total = totalOk + totalFailed;
  const header = totalFailed === 0 && problems.length === 0 ? "🟢 <b>Cron health: all good</b>" : "🟠 <b>Cron health: needs attention</b>";
  const text = [
    header,
    `Last 24 hours: ${total} runs, ${totalOk} ok, ${totalFailed} failed (${pct(totalOk, total)} success)`,
    "",
    ...lines,
    ...(problems.length ? ["", "<b>Where the issues are</b>", ...problems] : []),
  ].join("\n");

  const sent = await sendTelegramMessage(text, cronTelegramEnv(), { ignoreNotificationsToggle: true });
  return { sent, steps: Object.keys(EXPECTED_PER_DAY).length, failed: totalFailed };
}
