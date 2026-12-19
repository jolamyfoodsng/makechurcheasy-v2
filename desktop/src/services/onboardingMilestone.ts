/**
 * Tells the backend that someone reached a setup milestone, at most once per install.
 * Used by the first-run onboarding and by the OBS & vMix setup page.
 */
import { getDeviceId } from "./authService";

const API_BASE =
  import.meta.env.VITE_AUTH_API_URL ||
  "https://api.makechurcheazy.com";

function readLocalValue(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeLocalValue(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* A milestone can be sent again next session. */ }
}

export function fireMilestone(milestone: string) {
  // Guard: ensure each milestone is only fired once per install
  const milestoneKey = `mce-milestone-${milestone}`;
  if (readLocalValue(milestoneKey) === "true") {
    return;
  }
  writeLocalValue(milestoneKey, "true");

  try {
    const deviceId = getDeviceId();
    fetch(`${API_BASE}/api/onboarding/milestone`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(deviceId ? { "X-Device-Id": deviceId } : {}),
      },
      body: JSON.stringify({ milestone, timestamp: new Date().toISOString() }),
    }).catch(() => { });
  } catch {
    // Not critical
  }
}
