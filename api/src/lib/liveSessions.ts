/**
 * Live help sessions: the weekly Google Meet calls where people get help in person.
 *
 * Sessions repeat every week at fixed Nigerian times (WAT, UTC+1, no daylight saving).
 * A person books one session; we email the Meet link, remind them an hour before, and
 * optionally repeat the booking every week. The five Meet links are set by an admin.
 */

import type { ObjectId } from "mongodb";
import clientPromise from "@/lib/mongodb";
import { sendEmail, liveHelpConfirmationEmail, liveHelpReminderEmail } from "@/lib/emailTemplates";

export const WAT_OFFSET_HOURS = 1;
export const SESSION_DURATION_MIN = 60;
const REMINDER_LEAD_MS = 60 * 60 * 1000;

export type LiveHelpTopic = "setup" | "problem" | "question" | "other";
export const LIVE_HELP_TOPICS: LiveHelpTopic[] = ["setup", "problem", "question", "other"];

export const LIVE_HELP_NOTE_MAX = 500;

/** The person's own words for an "Other" request: plain text only, trimmed and capped. */
export function cleanLiveHelpNote(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, LIVE_HELP_NOTE_MAX);
}

export interface LiveSlot {
  id: string;
  /** 0 = Sunday … 6 = Saturday, in Nigerian time. */
  day: number;
  hour: number;
  minute: number;
}

export const LIVE_SLOTS: LiveSlot[] = [
  { id: "fri-1800", day: 5, hour: 18, minute: 0 },
  { id: "fri-2000", day: 5, hour: 20, minute: 0 },
  { id: "sat-1800", day: 6, hour: 18, minute: 0 },
  { id: "sat-2000", day: 6, hour: 20, minute: 0 },
  { id: "sun-2030", day: 0, hour: 20, minute: 30 },
];

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function getSlot(id: unknown): LiveSlot | null {
  return LIVE_SLOTS.find((s) => s.id === id) || null;
}

/** "6:00 PM" for a slot's Nigerian time. */
export function watLabel(slot: LiveSlot): string {
  const h12 = slot.hour % 12 === 0 ? 12 : slot.hour % 12;
  return `${h12}:${String(slot.minute).padStart(2, "0")} ${slot.hour >= 12 ? "PM" : "AM"}`;
}

export function slotDayName(slot: LiveSlot): string {
  return DAY_NAMES[slot.day];
}

/** The next start of a slot that has not finished yet (a session in progress still counts). */
export function nextOccurrence(slot: LiveSlot, fromMs: number = Date.now()): Date {
  const from = new Date(fromMs);
  for (let add = -1; add <= 8; add++) {
    const start = Date.UTC(
      from.getUTCFullYear(),
      from.getUTCMonth(),
      from.getUTCDate() + add,
      slot.hour - WAT_OFFSET_HOURS,
      slot.minute,
    );
    const watWeekday = new Date(start + WAT_OFFSET_HOURS * 3_600_000).getUTCDay();
    if (watWeekday === slot.day && start + SESSION_DURATION_MIN * 60_000 > fromMs) {
      return new Date(start);
    }
  }
  // Unreachable: every weekday occurs within 8 days.
  return new Date(fromMs);
}

function zoneTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(date);
}

/** The same moment in the countries most of our churches are in. */
export function zoneTimes(date: Date): { label: string; time: string }[] {
  return [
    { label: "Nigeria", time: zoneTime(date, "Africa/Lagos") },
    { label: "UK & Ghana", time: zoneTime(date, "Europe/London") },
    { label: "South Africa", time: zoneTime(date, "Africa/Johannesburg") },
    { label: "Kenya & Uganda", time: zoneTime(date, "Africa/Nairobi") },
    { label: "US & Canada (Eastern)", time: zoneTime(date, "America/New_York") },
  ];
}

export function googleCalendarUrl(startsAt: Date, meetUrl: string | null): string {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(startsAt.getTime() + SESSION_DURATION_MIN * 60_000);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: "Make Church Eazy live help",
    dates: `${fmt(startsAt)}/${fmt(end)}`,
    details: "Live help session with the Make Church Eazy team. Have your question or problem ready on screen.",
    ...(meetUrl ? { location: meetUrl } : {}),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

// ── Settings (Meet links) ────────────────────────────────────────────────────

interface Settings {
  links: Record<string, string>;
}

async function db() {
  const client = await clientPromise;
  return client.db();
}

export async function getLinks(): Promise<Record<string, string>> {
  const d = await db();
  const doc = await d.collection<{ _id: string } & Settings>("live_session_settings").findOne({ _id: "default" });
  return doc?.links || {};
}

export function isValidMeetUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname === "meet.google.com" && u.pathname.length > 1;
  } catch {
    return false;
  }
}

