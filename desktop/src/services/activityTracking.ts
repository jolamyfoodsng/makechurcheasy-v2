/**
 * activityTracking.ts — the setup steps and problems the admin sees in a user's "Recent activity".
 *
 * Says which production software a church really uses (OBS, vMix or Studio), what was put on screen
 * from Studio, and where people get stuck, so problems can be fixed without having to ask them.
 *
 * Light on purpose: nothing here polls. Steps that repeat are sent once per window of time, and the
 * same problem is sent once every 10 minutes at most.
 *
 * Privacy: a problem is the message the app showed. Emails, file paths, link details and anything in
 * quotes (song titles, file names) are removed before it is sent.
 */

import { useEffect } from "react";
import { trackUseEvent } from "./tracking";
import { normalizeUsagePage } from "./usageTracker";

export type ProblemArea =
  | "sign_in"
  | "obs_setup"
  | "obs_connect"
  | "obs_dock"
  | "vmix_connect"
  | "vmix_setup"
  | "vmix_output"
  | "vmix_dock"
  | "dock"
  | "studio"
  | "ndi"
  | "song_import"
  | "app_error";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const PROBLEM_REPEAT_MS = 10 * MINUTE;
const MAX_PROBLEMS_PER_SESSION = 40;
const MAX_REASON = 180;
const SEEN_PREFIX = "mce_activity_seen_";

