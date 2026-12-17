/**
 * Admin-only endpoints for one of a user's devices.
 *
 * PATCH  { action: "rename", deviceName }   renames the device
 * PATCH  { action: "force_disconnect" }     asks the device to sign out the next time it checks in
 * DELETE                                    soft-deletes the record and removes it from the user's devices array
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import clientPromise from "@/lib/mongodb";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; deviceId: string }> }
) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;

  const { id: userId, deviceId } = await params;
  if (!userId || !deviceId) {
    return NextResponse.json({ error: "userId and deviceId are required" }, { status: 400 });
  }

  let body: { action?: string; deviceName?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    const client = await clientPromise;
    const devices = client.db().collection("devices");
    const device = await devices.findOne({ deviceId, userId, status: { $ne: "deleted" } });
    if (!device) {
      return NextResponse.json({ error: "Device not found for this user" }, { status: 404 });
    }

    const now = new Date();
    if (body.action === "rename") {
      const deviceName = typeof body.deviceName === "string" ? body.deviceName.trim().slice(0, 80) : "";
      if (!deviceName) return NextResponse.json({ error: "A device name is required" }, { status: 400 });
      await devices.updateOne({ _id: device._id }, { $set: { deviceName, updatedAt: now } });
      return NextResponse.json({ success: true, deviceName });
    }

    if (body.action === "force_disconnect") {
      await devices.updateOne(
        { _id: device._id },
        { $set: { forceDisconnectAt: now, forceDisconnectBy: admin.adminUserId, updatedAt: now } },
      );
      return NextResponse.json({ success: true, forceDisconnectAt: now.toISOString() });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("[admin/device-update] Error:", err);
    return NextResponse.json({ error: "Failed to update device" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; deviceId: string }> }
) {
  const admin = await requireAdmin(req);
  if (!admin.ok) {
    return admin.response;
  }

  const { id: userId, deviceId } = await params;

  if (!userId || !deviceId) {
    return NextResponse.json(
      { error: "userId and deviceId are required" },
      { status: 400 }
    );
  }

  try {
    const client = await clientPromise;
    const db = client.db();
    const { ObjectId } = await import("mongodb");

    // Find the device to verify it belongs to the user
    const device = await db.collection("devices").findOne({
      deviceId,
      userId,
    });

    if (!device) {
      return NextResponse.json(
        { error: "Device not found for this user" },
        { status: 404 }
      );
    }

    // Soft-delete the device
    await db.collection("devices").updateOne(
      { _id: device._id },
      {
        $set: {
          status: "deleted",
          deletedAt: new Date(),
          deletedBy: "admin",
        },
      }
    );

    // Remove from user's active devices array
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $pull: { devices: device._id.toString() } as any }
    );

    return NextResponse.json({
      success: true,
      message: "Device revoked successfully",
      deviceId,
    });
  } catch (err) {
    console.error("[admin/device-revoke] Error:", err);
    return NextResponse.json(
      { error: "Failed to revoke device" },
      { status: 500 }
    );
  }
}
