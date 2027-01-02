const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:3004";

/**
 * How many free trial days a new church gets right now, from Admin > Settings > Trial.
 * Null when the trial is off or the setting can't be read: the page then leaves the trial out
 * instead of promising a length that may be wrong.
 */
export async function getTrialDays(): Promise<number | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/config/desktop`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const { trial } = await res.json();
    const days = Number(trial?.defaultDurationDays);
    return trial?.enabled === true && Number.isInteger(days) && days > 0 ? days : null;
  } catch {
    return null;
  }
}
