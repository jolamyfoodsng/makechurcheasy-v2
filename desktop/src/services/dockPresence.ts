/**
 * dockPresence.ts — lets the app know the Dock is really open inside OBS.
 *
 * OBS shows its docks in its own browser, which cannot message the app directly, so the Dock checks in
 * with the app's local server. The server only counts check-ins from OBS's browser: the same page open
 * in Chrome, or in the vMix Dock window, does not prove the Dock was added to OBS.
 */
import { invoke } from "@tauri-apps/api/core";
import { obsVersionFromUserAgent } from "./activityTracking";

const CHECK_IN_MS = 15_000;
/** A Dock that checked in this recently is still open. */
export const DOCK_SEEN_WINDOW_MS = 40_000;
/** Longer than the time between two check-ins, so an open Dock is always heard. */
const VERIFY_MS = 20_000;

/** Called once by the Dock page. Does nothing outside OBS. */
export function startDockCheckIn(): void {
  if (!obsVersionFromUserAgent(navigator.userAgent)) return;
  const checkIn = () => {
    void fetch("/api/dock/seen", { method: "POST", cache: "no-store" }).catch(() => { /* the app is closed */ });
  };
  checkIn();
  window.setInterval(checkIn, CHECK_IN_MS);
}

/** Milliseconds since a Dock inside OBS last checked in, or null if none has since the app started. */
async function dockSeenAgoMs(): Promise<number | null> {
  try {
    return await invoke<number | null>("obs_dock_seen_ms");
  } catch {
    return null;
  }
}

/** Waits a short while for the Dock to be open inside OBS. */
export async function waitForDockInObs(
  cancelled: { current: boolean },
  options: { timeoutMs?: number; everyMs?: number; seenAgo?: () => Promise<number | null> } = {},
): Promise<boolean> {
  const { timeoutMs = VERIFY_MS, everyMs = 1000, seenAgo = dockSeenAgoMs } = options;
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const ago = await seenAgo();
    if (cancelled.current) return false;
    if (ago !== null && ago <= DOCK_SEEN_WINDOW_MS) return true;
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, everyMs));
  }
}
