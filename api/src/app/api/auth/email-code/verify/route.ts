import { NextRequest, NextResponse } from "next/server";
import type { Db } from "mongodb";
import { nanoid } from "nanoid";
import clientPromise from "@/lib/mongodb";
import { rateLimit } from "@/lib/rateLimit";
import { checkVersionGate } from "@/lib/versionGate";
import { checkDeviceLimit, evictOtherActiveDevices } from "@/lib/deviceLimits";
import { isInTrialRaw, resolveEffectivePlan } from "@/lib/trial";
import { getTrialForUser } from "@/lib/trialRecords";
import { extractDeviceInfo } from "@/lib/deviceInfo";
import { checkAndExpireAdminTemporaryPlan } from "@/lib/adminTemporaryPlan";
import { claimTrialForUserIfEligible, getClientTrialEligibility } from "@/lib/trialAbuse";
import { findMatchingDesktopDevice, registerDesktopDeviceForPairing } from "@/lib/desktopDeviceRegistration";
import { buildLoginLocationUpdates, extractRequestLocation } from "@/lib/userLocation";
import { checkSignupAbuse } from "@/lib/adminControls";
import { getPlatformSettings } from "@/lib/platformSettings";
import { COLLECTIONS, getPlanConfig } from "@/lib/db";
import { resolveSignupLanguage } from "@/lib/signupDefaults";
import { classifySignupSource } from "@/lib/signupSource";
import { recordActivationEvent } from "@/lib/activation";
import { notifyTelegramNewSignup } from "@/lib/telegramNotifications";
import { checkSignInCode, consumeSignInCode, normalizeSignInEmail } from "@/lib/emailSignInCode";
import { verifyTwoFactorCode } from "@/lib/twoFactorCheck";

/**
 * POST /api/auth/email-code/verify — turn an emailed code into a desktop session.
 * Body: { email, requestId, code, twoFactorCode?, deviceName?, installationId?, fingerprintHash? }
 *
 * A new address gets an account here: entering the code proves the address is theirs.
 * `needsProfile: true` tells the app to ask for a name and church (see /api/device/account-setup).
 */
const limiter = rateLimit({ windowMs: 60_000, max: 15 });

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-App-Version, X-Device-Id",
};

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function findUserByEmail(db: Db, email: string) {
  return db.collection("users").findOne({ email }, { collation: { locale: "en", strength: 2 } });
}