/** Remove anything personal from a message before it leaves the computer. */
export function cleanProblemReason(value: unknown): string {
  const raw = value instanceof Error ? value.message : typeof value === "string" ? value : value == null ? "" : String(value);
  const text = raw
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[^\s@"'<>()]+/g, "(email)")
    .replace(/[“"][^”"]*[”"]/g, "(name)")
    .replace(/\b(https?|wss?):\/\/([^/\s?#]+)[^\s]*/gi, "$1://$2")
    .replace(/file:\/\/\S+/gi, "(file)")
    // Windows paths may hold spaces, so everything up to the end of the sentence goes.
    .replace(/\b[A-Za-z]:[\\/][^\n:*?<>|]*/g, "(file)")
    .replace(/(^|[\s(=:])\/(?:Users|home|Volumes|private|var|tmp|Applications|Library)\/[^\n:,;)]*/g, "$1(file)")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > MAX_REASON ? `${text.slice(0, MAX_REASON - 1)}…` : text;
}

/** True the first time in `windowMs`. Kept in storage, so every window of the app shares it. */
function firstIn(key: string, windowMs: number): boolean {
  try {
    const now = Date.now();
    const last = Number(localStorage.getItem(SEEN_PREFIX + key));
    if (last > 0 && now - last >= 0 && now - last < windowMs) return false;
    localStorage.setItem(SEEN_PREFIX + key, String(now));
  } catch {
    // Storage unavailable: better sent twice than not at all.
  }
  return true;
}

const recentProblems = new Map<string, number>();
let problemsSent = 0;

/** Record something that went wrong for the user. `step` is what they were doing. */
export function trackProblem(area: ProblemArea, reason: unknown, details: { step?: string; code?: string } = {}): void {
  try {
    const message = cleanProblemReason(reason) || "No reason was given";
    const key = `${area}|${message}`;
    const now = Date.now();
    const last = recentProblems.get(key);
    if (last !== undefined && now - last < PROBLEM_REPEAT_MS) return;
    if (problemsSent >= MAX_PROBLEMS_PER_SESSION) return;
    recentProblems.set(key, now);
    problemsSent += 1;
    const step = cleanProblemReason(details.step);
    trackUseEvent("app_problem", {
      area,
      reason: message,
      ...(step ? { step } : {}),
      ...(details.code ? { code: details.code } : {}),
      ...(typeof __APP_VERSION__ !== "undefined" ? { appVersion: __APP_VERSION__ } : {}),
    });
  } catch {
    // Tracking should never break the app
  }
}

/** Report the error a screen is showing, once, when it appears. */
export function useReportedProblem(area: ProblemArea, error: string | null | undefined, step: string): void {
  useEffect(() => {
    if (error) trackProblem(area, error, { step });
  }, [area, error, step]);
}

// ── OBS ─────────────────────────────────────────────────────────────────────

/** The setup finished. `dockInstalled` is whether OBS really loaded the MakeChurchEazy dock. */
export function trackObsSetupCompleted(how: "manual", dockInstalled: boolean): void {
  trackUseEvent("obs_setup_completed", { how, dockInstalled });
}

/** OBS shows its docks in its own browser, which names itself "OBS/<version>". */
export function obsVersionFromUserAgent(userAgent: string): string | null {
  return userAgent.match(/\bOBS\/([\w.-]+)/)?.[1] ?? null;
}

/** The Dock page started. Only counted inside OBS or in the app's own vMix Dock window. */
export function trackDockOpened(output: "obs" | "vmix"): void {
  const obsVersion = obsVersionFromUserAgent(typeof navigator !== "undefined" ? navigator.userAgent : "");
  if (obsVersion) {
    if (firstIn("obs_dock_opened", 12 * HOUR)) trackUseEvent("obs_dock_opened", { obsVersion });
  } else if (output === "vmix") {
    if (firstIn("vmix_dock_opened", 12 * HOUR)) trackUseEvent("vmix_dock_opened");
  }
}

// ── vMix ────────────────────────────────────────────────────────────────────

export function trackVmixConnected(version?: string, edition?: string): void {
  if (!firstIn("vmix_connected", 12 * HOUR)) return;
  trackUseEvent("vmix_connected", { ...(version ? { version } : {}), ...(edition ? { edition } : {}) });
}

/** `outcome` "manual": vMix would not add the input, so the user had to paste the link. "link": the Free plan's link was opened. */
export function trackVmixSetupCompleted(outcome: string, mode: string): void {
  trackUseEvent("vmix_setup_completed", { outcome, mode });
}

// ── Studio ──────────────────────────────────────────────────────────────────

export function trackStudioOpened(): void {
  if (firstIn("studio_opened", 30 * MINUTE)) trackUseEvent("studio_opened");
}

/** An output was opened: on a projector / TV ("screen") or in a window on this computer. */
export function trackStudioOutputOpened(feed: string, where: "screen" | "window"): void {
  trackUseEvent("studio_output_opened", { feed, where });
}

const STUDIO_SHOWN_EVENT = {
  bible: "bible_present",
  worship: "worship_song_presented",
  notes: "note_shown",
  media: "media_presented",
} as const;

/**
 * Something was put on the Studio output. It uses the same event names as the Dock (marked with where
 * it came from), so Studio churches count in the usage numbers too. `details` says which verse, song,
 * file and theme (see the privacy note in tracking.ts); the words themselves are never sent.
 */
export function trackStudioShown(
  module: keyof typeof STUDIO_SHOWN_EVENT,
  overlayMode?: string,
  mediaType?: string,
  details: { ref?: string; translation?: string; songTitle?: string; section?: string; mediaName?: string; themeName?: string } = {},
): void {
  const known = Object.entries(details)
    .map(([key, value]) => [key, (value ?? "").replace(/\s+/g, " ").trim().slice(0, 80)])
    .filter(([, value]) => value);
  trackUseEvent(STUDIO_SHOWN_EVENT[module], {
    source: "studio",
    ...(module === "media" ? { type: mediaType || "unknown" } : overlayMode ? { overlayMode } : {}),
    ...Object.fromEntries(known),
  });
}

// ── Crashes ─────────────────────────────────────────────────────────────────

/** Browser noise that the user never notices. */
function isHarmless(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  const message = cleanProblemReason(error);
  return name === "AbortError" || !message || /ResizeObserver loop|^Script error\.?$|play\(\) request was interrupted/i.test(message);
}

/** Report an unexpected error with the page it happened on. */
export function trackAppError(error: unknown, prefix = ""): void {
  if (isHarmless(error)) return;
  const page = typeof window !== "undefined"
    ? normalizeUsagePage(window.location.hash.replace(/^#/, "") || window.location.pathname)
    : "";
  trackProblem("app_error", `${prefix}${cleanProblemReason(error)}`, { step: page });
}

/** Test hook. */
export function resetActivityTrackingForTests(): void {
  recentProblems.clear();
  problemsSent = 0;
}