export async function saveLinks(input: Record<string, unknown>): Promise<Record<string, string>> {
  const links: Record<string, string> = {};
  for (const slot of LIVE_SLOTS) {
    const raw = typeof input[slot.id] === "string" ? (input[slot.id] as string).trim() : "";
    if (!raw) continue;
    if (!isValidMeetUrl(raw)) throw new Error(`The link for ${slotDayName(slot)} ${watLabel(slot)} must be a https://meet.google.com/... address.`);
    links[slot.id] = raw;
  }
  const d = await db();
  await d.collection("live_session_settings").updateOne(
    { _id: "default" } as any,
    { $set: { links, updatedAt: new Date() } },
    { upsert: true },
  );
  return links;
}

// ── Bookings ─────────────────────────────────────────────────────────────────

export interface LiveRegistration {
  _id?: ObjectId;
  userId: string;
  email: string;
  name: string;
  slotId: string;
  occurrenceAt: Date;
  topic: LiveHelpTopic;
  /** What the person wrote when they chose "Other". */
  note?: string;
  weekly: boolean;
  confirmationSent: boolean;
  reminderSent: boolean;
  createdAt: Date;
}

let indexReady = false;
async function registrations() {
  const d = await db();
  const col = d.collection<LiveRegistration>("live_session_registrations");
  if (!indexReady) {
    indexReady = true;
    await col.createIndex({ userId: 1, occurrenceAt: -1 }).catch(() => {});
    await col.createIndex({ occurrenceAt: 1, reminderSent: 1 }).catch(() => {});
  }
  return col;
}

export interface PublicSession {
  slotId: string;
  day: string;
  watTime: string;
  startsAt: string;
  durationMin: number;
}

export function listUpcomingSessions(fromMs: number = Date.now()): PublicSession[] {
  return LIVE_SLOTS.map((slot) => ({ slot, startsAt: nextOccurrence(slot, fromMs) }))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map(({ slot, startsAt }) => ({
      slotId: slot.id,
      day: slotDayName(slot),
      watTime: watLabel(slot),
      startsAt: startsAt.toISOString(),
      durationMin: SESSION_DURATION_MIN,
    }));
}

function stillRelevant(): Date {
  return new Date(Date.now() - SESSION_DURATION_MIN * 60_000);
}

export async function getUserRegistration(userId: string) {
  const col = await registrations();
  const reg = await col.find({ userId, occurrenceAt: { $gt: stillRelevant() } }).sort({ occurrenceAt: 1 }).limit(1).next();
  if (!reg) return null;
  const links = await getLinks();
  return {
    slotId: reg.slotId,
    startsAt: reg.occurrenceAt.toISOString(),
    topic: reg.topic,
    note: reg.note || "",
    weekly: reg.weekly,
    meetUrl: links[reg.slotId] || null,
    calendarUrl: googleCalendarUrl(reg.occurrenceAt, links[reg.slotId] || null),
  };
}

/** Every booking a person has made, newest session first, for the admin user page. */
export async function listUserRegistrations(userId: string, limit = 50) {
  const col = await registrations();
  const now = Date.now();
  const rows = await col.find({ userId }).sort({ occurrenceAt: -1 }).limit(limit).toArray();
  return rows.map((reg) => {
    const slot = getSlot(reg.slotId);
    return {
      id: reg._id ? String(reg._id) : `${reg.slotId}-${reg.occurrenceAt.getTime()}`,
      slotId: reg.slotId,
      slotLabel: slot ? `${slotDayName(slot)} ${watLabel(slot)} (Nigerian time)` : reg.slotId,
      startsAt: reg.occurrenceAt.toISOString(),
      topic: reg.topic,
      note: reg.note || "",
      weekly: reg.weekly,
      createdAt: reg.createdAt.toISOString(),
      upcoming: reg.occurrenceAt.getTime() + SESSION_DURATION_MIN * 60_000 > now,
    };
  });
}

