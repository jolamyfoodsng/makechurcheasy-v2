import { getDeviceApiBaseCandidates, getDeviceId, getDeviceSecret } from "./authService";

export type LiveHelpTopic = "setup" | "problem" | "question" | "other";

/** The longest note the server accepts for an "Other" request. */
export const LIVE_HELP_NOTE_MAX = 500;

export interface LiveHelpSession {
  slotId: string;
  day: string;
  watTime: string;
  startsAt: string;
  durationMin: number;
}

export interface LiveHelpRegistration {
  slotId: string;
  startsAt: string;
  topic: LiveHelpTopic;
  /** What the person wrote when they chose "Other". */
  note?: string;
  weekly: boolean;
  meetUrl: string | null;
  calendarUrl: string;
}

export interface LiveHelpState {
  sessions: LiveHelpSession[];
  registration: LiveHelpRegistration | null;
}

function authHeaders(): Record<string, string> {
  const deviceId = getDeviceId();
  const deviceSecret = getDeviceSecret();
  return {
    ...(deviceId ? { "X-Device-Id": deviceId } : {}),
    ...(deviceSecret ? { "X-Device-Secret": deviceSecret } : {}),
  };
}

async function call<T>(method: "GET" | "POST" | "DELETE", body?: unknown): Promise<T> {
  let lastError = "Could not reach the server. Check your internet connection and try again.";
  for (const apiBase of getDeviceApiBaseCandidates()) {
    try {
      const res = await fetch(`${apiBase}/api/live-sessions`, {
        method,
        headers: { ...authHeaders(), ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data as T;
      // A real answer from the server (e.g. "pick a session"): do not try other servers.
      lastError = typeof data.error === "string" ? data.error : lastError;
      if (res.status < 500) break;
    } catch {
      // try the next server
    }
  }
  throw new Error(lastError);
}

export const fetchLiveHelp = () => call<LiveHelpState>("GET");

export async function bookLiveHelp(input: { slotId: string; topic: LiveHelpTopic; note?: string; weekly: boolean }) {
  const data = await call<{ registration: LiveHelpRegistration }>("POST", input);
  return data.registration;
}

export const cancelLiveHelp = () => call<{ cancelled: boolean }>("DELETE");

/** Opens a link in the person's browser. */
export async function openExternalLink(url: string): Promise<void> {
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}
