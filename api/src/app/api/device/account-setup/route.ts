import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import clientPromise from "@/lib/mongodb";
import { verifyDeviceSecret } from "@/lib/deviceAuth";
import { upsertChurchProfile } from "@/lib/db";
import { getTrialForUser } from "@/lib/trialRecords";
import { sendWelcomeEmailOnce } from "@/lib/lifecycleWelcome";

/**
 * POST /api/device/account-setup — the name and church a new person fills in after signing in
 * with an email code. Body: { name, churchName?, city? }. Church details are optional (Skip).
 */
const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-App-Version, X-Device-Id, X-Device-Secret",
};

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const deviceId = req.headers.get("x-device-id");
    // verifyDeviceSecret lets old installs through without a secret; changing a name needs it.
    if (!deviceId || !req.headers.get("x-device-secret")) {
      return reply({ error: "unauthorized", message: "Please sign in again." }, 401);
    }
    const auth = await verifyDeviceSecret(req, deviceId);
    if ("error" in auth) return auth.error;

    const body = ((await req.json().catch(() => null)) || {}) as Record<string, unknown>;
    const name = text(body.name, 120);
    const churchName = text(body.churchName, 200);
    const city = text(body.city, 120);
    if (!name) return reply({ error: "name_required", message: "Enter your name." }, 400);

    const db = (await clientPromise).db();
    const userId = String(auth.device.userId || "");
    const user = await db.collection("users").findOneAndUpdate(
      { _id: new ObjectId(userId) },
      { $set: { name, ...(churchName ? { churchName } : {}) }, $unset: { profileSetupPending: "" } },
      { returnDocument: "after" },
    );
    if (!user) return reply({ error: "not_found", message: "Account not found." }, 404);

    if (churchName || city) {
      await upsertChurchProfile(userId, {
        ...(churchName ? { churchName } : {}),
        ...(city ? { city } : {}),
      });
    }

    // Sent now, not at sign-in, so it can greet them by name. The lifecycle cron covers a failure.
    try {
      const trial = await getTrialForUser(userId);
      await sendWelcomeEmailOnce(
        db,
        { _id: user._id, email: user.email, name },
        trial ? { trialDays: trial.durationDays, trialEndsAt: trial.endsAt } : {},
      );
    } catch (err) {
      console.error("[device/account-setup] Welcome email failed:", err);
    }

    return reply({ success: true, name, churchName: user.churchName || "" });
  } catch (err) {
    console.error("[device/account-setup] Error:", err);
    return reply({ error: "server_error", message: "We couldn't save that. Please try again." }, 500);
  }
}
