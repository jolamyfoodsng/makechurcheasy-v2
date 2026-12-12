import { NextRequest, NextResponse } from "next/server";
import { getChurchProfile, upsertChurchProfile } from "@/lib/db";
import clientPromise from "@/lib/mongodb";
import { ObjectId } from "mongodb";

/**
 * Device-authenticated church profile endpoint.
 *
 * The desktop app doesn't have Firebase session cookies, so it authenticates
 * via userId + deviceId (both obtained during the pairing flow and stored
 * securely in the Tauri store).
 *
 * The OBS dock only has deviceId (from the URL), so we also support
 * deviceId-only access — the device record contains the userId.
 *
 * GET /api/device/church-profile
 * PUT /api/device/church-profile  (the desktop app saves edits to the church name, speakers and brand colours)
 * Headers: X-Device-Id (required), X-User-Id (optional if deviceId provided)
 */

export async function GET(req: NextRequest) {
  try {
    const deviceId = req.headers.get("x-device-id");
    const userId = req.headers.get("x-user-id");

    if (!deviceId) {
      return NextResponse.json({ error: "Missing device credentials" }, { status: 401 });
    }

    const client = await clientPromise;
    const db = client.db();

    // Look up the device record — it always contains userId
    const device = await db.collection("devices").findOne(
      userId ? { userId, deviceId } : { deviceId }
    );

    if (!device) {
      return NextResponse.json({ error: "Invalid device" }, { status: 403 });
    }

    // Update lastSeen
    await db.collection("devices").updateOne(
      { _id: device._id },
      { $set: { lastSeen: new Date() } }
    );

    // Use userId from device record if not provided in headers
    const resolvedUserId = userId || device.userId;
    const profile = await getChurchProfile(resolvedUserId);
    return NextResponse.json(profile || null);
  } catch (error) {
    console.error("Device church profile error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** Fields the desktop app may save. The website's own PUT allows more; the app only edits these. */
const DEVICE_EDITABLE_FIELDS = ["churchName", "speakers", "branding"] as const;

export async function PUT(req: NextRequest) {
  try {
    const deviceId = req.headers.get("x-device-id");
    const userId = req.headers.get("x-user-id");

    if (!deviceId) {
      return NextResponse.json({ error: "Missing device credentials" }, { status: 401 });
    }

    const client = await clientPromise;
    const db = client.db();
    const device = await db.collection("devices").findOne(
      userId ? { userId, deviceId } : { deviceId }
    );
    if (!device) {
      return NextResponse.json({ error: "Invalid device" }, { status: 403 });
    }

    const body = (await req.json()) as Record<string, unknown>;
    const sanitized: Record<string, unknown> = {};
    for (const key of DEVICE_EDITABLE_FIELDS) {
      if (body[key] !== undefined) sanitized[key] = body[key];
    }

    if (sanitized.churchName !== undefined) {
      sanitized.churchName = String(sanitized.churchName ?? "").trim().slice(0, 200);
    }
    if (sanitized.speakers !== undefined) {
      if (!Array.isArray(sanitized.speakers)) {
        return NextResponse.json({ error: "speakers must be a list" }, { status: 400 });
      }
      sanitized.speakers = (sanitized.speakers as Array<Record<string, unknown>>)
        .slice(0, 50)
        .map((speaker) => ({
          name: String(speaker?.name ?? "").trim().slice(0, 120),
          role: String(speaker?.role ?? "").trim().slice(0, 120),
          imageUrl: String(speaker?.imageUrl ?? "").trim().slice(0, 1000),
          isMain: Boolean(speaker?.isMain),
        }))
        .filter((speaker) => speaker.name.length > 0);
    }
    if (sanitized.branding !== undefined) {
      if (typeof sanitized.branding !== "object" || sanitized.branding === null || Array.isArray(sanitized.branding)) {
        return NextResponse.json({ error: "branding must be an object" }, { status: 400 });
      }
      const branding = sanitized.branding as Record<string, unknown>;
      const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
      sanitized.branding = {
        logoUrl: text(branding.logoUrl, 1000),
        primaryColor: text(branding.primaryColor, 20),
        secondaryColor: text(branding.secondaryColor, 20),
        accentColor: text(branding.accentColor, 20),
        fontFamily: text(branding.fontFamily, 120),
        faviconUrl: text(branding.faviconUrl, 1000),
      };
    }

    if (Object.keys(sanitized).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const resolvedUserId = userId || device.userId;
    const profile = await upsertChurchProfile(resolvedUserId, sanitized);
    return NextResponse.json(profile);
  } catch (error) {
    console.error("Device church profile update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
