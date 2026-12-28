/**
 * countdownLiveSession.ts — remembers which countdown page is open in the output, so time, pause and
 * text size changes can be sent to that page instead of giving the source a new address.
 *
 * A new address makes OBS throw the page away and load it again: the countdown goes off and comes
 * back on air. Kept in localStorage so it still works after the Dock reloads mid-countdown.
 */
export const COUNTDOWN_UPDATE_EVENT = "mce-countdown-update";

const KEY = "mce-dock-countdown-session";

export interface CountdownLiveSession {
  /** Sent in the page's address and in every update; a page ignores updates that are not its own. */
  session: string;
  countdownId: string;
  /** Where it was put. Different places need a real push. */
  targets: string;
}

export interface CountdownTarget { sceneName: string; contentSourceName: string }

export const describeTargets = (targets: CountdownTarget[]): string =>
  JSON.stringify(targets.map((t) => [t.sceneName, t.contentSourceName]));

export function newSessionId(): string {
  return `cd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function readCountdownSession(): CountdownLiveSession | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null") as CountdownLiveSession | null;
    return raw && raw.session && raw.countdownId ? raw : null;
  } catch { return null; }
}

export function writeCountdownSession(session: CountdownLiveSession | null): void {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    else localStorage.removeItem(KEY);
  } catch { /* ignore */ }
}

/** The session to update in place, or null when the countdown has to be pushed properly. */
export function sessionFor(countdownId: string, targets: CountdownTarget[]): CountdownLiveSession | null {
  const live = readCountdownSession();
  return live && live.countdownId === countdownId && live.targets === describeTargets(targets) ? live : null;
}

type ObsCall = (requestType: string, requestData: Record<string, unknown>) => Promise<unknown>;

/** Hands the new state to the open page. False when OBS could not pass it on. */
export async function sendCountdownUpdate(call: ObsCall, session: string, payload: object): Promise<boolean> {
  try {
    await call("CallVendorRequest", {
      vendorName: "obs-browser",
      requestType: "emit_event",
      requestData: {
        event_name: COUNTDOWN_UPDATE_EVENT,
        // The page gets event_data as the event's detail.
        event_data: { session, payload },
      },
    });
    return true;
  } catch {
    return false;
  }
}
