/**
 * aiAssistService.ts — the small AI helpers in Worship and Notes (summaries).
 *
 * They are paid for with the Verse AI time (the same balance Verse AI listening and Follow
 * singing use). The server takes the time after the answer is ready, so a failed request costs
 * nothing, and it updates the credits shown on the Credits page too.
 */

import { getDeviceId, getDeviceSecret } from "./authService";

const API_BASE = import.meta.env.VITE_AUTH_API_URL || "https://api.makechurcheazy.com";

export type AiAssistTask = "summarize-note" | "summarize-song";

/** What one use costs, in Verse AI credits (1 credit = 1 minute). Matches the server. */
export const AI_ASSIST_CREDITS = 1;

export interface AiAssistResult {
  answer: string;
  /** Verse AI credits left after this use, or null when unlimited. */
  creditsLeft: number | null;
}

export class AiAssistError extends Error {
  constructor(message: string, readonly outOfTime = false) {
    super(message);
    this.name = "AiAssistError";
  }
}

export async function runAiAssist(task: AiAssistTask, title: string, text: string): Promise<AiAssistResult> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const deviceId = getDeviceId();
  const deviceSecret = getDeviceSecret();
  if (deviceId) headers["X-Device-Id"] = deviceId;
  if (deviceSecret) headers["X-Device-Secret"] = deviceSecret;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/device/ai/assist`, {
      method: "POST",
      headers,
      body: JSON.stringify({ task, title, text }),
    });
  } catch {
    throw new AiAssistError("Could not reach the server. Check your internet and try again.");
  }

  const data = (await res.json().catch(() => ({}))) as {
    answer?: string;
    error?: string;
    reason?: string;
    balance?: { totalAvailableCredits?: number; unlimited?: boolean };
  };

  if (res.ok && data.answer) {
    const credits = data.balance?.unlimited ? null : data.balance?.totalAvailableCredits;
    // The server also took the credits, so refresh the number the app shows.
    void import("./credits").then((m) => m.syncCreditsWithBackend({ force: true })).catch(() => {});
    return { answer: data.answer, creditsLeft: typeof credits === "number" ? Math.floor(credits) : null };
  }
  if (res.status === 402) {
    throw new AiAssistError("You are out of Verse AI time. Add more in your account to use AI summaries.", true);
  }
  if (res.status === 404) {
    throw new AiAssistError("AI summaries are not available on the server yet.");
  }
  throw new AiAssistError(data.error || "The AI could not answer right now. Nothing was charged.");
}
