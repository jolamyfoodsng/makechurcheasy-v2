import clientPromise from "./mongodb";
import { problemAreaLabel } from "./activityDescribe";
import { escapeTelegramHtml, sendTelegramMessage } from "./telegramNotifications";

/**
 * Tells the team on Telegram when someone cannot connect or set up OBS or vMix,
 * so they can be helped while they are still trying. Other problems stay on the
 * admin Problems page only.
 */

export const ALERT_AREAS = new Set(["obs_setup", "obs_connect", "obs_dock", "vmix_connect", "vmix_setup", "vmix_dock"]);
/** Someone retrying for an hour is one alert, not twenty. */
const REPEAT_MS = 6 * 60 * 60 * 1000;
/** The app sends problems it had offline later. Old ones are history, not something to act on. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const COLLECTION = "telegram_problem_alerts";

export interface ProblemUser { id: string; name?: unknown; email?: unknown; churchName?: unknown }

export interface ProblemAlertDeps {
  /** True when this key has not been alerted since `before`; marks it as alerted at `now`. */
  claim?: (key: string, now: Date, before: Date) => Promise<boolean>;
  send?: (text: string) => Promise<boolean>;
  now?: () => Date;
}

const text = (value: unknown, max = 200): string => (typeof value === "string" ? value.trim().slice(0, max) : "");

async function claimInMongo(key: string, now: Date, before: Date): Promise<boolean> {
  const alerts = (await clientPromise).db().collection<{ _id: string; sentAt: Date }>(COLLECTION);
  try {
    const result = await alerts.updateOne({ _id: key, sentAt: { $lte: before } }, { $set: { sentAt: now } }, { upsert: true });
    return result.modifiedCount === 1 || result.upsertedCount === 1;
  } catch (error) {
    // The key exists with a newer time: already alerted.
    if ((error as { code?: number })?.code === 11000) return false;
    throw error;
  }
}

export function buildProblemMessage(user: ProblemUser, props: Record<string, unknown>, at: Date): string {
  const line = (label: string, value: string) => (value ? `<b>${label}:</b> ${escapeTelegramHtml(value)}` : "");
  const base = (process.env.NEXT_PUBLIC_APP_URL || "https://makechurcheazy.com").replace(/\/$/, "");
  return [
    `⚠️ <b>Problem: ${escapeTelegramHtml(problemAreaLabel(text(props.area)))}</b>`,
    line("Name", text(user.name)),
    line("Church", text(user.churchName)),
    line("Email", text(user.email)),
    line("What the app said", text(props.reason) || "No reason was given"),
    line("While", text(props.step).replace(/[….]+$/, "")),
    line("App version", text(props.appVersion, 30)),
    line("Time", new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: process.env.TELEGRAM_NOTIFICATION_TIMEZONE?.trim() || "Africa/Lagos" }).format(at)),
    `${base}/admin/users/${encodeURIComponent(user.id)}?tab=activity`,
  ].filter(Boolean).join("\n");
}

/** Never throws: an alert must not stop the event from being saved. */
export async function alertProblem(
  user: ProblemUser,
  event: string,
  props: Record<string, unknown>,
  at: Date,
  deps: ProblemAlertDeps = {},
): Promise<boolean> {
  try {
    const area = text(props.area);
    if (event !== "app_problem" || !ALERT_AREAS.has(area) || !user.id) return false;
    const now = deps.now?.() ?? new Date();
    if (now.getTime() - at.getTime() > MAX_AGE_MS) return false;
    const claimed = await (deps.claim ?? claimInMongo)(`${user.id}:${area}`, now, new Date(now.getTime() - REPEAT_MS));
    if (!claimed) return false;
    return await (deps.send ?? sendTelegramMessage)(buildProblemMessage(user, props, at));
  } catch (error) {
    console.warn("[telegram] Problem alert failed:", error instanceof Error ? error.message : error);
    return false;
  }
}
