const MINUTE = 60_000;
const DAY = 86_400_000;

/** "5d 12h left", "3h 20m left" or "12m left". "Ended" once the time is up. */
export function formatTrialTimeLeft(msLeft: number): string {
  if (!(msLeft > 0)) return "Ended";
  const minutes = Math.floor(msLeft / MINUTE);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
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
