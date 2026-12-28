import clientPromise from "./mongodb";
import { COLLECTIONS } from "./db";

export const WEEKEND_AUDIENCE = "used_weekend";

// Saturday and Sunday are counted on Lagos time (UTC+1, no daylight saving).
const OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The current weekend on Saturday or Sunday, otherwise the one just gone. `end` is exclusive. */
export function lastWeekendRange(now: Date = new Date()): { start: Date; end: Date } {
  const local = new Date(now.getTime() + OFFSET_MS);
  const sinceSaturday = (local.getUTCDay() + 1) % 7;
  const saturday = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - sinceSaturday * DAY_MS;
  return { start: new Date(saturday - OFFSET_MS), end: new Date(saturday + 2 * DAY_MS - OFFSET_MS) };
}

/**
 * Ids of users with recorded activity last weekend. Activity events keep the full
 * history; `lastActive` only holds the latest visit, so it adds people mainly when
 * the email is sent soon after the weekend.
 */
export async function loadWeekendUserIds(now: Date = new Date()): Promise<Set<string>> {
  return loadActiveUserIds(lastWeekendRange(now));
}

export const MAX_ACTIVE_DAYS = 365;

/** "last_4d" means active in the last 4 days. Returns null for any other audience. */
export function parseLastDaysAudience(audience: string): number | null {
  const days = Number(/^last_(\d+)d$/.exec(audience)?.[1]);
  return days >= 1 && days <= MAX_ACTIVE_DAYS ? days : null;
}

export function lastDaysRange(days: number, now: Date = new Date()): { start: Date; end: Date } {
  return { start: new Date(now.getTime() - days * DAY_MS), end: new Date(now.getTime() + 1) };
}

export async function loadActiveUserIds({ start, end }: { start: Date; end: Date }): Promise<Set<string>> {
  const db = (await clientPromise).db();
  const iso = { $gte: start.toISOString(), $lt: end.toISOString() };

  const [events, sessions, users] = await Promise.all([
    db.collection(COLLECTIONS.ACTIVITY_EVENTS)
      .aggregate([
        { $match: { $or: [{ timestamp: { $gte: start, $lt: end } }, { timestamp: iso }] } },
        { $group: { _id: "$userId" } },
      ])
      .toArray(),
    db.collection(COLLECTIONS.SECURITY_SESSIONS)
      .aggregate([{ $match: { lastActive: iso } }, { $group: { _id: "$userId" } }])
      .toArray(),
    db.collection("users").find({ lastActive: iso }, { projection: { _id: 1 } }).toArray(),
  ]);

  return new Set([...events, ...sessions, ...users].filter((row) => row._id).map((row) => String(row._id)));
}
