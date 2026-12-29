/** multistreamHistoryService.ts — past multi-streams for the account, read from the server. */

import { getDeviceApiBaseCandidates, getDeviceId, getDeviceSecret } from "./authService";

export interface StreamHistoryEntry {
  startedAt: string;
  endedAt: string;
  usedSeconds: number;
  platforms: string[];
  live: boolean;
}

/** The server answered, but could not give the history (so the internet connection is fine). */
export class StreamHistoryUnavailableError extends Error {}

/** Throws when the history cannot be read, so the screen never shows a failure as "no streams". */
export async function fetchStreamHistory(month: string): Promise<StreamHistoryEntry[]> {
  const deviceId = getDeviceId();
  if (!deviceId) throw new Error("Not signed in");
  const deviceSecret = getDeviceSecret();
  let answered = false;
  for (const apiBase of getDeviceApiBaseCandidates()) {
    try {
      const response = await fetch(`${apiBase}/api/broadcast/history?month=${encodeURIComponent(month)}`, {
        headers: { "X-Device-Id": deviceId, ...(deviceSecret ? { "X-Device-Secret": deviceSecret } : {}) },
        credentials: "omit",
      });
      answered = true;
      if (!response.ok) continue;
      const data = (await response.json()) as { streams?: StreamHistoryEntry[] };
      if (Array.isArray(data.streams)) return data.streams;
    } catch {
      // Try the next configured API endpoint.
    }
  }
  if (answered) throw new StreamHistoryUnavailableError("Stream history is not available");
  throw new Error("Could not reach the server");
}