/** Create the account for a new address, or say why it can't be created. */
async function createAccount(db: Db, req: NextRequest, email: string, installationId: string) {
  const settings = await getPlatformSettings();
  if (!settings.system.allowRegistrations) {
    return { error: reply({ error: "registrations_disabled", message: "New accounts are paused right now. Please try again later." }, 403) };
  }
  if (await db.collection(COLLECTIONS.RESERVED_EMAILS).findOne({ email })) {
    return { error: reply({ error: "email_unavailable", message: "This email address can't be used. Try another one." }, 409) };
  }
  const location = await extractRequestLocation(req.headers);
  const abuse = await checkSignupAbuse(db, { email, ip: location.ip, deviceId: installationId });
  if (!abuse.ok) return { error: reply({ error: abuse.code, message: abuse.error }, 403) };

  const now = new Date().toISOString();
  const planConfig = await getPlanConfig();
  const account: Record<string, any> = {
    // Replaced when they fill in their name in the app.
    name: email.split("@")[0],
    email,
    avatar: "",
    provider: "email",
    emailVerified: true,
    emailVerifiedAt: now,
    appId: `VC-${nanoid(6).toUpperCase()}`,
    churchName: "",
    country: location.country,
    city: location.city,
    timezone: location.timezone,
    signupCountry: location.country,
    signupCity: location.city,
    signupIp: location.ip,
    ...(installationId ? { signupDeviceId: installationId } : {}),
    locationHistory: [],
    language: resolveSignupLanguage(req.headers, location.country || "US"),
    phone: "",
    role: "user",
    tokenVersion: 0,
    credits: planConfig.plans.free.credits,
    plan: "free",
    trialId: null,
    trial: null,
    onboardingCompleted: true,
    profileSetupPending: true,
    lifecycleEmails: {},
    signupSource: classifySignupSource(null, { signupClient: "desktop" }),
    createdAt: now,
    lastLogin: now,
  };
  const result = await db.collection("users").insertOne(account);
  await recordActivationEvent(result.insertedId.toString(), "user_signup", { via: "desktop_app", method: "email_code" })
    .catch((err) => console.warn("[email-code/verify] Sign-up activity not recorded:", err));
  await notifyTelegramNewSignup({
    name: account.name,
    country: location.country,
    createdAt: now,
    source: "Desktop app signup (email code)",
  }).catch((err) => console.warn("[email-code/verify] Signup notice failed:", err));
  return { user: { ...account, _id: result.insertedId } as Record<string, any> };
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  const blocked = await checkVersionGate(req);
  if (blocked) {
    for (const [k, v] of Object.entries(CORS_HEADERS)) blocked.headers.set(k, v);
    return blocked;
  }
  if (!limiter.check(req).ok) {
    return reply({ error: "too_many_requests", message: "Too many tries. Wait a minute, then try again." }, 429);
  }

  try {
    const body = ((await req.json().catch(() => null)) || {}) as Record<string, unknown>;
    const email = normalizeSignInEmail(body.email);
    const requestId = text(body.requestId, 100);
    const code = text(body.code, 20).replace(/\D/g, "");
    if (!email || !requestId || code.length !== 6) {
      return reply({ error: "invalid_request", message: "Enter the 6-digit code from the email." }, 400);
    }
    const twoFactorCode = text(body.twoFactorCode, 40);
    const installationId = text(body.installationId, 200);
    const fingerprintHash = text(body.fingerprintHash, 200);
    const deviceName = text(body.deviceName, 120) || "MakeChurchEazy";

    const db = (await clientPromise).db();
    const check = await checkSignInCode(db, { requestId, email, code });
    if (check === "wrong") {
      return reply({ error: "wrong_code", message: "That code isn't right. Check the newest email and try again." }, 401);
    }
    if (check === "expired") {
      return reply({ error: "code_expired", message: "That code no longer works. Send a new one." }, 410);
    }

    let user: Record<string, any> | null = await findUserByEmail(db, email);
    if (user?.isActive === false) {
      return reply({ error: "account_unavailable", message: "This account is unavailable. Contact support for help." }, 403);
    }
    if (user?.twoFactorEnabled && user.twoFactorSecret) {
      if (!twoFactorCode) return reply({ requiresTwoFactor: true });
      if (!(await verifyTwoFactorCode(db, user, twoFactorCode))) {
        return reply({ error: "wrong_two_factor", message: "That authenticator code isn't right. Try the newest one." }, 401);
      }
    }
    if (!(await consumeSignInCode(db, requestId))) {
      return reply({ error: "code_expired", message: "That code no longer works. Send a new one." }, 410);
    }

    if (!user) {
      const created = await createAccount(db, req, email, installationId);
      if (created.error) return created.error;
      user = created.user;
    } else if (user.emailVerified !== true) {
      // Whoever set a password here never proved the address was theirs, so that password and any
      // website session made with it must not carry over to the real owner's account.
      const updated = await db.collection("users").findOneAndUpdate(
        { _id: user._id },
        {
          $set: { emailVerified: true, emailVerifiedAt: new Date().toISOString() },
          $inc: { tokenVersion: 1 },
          $unset: { password: "", emailVerificationCode: "", emailVerificationExpiresAt: "", emailVerificationAttempts: "" },
        },
        { returnDocument: "after" },
      );
      user = updated || user;
    }

    const userObjectId = user._id;
    const userId = userObjectId.toString();
    user = (await checkAndExpireAdminTemporaryPlan(userId, user as any)) as Record<string, any>;

    if (!user.plan || user.plan === "free") {
      try {
        const claim = await claimTrialForUserIfEligible({
          userId,
          email: user.email,
          req,
          source: "email_code",
          deviceFingerprintHash: fingerprintHash || null,
          installationId: installationId || null,
        });
        // No trial (already used on this computer, for example) never blocks signing in.
        if (claim.trialRecord) {
          if (claim.created) {
            const planConfig = await getPlanConfig();
            await db.collection("users").updateOne(
              { _id: userObjectId },
              { $set: { credits: planConfig.plans.trial.credits, trialId: claim.trialRecord._id?.toString() || null } },
            );
          }
          user = (await db.collection("users").findOne({ _id: userObjectId })) || user;
        }
      } catch (err) {
        console.error("[email-code/verify] Failed to start trial:", err);
      }
    }

    const plan = resolveEffectivePlan(user as any);
    const existingDevice = await findMatchingDesktopDevice(db, userId, installationId, fingerprintHash);
    const limit = await checkDeviceLimit(userId, existingDevice?.deviceId || null, plan, isInTrialRaw(user as any));
    if (!limit.allowed) {
      if (plan !== "free" && limit.limit !== 1) {
        return reply({
          error: "device_limit_reached",
          message: `Your plan allows ${limit.limit} computers and all are in use. Remove one at makechurcheazy.com/devices, then sign in again.`,
          currentCount: limit.currentCount,
          limit: limit.limit,
        }, 403);
      }
      // One computer at a time: this one takes over, the same as pairing does.
      await evictOtherActiveDevices(userId, { keepDeviceId: existingDevice?.deviceId || null }, db);
    }

    const { appVersion, appPlatform } = extractDeviceInfo(req);
    const device = await registerDesktopDeviceForPairing({
      db,
      userId,
      userObjectId,
      deviceName,
      appVersion,
      appPlatform,
      fingerprintHash: fingerprintHash || null,
      installationId: installationId || null,
    });

    const location = await extractRequestLocation(req.headers);
    const login = buildLoginLocationUpdates(user, location, new Date().toISOString());
    await db.collection("users").updateOne(
      { _id: userObjectId },
      { $set: login.set, ...(login.push ? { $push: login.push as any } : {}) },
    );

    const needsProfile = user.profileSetupPending === true;
    if (!needsProfile && !existingDevice) {
      const settings = await getPlatformSettings();
      if (settings.notifications.securityAlerts) {
        const { sendEmail, newDeviceLoginEmail } = await import("@/lib/emailTemplates");
        sendEmail(newDeviceLoginEmail({
          userName: user.name || "there",
          userEmail: user.email,
          deviceName,
          deviceOs: appPlatform || deviceName,
          loginTime: new Date().toLocaleString("en-US", { dateStyle: "full", timeStyle: "short" }),
        })).catch(() => {});
      }
    }

    const record = await getTrialForUser(userId);
    const trial = record
      ? {
        active: record.status === "active" && new Date(record.endsAt).getTime() > Date.now(),
        status: record.status,
        startedAt: record.startedAt,
        endsAt: record.endsAt,
        durationDays: record.durationDays,
        welcomeShown: record.welcomeShown,
      }
      : user.trial || null;

    return reply({
      success: true,
      needsProfile,
      user: {
        id: userId,
        name: user.name || "",
        email: user.email,
        avatar: user.avatar || "",
        appId: user.appId || "",
        churchName: user.churchName || "",
        createdAt: user.createdAt || "",
        role: user.role || "user",
        plan: user.plan || "free",
        ambassador: user.ambassador || null,
        adminTemporaryPlan: user.adminTemporaryPlan || null,
        adminManagedSubscription: user.adminManagedSubscription || null,
        subscriptionExpiresAt: user.subscriptionExpiresAt || null,
        trial,
        trialEligibility: await getClientTrialEligibility(userId, Boolean(trial)),
      },
      deviceId: device.deviceId,
      deviceSecret: device.deviceSecret,
    });
  } catch (err) {
    console.error("[email-code/verify] Error:", err);
    return reply({ error: "server_error", message: "Something went wrong. Send a new code and try again." }, 500);
  }
}
