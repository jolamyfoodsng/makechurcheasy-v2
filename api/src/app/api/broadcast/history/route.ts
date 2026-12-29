import { NextRequest, NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { getAuthUserFromRequest } from "@/lib/auth";
import { buildStreamHistory, type StreamRecord } from "@/lib/multistreamHistory";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** GET ?month=2026-12 — this church's multi-streams that month (same UTC month as the hours). */
export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthUserFromRequest(req);
    const user = auth?.mongoUser;
    if (!user?._id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const month = req.nextUrl.searchParams.get("month") || new Date().toISOString().slice(0, 7);
    if (!MONTH.test(month)) return NextResponse.json({ error: "Choose a valid month" }, { status: 400 });
    const [year, number] = month.split("-").map(Number);
    const start = new Date(Date.UTC(year, number - 1, 1));
    const end = new Date(Date.UTC(year, number, 1));

    const client = await clientPromise;
    const records = await client.db().collection("multistream_sessions")
      .find({ userId: String(user._id), startedAt: { $gte: start, $lt: end } })
      .project({ deviceId: 1, startedAt: 1, endedAt: 1, lastHeartbeat: 1, usedSeconds: 1, status: 1, channels: 1 })
      .sort({ startedAt: -1 })
      .limit(1000)
      .toArray();
    return NextResponse.json({ month, streams: buildStreamHistory(records as unknown as StreamRecord[]) });
  } catch (error) {
    console.error("[broadcast/history] Failed to read stream history:", error);
    return NextResponse.json({ error: "Could not read stream history" }, { status: 500 });
  }
}
