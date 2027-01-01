/**
 * activationFunnelEvents.ts — the activity the Activation page needs, grouped by the database.
 *
 * The page only asks "did this person ever do X" and "did they come back within 7 days of signing up".
 * Sending every activity record to the server to answer that stopped the page from loading, so this returns
 * the first and last time of each event per person instead (per day for the events that count as a return).
 *
 * First and last per day is exact for the return check: its window is longer than a day, so if any event of a
 * day falls inside the window, the first or the last event of that day does too.
 */
import type { Db } from "mongodb";
import { CORE_USE_EVENTS, PAYWALL_EVENTS, RETURN_EVENTS } from "./activation";

export interface FunnelEvent {
  event: string;
  timestamp: Date | null;
}

const FUNNEL_EVENT_NAMES = [
  ...new Set([
    "onboarding_started",
    "onboarding_completed",
    "obs_connected",
    "checkout_started",
    "trial_activated",
    ...CORE_USE_EVENTS,
    ...PAYWALL_EVENTS,
    ...RETURN_EVENTS,
  ]),
];

const asDate = (field: string) => ({ $convert: { input: field, to: "date", onError: null, onNull: null } });

export async function loadFunnelEvents(db: Db, userIds: string[]): Promise<Map<string, FunnelEvent[]>> {
  const byUser = new Map<string, FunnelEvent[]>();
  if (!userIds.length) return byUser;

  const rows = await db.collection("activity_events").aggregate<{
    _id: { userId: string; event: string };
    first: Date | null;
    last: Date | null;
  }>([
    { $match: { userId: { $in: userIds }, event: { $in: FUNNEL_EVENT_NAMES } } },
    { $project: { _id: 0, userId: 1, event: 1, at: { $ifNull: [asDate("$timestamp"), asDate("$createdAt")] } } },
    {
      $group: {
        _id: {
          userId: "$userId",
          event: "$event",
          day: {
            $cond: [{ $in: ["$event", [...RETURN_EVENTS]] }, { $dateToString: { format: "%Y-%m-%d", date: "$at" } }, null],
          },
        },
        first: { $min: "$at" },
        last: { $max: "$at" },
      },
    },
  ], { allowDiskUse: true }).toArray();

  for (const row of rows) {
    const list = byUser.get(row._id.userId) || [];
    list.push({ event: row._id.event, timestamp: row.first }, { event: row._id.event, timestamp: row.last });
    byUser.set(row._id.userId, list);
  }
  return byUser;
}
