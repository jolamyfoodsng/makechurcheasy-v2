/**
 * GET /api/admin/friction?period=1|7|30|90 — problems people hit, the software they use, and who got
 * stuck before showing anything. See lib/userFriction.ts.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import clientPromise from "@/lib/mongodb";
import { getUserFriction } from "@/lib/userFriction";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (!auth.ok) return auth.response;
    const days = Number.parseInt(req.nextUrl.searchParams.get("period") || "30", 10) || 30;
    const db = (await clientPromise).db();
    return NextResponse.json(await getUserFriction(db, days), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[admin/friction] error:", error);
    return NextResponse.json({ error: "Could not load problems" }, { status: 500 });
  }
}
