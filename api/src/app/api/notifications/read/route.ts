/**
 * POST /api/notifications/read — Mark notifications as read
 *
 * Body: { notificationIds?: string[] } — mark specific ones as read
 *        or omit to mark ALL as read
 */

import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import { ObjectId } from "mongodb";

export async function POST(req: NextRequest) {
  try {
    const authUser = await getAuthUser();
    if (!authUser?.mongoUser?._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = authUser.mongoUser._id.toString();
    const body = await req.json().catch(() => ({}));
    const { notificationIds } = body;

    const client = await clientPromise;
    const db = client.db();

    const query: Record<string, unknown> = { userId, read: false };
    if (Array.isArray(notificationIds) && notificationIds.length) {
      // Only real ids count. A bad one must never turn this into "mark everything read" or fail the call.
      const ids = notificationIds
        .filter((id: unknown): id is string => typeof id === "string" && ObjectId.isValid(id))
        .map((id) => new ObjectId(id));
      if (ids.length === 0) return NextResponse.json({ success: true, markedRead: 0 });
      query._id = { $in: ids };
    }

    const result = await db
      .collection("notifications")
      .updateMany(query, { $set: { read: true } });

    return NextResponse.json({
      success: true,
      markedRead: result.modifiedCount,
    });
  } catch (error) {
    console.error("[Notifications] Read error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
