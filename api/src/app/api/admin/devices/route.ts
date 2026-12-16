/**
 * GET /api/admin/devices — every registered device with its owner.
 *
 * Deleted devices and devices of deleted users are left out. Newest activity first.
 */

import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { requireAdmin } from "@/lib/adminAuth";
import clientPromise from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const MAX_DEVICES = 1000;

const toIso = (value: unknown): string | null => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAdmin(req);
    if (!authResult.ok) return authResult.response;

    const client = await clientPromise;
    const db = client.db();

    const devices = await db
      .collection("devices")
      .find({ status: { $ne: "deleted" } })
      .sort({ lastSeen: -1, createdAt: -1 })
      .limit(MAX_DEVICES)
      .toArray();

    const userIds = [...new Set(devices.map((d) => String(d.userId || "")).filter((id) => ObjectId.isValid(id)))];
    const users = userIds.length
      ? await db
          .collection("users")
          .find(
            { _id: { $in: userIds.map((id) => new ObjectId(id)) }, status: { $ne: "deleted" } },
            { projection: { name: 1, email: 1, churchName: 1, country: 1, plan: 1 } },
          )
          .toArray()
      : [];
    const userById = new Map(users.map((u) => [String(u._id), u]));

    // A trial is per person, so "trial used" is shown for the device's owner.
    const trials = userIds.length
      ? await db
          .collection("trials")
          .find({ userId: { $in: userIds } }, { projection: { userId: 1, startedAt: 1 } })
          .sort({ startedAt: 1 })
          .toArray()
      : [];
    const trialStartByUser = new Map<string, string>();
    for (const trial of trials) {
      const key = String(trial.userId);
      if (!trialStartByUser.has(key)) trialStartByUser.set(key, toIso(trial.startedAt) || "");
    }

    const rows = devices
      .map((device) => {
        const userId = String(device.userId || "");
        const user = userById.get(userId);
        if (!user) return null; // owner deleted or missing
        return {
          id: String(device._id),
          deviceId: String(device.deviceId || ""),
          deviceName: String(device.deviceName || ""),
          appVersion: String(device.appVersion || ""),
          appPlatform: String(device.appPlatform || ""),
          status: String(device.status || "active"),
          lastSeen: toIso(device.lastSeen),
          createdAt: toIso(device.createdAt),
          forceDisconnectAt: toIso(device.forceDisconnectAt),
          trialUsed: trialStartByUser.has(userId),
          trialUsedAt: trialStartByUser.get(userId) || null,
          userId,
          userName: String(user.name || ""),
          email: String(user.email || ""),
          churchName: String(user.churchName || ""),
          country: String(user.country || ""),
          plan: String(user.plan || "free"),
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    return NextResponse.json(
      { devices: rows, capped: devices.length >= MAX_DEVICES },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("[admin/devices] Error:", error);
    return NextResponse.json({ error: "Failed to load devices" }, { status: 500 });
  }
}
