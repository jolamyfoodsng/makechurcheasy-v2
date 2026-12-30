/**
 * userFriction.ts — where people get stuck, for the admin "Problems" page.
 *
 *   problems  what the app told people when something failed, grouped, with who it happened to
 *   software  how many people use OBS, vMix and Studio (counts people, not events)
 *   stuck     people who signed up in the period and stopped before showing anything
 *
 * vMix and Studio use was not sent as events by older app versions. For those people the page views
 * and clicks in usage_events are used, so the numbers are right before everyone has updated.
 */

import { ObjectId, type Db } from "mongodb";
import { COLLECTIONS } from "./db";
import { CORE_USE_EVENTS } from "./activation";
import { PROBLEM_EVENTS, problemAreaLabel } from "./activityDescribe";

const SHOWN_EVENTS = [...Array.from(CORE_USE_EVENTS), "note_shown", "countdown_shown", "clock_shown", "rundown_shown", "ticker_shown", "lower_third_shown", "broadcast_graphic_shown"];
const OPENED_APP_EVENTS = ["first_app_open", "app_started", "user_login", "device_paired", "onboarding_started"];
const SETUP_DONE_EVENTS = ["onboarding_completed", "onboarding_skipped"];
const MAX_STUCK_LISTED = 30;

export interface FrictionPerson { id: string; name: string; email: string }
export interface FrictionProblem {
  area: string;
  areaLabel: string;
  reason: string;
  step: string;
  times: number;
  people: number;
  lastAt: string | null;
  examples: FrictionPerson[];
}
export type StuckStage = "never_opened" | "setup_unfinished" | "nothing_shown";
export interface StuckGroup { stage: StuckStage; label: string; count: number; people: Array<FrictionPerson & { signedUpAt: string }> }

/** How far someone got, or null when they are not stuck. */
export function stuckStage(events: ReadonlySet<string>, usedStudio: boolean): StuckStage | null {
  if (usedStudio || SHOWN_EVENTS.some((e) => events.has(e))) return null;
  if (SETUP_DONE_EVENTS.some((e) => events.has(e)) || events.has("obs_connected") || events.has("vmix_connected")) return "nothing_shown";
  if (OPENED_APP_EVENTS.some((e) => events.has(e))) return "setup_unfinished";
  return "never_opened";
}

const STUCK_LABELS: Record<StuckStage, string> = {
  never_opened: "Signed up but never opened the desktop app",
  setup_unfinished: "Opened the app but did not finish setup",
  nothing_shown: "Finished setup but never showed anything on screen",
};

async function loadPeople(db: Db, ids: string[]): Promise<Map<string, FrictionPerson>> {
  const objectIds = [...new Set(ids)].filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  if (!objectIds.length) return new Map();
  const users = await db.collection("users").find({ _id: { $in: objectIds } }, { projection: { name: 1, email: 1 } }).toArray();
  return new Map(users.map((u) => [u._id.toString(), { id: u._id.toString(), name: String(u.name || ""), email: String(u.email || "") }]));
}

async function loadProblems(db: Db, since: Date): Promise<FrictionProblem[]> {
  const rows = await db.collection(COLLECTIONS.ACTIVITY_EVENTS).aggregate([
    { $match: { event: { $in: [...PROBLEM_EVENTS] }, timestamp: { $gte: since } } },
    { $sort: { timestamp: -1 } },
    {
      $group: {
        _id: {
          area: { $cond: [{ $eq: ["$event", "app_problem"] }, { $ifNull: ["$properties.area", ""] }, "payment"] },
          reason: { $cond: [{ $eq: ["$event", "app_problem"] }, { $ifNull: ["$properties.reason", ""] }, "Payment did not go through"] },
        },
        step: { $first: { $ifNull: ["$properties.step", ""] } },
        times: { $sum: 1 },
        users: { $addToSet: { $toString: { $ifNull: ["$userId", ""] } } },
        lastAt: { $first: "$timestamp" },
      },
    },
  ], { allowDiskUse: true }).toArray();

  const problems = rows.map((r) => ({ row: r, users: (r.users as string[]).filter(Boolean) }));
  // Most people affected first: one person retrying ten times is less urgent than ten people once.
  problems.sort((a, b) => b.users.length - a.users.length || b.row.times - a.row.times);
  const top = problems.slice(0, 60);
  const people = await loadPeople(db, top.flatMap((p) => p.users.slice(0, 5)));
  return top.map(({ row, users }) => ({
    area: String(row._id.area),
    areaLabel: problemAreaLabel(String(row._id.area)),
    reason: String(row._id.reason) || "No reason was given",
    step: String(row.step || ""),
    times: Number(row.times),
    people: users.length,
    lastAt: row.lastAt instanceof Date ? row.lastAt.toISOString() : null,
    examples: users.slice(0, 5).map((id) => people.get(id)).filter((p): p is FrictionPerson => Boolean(p)),
  }));
}

