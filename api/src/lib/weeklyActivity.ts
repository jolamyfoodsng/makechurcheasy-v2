/**
 * weeklyActivity.ts — real use per calendar week (Monday to Sunday), one row per day.
 *
 * "Use" means what userEngagement counts as use: presenting, searching, importing, uploading,
 * voice and multi-stream. Opening the app is shown, but does not make a day active. Days are UTC.
 */
import { ObjectId, type Db } from "mongodb";
import { ENGAGEMENT_EVENTS, TRACKED_EVENTS, USE_EVENT_NAMES, type EngagementMetric } from "@/lib/userEngagement";

const DAY_MS = 24 * 3600 * 1000;

export interface ActivityDay {
  date: string;
  /** Times something was presented, searched, imported, uploaded or voice was used. */
  actions: number;
  opened: boolean;
  streamSeconds: number;
  counts: Partial<Record<EngagementMetric, number>>;
}

export interface ActivityWeek {
  /** Monday, YYYY-MM-DD. */
  start: string;
  activeDays: number;
  actions: number;
  days: ActivityDay[];
}

export interface DayBucket { userId: string; event: string; day: string; count: number }
export interface StreamRow { userId: string; startedAt: Date; usedSeconds: number }

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function mondayOf(now: Date): number {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return midnight - ((now.getUTCDay() + 6) % 7) * DAY_MS;
}

const METRIC_OF = new Map<string, EngagementMetric>(
  (Object.entries(ENGAGEMENT_EVENTS) as Array<[EngagementMetric, readonly string[]]>)
    .flatMap(([metric, events]) => events.map((event) => [event, metric] as [string, EngagementMetric])),
);
const USE = new Set(USE_EVENT_NAMES);

/** Newest week first. */
export function buildWeeks(buckets: DayBucket[], streams: StreamRow[], weeks: number, now: Date): ActivityWeek[] {
  const thisMonday = mondayOf(now);
  const byDate = new Map<string, ActivityDay>();
  const result: ActivityWeek[] = Array.from({ length: weeks }, (_, w) => {
    const monday = thisMonday - w * 7 * DAY_MS;
    const days = Array.from({ length: 7 }, (_, d) => {
      const day: ActivityDay = { date: isoDay(monday + d * DAY_MS), actions: 0, opened: false, streamSeconds: 0, counts: {} };
      byDate.set(day.date, day);
      return day;
    });
    return { start: isoDay(monday), activeDays: 0, actions: 0, days };
  });

  for (const b of buckets) {
    const day = byDate.get(b.day);
    const metric = METRIC_OF.get(b.event);
    if (!day || !metric) continue;
    day.opened = true;
    day.counts[metric] = (day.counts[metric] || 0) + b.count;
    if (USE.has(b.event)) day.actions += b.count;
  }
  for (const s of streams) {
    const started = new Date(s.startedAt).getTime();
    const day = Number.isFinite(started) ? byDate.get(isoDay(started)) : undefined;
    if (!day) continue;
    day.opened = true;
    day.streamSeconds += Math.max(0, Number(s.usedSeconds) || 0);
    day.actions += 1;
  }
  for (const week of result) {
    week.activeDays = week.days.filter((d) => d.actions > 0).length;
    week.actions = week.days.reduce((sum, d) => sum + d.actions, 0);
  }
  return result;
}

/** The last `weeks` calendar weeks for many users, in two queries. */
export async function loadWeeklyActivity(db: Db, userIds: string[], weeks: number, now = new Date()): Promise<Map<string, ActivityWeek[]>> {
  const since = new Date(mondayOf(now) - (weeks - 1) * 7 * DAY_MS);
  const idVariants: Array<string | ObjectId> = [
    ...userIds,
    ...userIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id)),
  ];
  const [buckets, streams] = await Promise.all([
    db.collection("activity_events").aggregate<DayBucket>([
      { $match: { userId: { $in: idVariants }, event: { $in: TRACKED_EVENTS }, timestamp: { $gte: since, $lte: now } } },
      {
        $group: {
          _id: { userId: { $toString: "$userId" }, event: "$event", day: { $dateToString: { format: "%Y-%m-%d", date: "$timestamp" } } },
          count: { $sum: 1 },
        },
      },
      { $project: { _id: 0, userId: "$_id.userId", event: "$_id.event", day: "$_id.day", count: 1 } },
    ], { allowDiskUse: true }).toArray(),
    db.collection("multistream_sessions").find(
      { userId: { $in: userIds }, startedAt: { $gte: since } },
      { projection: { userId: 1, startedAt: 1, usedSeconds: 1 } },
    ).toArray() as unknown as Promise<StreamRow[]>,
  ]);

  const group = <T extends { userId: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const row of rows) {
      const id = String(row.userId);
      if (!map.has(id)) map.set(id, []);
      map.get(id)!.push(row);
    }
    return map;
  };
  const bucketsOf = group(buckets);
  const streamsOf = group(streams);
  return new Map(userIds.map((id) => [id, buildWeeks(bucketsOf.get(id) || [], streamsOf.get(id) || [], weeks, now)]));
}

export interface OverallActivity {
  /** UTC days with real use. */
  activeDays: number;
  actions: number;
  firstUseAt: string | null;
}

/** One row per user and day; a multi-stream session counts as one action, as in the weeks. */
export function summarizeUse(days: Array<{ userId: string; day: string; count: number }>, streams: StreamRow[]): Map<string, OverallActivity> {
  const seen = new Map<string, { days: Set<string>; actions: number; first: string }>();
  const add = (userId: string, day: string, count: number) => {
    const row = seen.get(userId) ?? { days: new Set<string>(), actions: 0, first: day };
    row.days.add(day);
    row.actions += count;
    if (day < row.first) row.first = day;
    seen.set(userId, row);
  };
  for (const d of days) add(String(d.userId), d.day, d.count);
  for (const s of streams) {
    const started = new Date(s.startedAt).getTime();
    if (Number.isFinite(started)) add(String(s.userId), isoDay(started), 1);
  }
  return new Map([...seen].map(([id, row]) => [id, { activeDays: row.days.size, actions: row.actions, firstUseAt: row.first }]));
}

/** All-time use for many users, in two queries. Every requested user gets a row. */
export async function loadOverallActivity(db: Db, userIds: string[]): Promise<Map<string, OverallActivity>> {
  if (!userIds.length) return new Map();
  const idVariants: Array<string | ObjectId> = [
    ...userIds,
    ...userIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id)),
  ];
  const [days, streams] = await Promise.all([
    db.collection("activity_events").aggregate<{ userId: string; day: string; count: number }>([
      { $match: { userId: { $in: idVariants }, event: { $in: USE_EVENT_NAMES } } },
      {
        $group: {
          _id: { userId: { $toString: "$userId" }, day: { $dateToString: { format: "%Y-%m-%d", date: "$timestamp" } } },
          count: { $sum: 1 },
        },
      },
      { $project: { _id: 0, userId: "$_id.userId", day: "$_id.day", count: 1 } },
    ], { allowDiskUse: true }).toArray(),
    db.collection("multistream_sessions").find(
      { userId: { $in: userIds } },
      { projection: { userId: 1, startedAt: 1, usedSeconds: 1 } },
    ).toArray() as unknown as Promise<StreamRow[]>,
  ]);
  const summary = summarizeUse(days.filter((d) => d.day), streams);
  return new Map(userIds.map((id) => [id, summary.get(id) ?? { activeDays: 0, actions: 0, firstUseAt: null }]));
}