export async function bookSession(params: {
  userId: string;
  email: string;
  name: string;
  slotId: string;
  topic: LiveHelpTopic;
  note?: string;
  weekly: boolean;
}) {
  const slot = getSlot(params.slotId);
  if (!slot) throw new Error("Unknown session");
  const col = await registrations();
  const startsAt = nextOccurrence(slot);

  // One booking per person: a new choice replaces the old one.
  await col.deleteMany({ userId: params.userId, occurrenceAt: { $gt: stillRelevant() } });
  const reg: LiveRegistration = {
    userId: params.userId,
    email: params.email,
    name: params.name,
    slotId: slot.id,
    occurrenceAt: startsAt,
    topic: params.topic,
    ...(params.topic === "other" && params.note ? { note: params.note } : {}),
    weekly: params.weekly,
    confirmationSent: false,
    reminderSent: false,
    createdAt: new Date(),
  };
  const inserted = await col.insertOne(reg);

  const links = await getLinks();
  const meetUrl = links[slot.id] || null;
  const sent = await sendEmail(
    liveHelpConfirmationEmail({
      userName: params.name,
      userEmail: params.email,
      day: slotDayName(slot),
      startsAt,
      zones: zoneTimes(startsAt),
      meetUrl,
      calendarUrl: googleCalendarUrl(startsAt, meetUrl),
      topic: params.topic,
      weekly: params.weekly,
    }),
  ).catch(() => false);
  if (sent) await col.updateOne({ _id: inserted.insertedId }, { $set: { confirmationSent: true } });

  return {
    slotId: slot.id,
    startsAt: startsAt.toISOString(),
    topic: params.topic,
    note: reg.note || "",
    weekly: params.weekly,
    meetUrl,
    calendarUrl: googleCalendarUrl(startsAt, meetUrl),
    emailSent: sent,
  };
}

export async function cancelBooking(userId: string): Promise<number> {
  const col = await registrations();
  const r = await col.deleteMany({ userId, occurrenceAt: { $gt: stillRelevant() } });
  return r.deletedCount || 0;
}

/**
 * Runs every 15 minutes: repeats weekly bookings for next week, then emails a reminder to everyone
 * whose session starts within the hour. Returns counts; an error when a link is missing, so the
 * cron monitor alerts you.
 */
export async function runLiveSessionReminders(now: number = Date.now()) {
  const col = await registrations();
  const links = await getLinks();

  // Weekly repeat: once a session is over, book the same slot for next week.
  let rolled = 0;
  const finished = await col.find({ weekly: true, occurrenceAt: { $lte: new Date(now - SESSION_DURATION_MIN * 60_000) } }).toArray();
  for (const reg of finished) {
    const slot = getSlot(reg.slotId);
    const next = slot ? nextOccurrence(slot, now) : null;
    if (!slot || !next) continue;
    const exists = await col.findOne({ userId: reg.userId, occurrenceAt: next });
    await col.updateOne({ _id: reg._id }, { $set: { weekly: false } });
    if (!exists) {
      await col.insertOne({
        userId: reg.userId,
        email: reg.email,
        name: reg.name,
        slotId: reg.slotId,
        occurrenceAt: next,
        topic: reg.topic,
        ...(reg.note ? { note: reg.note } : {}),
        weekly: true,
        confirmationSent: true,
        reminderSent: false,
        createdAt: new Date(),
      });
      rolled++;
    }
  }

  // Reminders: starts within the next hour and has not started yet.
  const due = await col
    .find({ reminderSent: false, occurrenceAt: { $gt: new Date(now), $lte: new Date(now + REMINDER_LEAD_MS) } })
    .toArray();
  let reminded = 0;
  let skippedNoLink = 0;
  const missing = new Set<string>();
  for (const reg of due) {
    const meetUrl = links[reg.slotId];
    if (!meetUrl) {
      skippedNoLink++;
      missing.add(reg.slotId);
      continue;
    }
    // Booked less than 45 minutes before the start: the confirmation was the reminder.
    if (reg.createdAt.getTime() > reg.occurrenceAt.getTime() - 45 * 60_000) {
      await col.updateOne({ _id: reg._id }, { $set: { reminderSent: true } });
      continue;
    }
    const slot = getSlot(reg.slotId)!;
    const ok = await sendEmail(
      liveHelpReminderEmail({
        userName: reg.name,
        userEmail: reg.email,
        day: slotDayName(slot),
        startsAt: reg.occurrenceAt,
        zones: zoneTimes(reg.occurrenceAt),
        meetUrl,
        topic: reg.topic,
      }),
    ).catch(() => false);
    if (ok) {
      await col.updateOne({ _id: reg._id }, { $set: { reminderSent: true } });
      reminded++;
    }
  }

  const result: Record<string, unknown> = { reminded, rolledToNextWeek: rolled, waitingForReminder: due.length - reminded };
  if (skippedNoLink > 0) {
    const names = [...missing].map((id) => {
      const s = getSlot(id);
      return s ? `${slotDayName(s)} ${watLabel(s)}` : id;
    });
    result.error = `${skippedNoLink} reminder(s) not sent: no Google Meet link set for ${names.join(", ")}. Add it in Admin > Live help.`;
  }
  return result;
}