/** User ids (as strings) seen doing something. */
async function peopleWho(db: Db, collection: string, match: Record<string, unknown>): Promise<Set<string>> {
  const rows = await db.collection(collection).aggregate([
    { $match: { ...match, userId: { $ne: null } } },
    { $group: { _id: { $toString: "$userId" } } },
  ]).toArray();
  return new Set(rows.map((r) => String(r._id)));
}

async function loadSoftware(db: Db, since: Date) {
  const events = COLLECTIONS.ACTIVITY_EVENTS;
  const usage = COLLECTIONS.USAGE_EVENTS;
  const recent = { timestamp: { $gte: since } };
  const [obs, obsDock, vmixEvents, vmixClicks, vmixChosen, studioEvents, studioViews, studioShown] = await Promise.all([
    peopleWho(db, events, { ...recent, event: { $in: ["obs_connected", "obs_setup_completed", "obs_dock_opened"] } }),
    peopleWho(db, events, { ...recent, event: "obs_dock_opened" }),
    peopleWho(db, events, { ...recent, $or: [{ event: { $in: ["vmix_connected", "vmix_setup_completed"] } }, { "properties.output": "vmix" }] }),
    peopleWho(db, usage, { ts: { $gte: since }, type: "click", surface: "dock", area: "vMix connection" }),
    peopleWho(db, events, { ...recent, $or: [{ event: "onboarding_completed", "properties.workspace": "vmix" }, { event: "vmix_dock_opened" }] }),
    peopleWho(db, events, { ...recent, event: { $in: ["studio_opened", "studio_output_opened"] } }),
    peopleWho(db, usage, { ts: { $gte: since }, type: "view", page: "/studio" }),
    peopleWho(db, events, { ...recent, "properties.source": "studio" }),
  ]);
  return {
    obs: { used: obs.size, dockOpened: obsDock.size },
    // "tried" also counts people who only chose vMix or opened its Dock.
    vmix: { used: vmixEvents.size, tried: new Set([...vmixEvents, ...vmixClicks, ...vmixChosen]).size },
    studio: { opened: new Set([...studioEvents, ...studioViews, ...studioShown]).size, shown: studioShown.size },
  };
}

async function loadStuck(db: Db, since: Date): Promise<{ signedUp: number; groups: StuckGroup[] }> {
  const users = await db.collection("users")
    .find(
      { $or: [{ createdAt: { $gte: since.toISOString() } }, { createdAt: { $gte: since } }], status: { $ne: "deleted" }, role: { $ne: "admin" } },
      { projection: { name: 1, email: 1, createdAt: 1 } },
    )
    .sort({ createdAt: -1 })
    .limit(5000)
    .toArray();
  const ids = users.map((u) => u._id.toString());
  const idVariants = [...ids, ...users.map((u) => u._id)];
  const [rows, studio, usedApp] = await Promise.all([
    ids.length
      ? db.collection(COLLECTIONS.ACTIVITY_EVENTS).aggregate([
          { $match: { userId: { $in: idVariants }, event: { $in: [...SHOWN_EVENTS, ...OPENED_APP_EVENTS, ...SETUP_DONE_EVENTS, "obs_connected", "vmix_connected"] } } },
          { $group: { _id: { $toString: "$userId" }, events: { $addToSet: "$event" } } },
        ]).toArray()
      : [],
    ids.length ? peopleWho(db, COLLECTIONS.USAGE_EVENTS, { userId: { $in: ids }, type: "view", page: "/studio" }) : new Set<string>(),
    // Page views and clicks only come from inside the app and its docks.
    ids.length ? peopleWho(db, COLLECTIONS.USAGE_EVENTS, { userId: { $in: ids } }) : new Set<string>(),
  ]);
  const byUser = new Map(rows.map((r) => [String(r._id), new Set(r.events as string[])]));
  const groups = (Object.keys(STUCK_LABELS) as StuckStage[]).map((stage): StuckGroup => ({ stage, label: STUCK_LABELS[stage], count: 0, people: [] }));
  for (const user of users) {
    const id = user._id.toString();
    const events = byUser.get(id) ?? new Set<string>();
    if (usedApp.has(id)) events.add("app_started");
    const stage = stuckStage(events, studio.has(id));
    const group = groups.find((g) => g.stage === stage);
    if (!group) continue;
    group.count += 1;
    if (group.people.length < MAX_STUCK_LISTED) {
      group.people.push({ id, name: String(user.name || ""), email: String(user.email || ""), signedUpAt: new Date(user.createdAt).toISOString() });
    }
  }
  return { signedUp: users.length, groups };
}

export async function getUserFriction(db: Db, days: number) {
  const period = [1, 7, 30, 90].includes(days) ? days : 30;
  const since = new Date(Date.now() - period * 24 * 60 * 60 * 1000);
  const [problems, software, stuck] = await Promise.all([loadProblems(db, since), loadSoftware(db, since), loadStuck(db, since)]);
  return { days: period, problems, software, stuck };
}
