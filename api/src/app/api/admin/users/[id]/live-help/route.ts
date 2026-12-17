/**
 * GET /api/admin/users/[id]/live-help
 * Every live help session this person has booked (newest first), including the note they wrote
 * when they chose "Other", for the Live help tab on the admin user page.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { listUserRegistrations } from "@/lib/liveSessions";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(req);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const registrations = await listUserRegistrations(id, 50);
    return NextResponse.json({ registrations, total: registrations.length });
  } catch (error) {
    console.error("[admin/users/live-help] GET error:", error);
    return NextResponse.json({ error: "Could not load live help bookings" }, { status: 500 });
  }
}
