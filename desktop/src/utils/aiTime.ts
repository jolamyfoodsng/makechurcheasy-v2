/** "7h 30m", "45m" or "0m" for an amount of Verse AI time given in minutes. */
export function formatAiTime(totalMinutes: number): string {
  const minutes = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0) return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
  return `${rest}m`;
}

/**
 * Turns a credit balance into listening time. Verse AI costs `creditsPerMinute` credits for each
 * minute, so 120 credits at 1 credit a minute is 2 hours.
 */
export function creditsToMinutes(credits: number, creditsPerMinute: number): number {
  if (!(creditsPerMinute > 0)) return 0;
  return Math.max(0, credits) / creditsPerMinute;
}
