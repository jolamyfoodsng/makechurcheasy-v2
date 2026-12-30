import type { UserDetail } from "./types";

export type ActivityWeek = NonNullable<UserDetail["activityWeeks"]>[number];

/** "22 – 28 Dec" for the week starting on that Monday (weeks are UTC). */
export function weekRange(start: string): string {
  const from = new Date(`${start}T00:00:00Z`);
  const to = new Date(from.getTime() + 6 * 24 * 3600 * 1000);
  const fmt = (d: Date, month: boolean) =>
    d.toLocaleDateString("en-GB", { day: "numeric", ...(month ? { month: "short" } : {}), timeZone: "UTC" });
  return `${fmt(from, from.getUTCMonth() !== to.getUTCMonth())} – ${fmt(to, true)}`;
}

export function weekName(week: ActivityWeek, index: number): string {
  return index === 0 ? "This week" : index === 1 ? "Last week" : weekRange(week.start);
}
