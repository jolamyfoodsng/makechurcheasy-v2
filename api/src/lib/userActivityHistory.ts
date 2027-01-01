/**
 * userActivityHistory.ts — everything the admin user list needs from all-time activity, in one read.
 *
 * activity_events is the biggest collection. Reading it once for "last seen", once for all-time use and
 * once for the first and last real use made the user list take over a minute, so this groups it a single time.
 */
import { ObjectId, type Db } from "mongodb";
import { USE_EVENT_NAMES } from "./userEngagement";
import { summarizeUse, type OverallActivity, type StreamRow } from "./weeklyActivity";

/** One row per user and day of real use, plus one row per user (day null) for everything else. */
export interface HistoryRow {
  userId: unknown;
  use: boolean;
  day: string | null;
  count: number;
  first: Date | string | null;
  last: Date | string | null;
  seen: Date | string | null;
}

export interface ActivityHistory {
  overall: Map<string, OverallActivity>;
  realUse: Map<string, { firstUseAt: string; lastUseAt: string }>;
  /** The newest event of any kind. */
  lastSeen: Map<string, string>;
}

const ms = (value: unknown): number => {
  const n = value ? new Date(value as string | Date).getTime() : NaN;
  return Number.isFinite(n) && n > 0 ? n : NaN;
};

export function summarizeHistory(rows: HistoryRow[], streams: StreamRow[], userIds: string[]): ActivityHistory {
  const wanted = new Set(userIds);
  const days: Array<{ userId: string; day: string; count: number }> = [];
  const use = new Map<string, { first: number; last: number }>();
  const seen = new Map<string, number>();

  for (const row of rows) {
    // Older events may store the user id as an ObjectId; String() makes both kinds match.
    const id = String(row.userId);
    if (!wanted.has(id)) continue;
    const seenAt = ms(row.seen);
    if (Number.isFinite(seenAt)) seen.set(id, Math.max(seen.get(id) ?? 0, seenAt));
    if (!row.use) continue;
    if (row.day) days.push({ userId: id, day: row.day, count: row.count });
    const first = ms(row.first);
    const last = ms(row.last);
    if (!Number.isFinite(first) || !Number.isFinite(last)) continue;
    const prev = use.get(id);
    use.set(id, { first: Math.min(prev?.first ?? first, first), last: Math.max(prev?.last ?? last, last) });
  }

  const summary = summarizeUse(days, streams.filter((s) => wanted.has(String(s.userId))));
  const iso = (n: number) => new Date(n).toISOString();
  return {
    overall: new Map(userIds.map((id) => [id, summary.get(id) ?? { activeDays: 0, actions: 0, firstUseAt: null }])),
    realUse: new Map([...use].map(([id, u]) => [id, { firstUseAt: iso(u.first), lastUseAt: iso(u.last) }])),
    lastSeen: new Map([...seen].map(([id, n]) => [id, iso(n)])),
  };
}

/** A page of people reads only their events. A long list covers everyone anyway, so it reads the lot without a filter. */
export async function loadActivityHistory(db: Db, userIds: string[]): Promise<ActivityHistory> {
  if (!userIds.length) return summarizeHistory([], [], []);
  // Older events may store the user id as an ObjectId; match both.
  const match = userIds.length <= 100
    ? { userId: { $in: [...userIds, ...userIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id))] } }
    : {};
  const [rows, streams] = await Promise.all([
    db.collection("activity_events").aggregate<HistoryRow>([
      { $match: match },
      { $project: { userId: 1, timestamp: 1, createdAt: 1, use: { $in: ["$event", USE_EVENT_NAMES] } } },
      {
        $group: {
          _id: {
            userId: "$userId",
            use: "$use",
            day: { $cond: ["$use", { $dateToString: { format: "%Y-%m-%d", date: "$timestamp" } }, null] },
          },
          count: { $sum: 1 },
          first: { $min: "$timestamp" },
          last: { $max: "$timestamp" },
          seen: { $max: { $ifNull: ["$timestamp", "$createdAt"] } },
        },
      },
      { $project: { _id: 0, userId: "$_id.userId", use: "$_id.use", day: "$_id.day", count: 1, first: 1, last: 1, seen: 1 } },
    ], { allowDiskUse: true }).toArray(),
    db.collection("multistream_sessions").find(
      match,
      { projection: { userId: 1, startedAt: 1, usedSeconds: 1 } },
    ).toArray() as unknown as Promise<StreamRow[]>,
  ]);
  return summarizeHistory(rows, streams, userIds);
}
