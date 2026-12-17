/**
 * /api/admin/live-sessions: the Google Meet link for each weekly live help session.
 *   GET  → { slots: [{ id, label, link }], upcomingBookings }
 *   PUT  { links: { "fri-1800": "https://meet.google.com/..." } }
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import clientPromise from "@/lib/mongodb";
import { LIVE_SLOTS, SESSION_DURATION_MIN, getLinks, saveLinks, slotDayName, watLabel } from "@/lib/liveSessions";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const links = await getLinks();
  const client = await clientPromise;
  const upcoming = await client
    .db()
    .collection("live_session_registrations")
    .aggregate([
      { $match: { occurrenceAt: { $gt: new Date(Date.now() - SESSION_DURATION_MIN * 60_000) } } },
      { $group: { _id: { slotId: "$slotId", topic: "$topic" }, count: { $sum: 1 } } },
    ])
    .toArray();
  return NextResponse.json({
    slots: LIVE_SLOTS.map((s) => ({
      id: s.id,
      label: `${slotDayName(s)} ${watLabel(s)} (Nigerian time)`,
      link: links[s.id] || "",
    })),
    bookings: upcoming.map((u) => ({ slotId: u._id.slotId, topic: u._id.topic, count: u.count })),
  });
}

export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const body = (await req.json().catch(() => ({}))) as { links?: Record<string, unknown> };
  try {
    const links = await saveLinks(body.links || {});
    return NextResponse.json({ links });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not save" }, { status: 400 });
  }
}
