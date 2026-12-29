const MINUTE = 60_000;
const DAY = 86_400_000;

/** The time left as numbers, so the wording can be translated. Null once the time is up. */
export function trialTimeParts(msLeft: number): { days: number; hours: number; minutes: number } | null {
  if (!(msLeft > 0)) return null;
  const total = Math.max(1, Math.floor(msLeft / MINUTE));
  return { days: Math.floor(total / 1440), hours: Math.floor((total % 1440) / 60), minutes: total % 60 };
}

/** How far through the trial the user is, from 0 to 1, or null when the length isn't known. */
export function trialProgress(
  trial: { startedAt?: string; endsAt?: string; durationDays?: number } | null | undefined,
  now: number,
): number | null {
  if (!trial?.endsAt) return null;
  const end = new Date(trial.endsAt).getTime();
  if (!Number.isFinite(end)) return null;
  let start = trial.startedAt ? new Date(trial.startedAt).getTime() : NaN;
  if (!Number.isFinite(start) && trial.durationDays && trial.durationDays > 0) {
    start = end - trial.durationDays * DAY;
  }
  if (!Number.isFinite(start) || end <= start) return null;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}
