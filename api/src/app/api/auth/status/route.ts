import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, getAuthUserFromRequest, renewedSessionToken, setAuthCookieOnResponse } from "@/lib/auth";
import { calculateUserCredits } from "@/lib/credits";
import { getActiveSubscription, getPlanConfig } from "@/lib/db";
import { checkAndApplyScheduledDowngrade } from "@/lib/scheduledDowngrade";
import { checkAndExpireAmbassador } from "@/lib/ambassadorExpiration";
import { extractRequestLocation } from "@/lib/userLocation";
import { getTrialForUser } from "@/lib/trialRecords";
import { getClientTrialEligibility } from "@/lib/trialAbuse";
import clientPromise from "@/lib/mongodb";

export async function GET(req: NextRequest) {
  // "Could not check" is not "signed out": the dashboard keeps people signed in on a 503.
  let cookieUser: Awaited<ReturnType<typeof getAuthUser>>;
  try {
    cookieUser = await getAuthUser();
  } catch (error) {
    console.error("[auth/status] Could not check the session:", error);
    return NextResponse.json({ error: "Could not check your sign-in. Try again." }, { status: 503 });
  }
  const authUser = cookieUser ?? (await getAuthUserFromRequest(req));

  if (!authUser?.mongoUser?._id) {
    return NextResponse.json({ authenticated: false });
  }

  let mongoUser = await checkAndApplyScheduledDowngrade(
    authUser.mongoUser._id.toString(),
    authUser.mongoUser,
  );
  mongoUser = (await checkAndExpireAmbassador(mongoUser._id.toString(), mongoUser)) as any;

  // The dashboard asks for the account on every load, so this is where the country follows the
  // person: prices come from the saved country, and the browser's current country (from Cloudflare)
  // replaces it when they differ. signupCountry stays as the country they first signed up from.
  const currentLocation = await extractRequestLocation(req.headers);
  if (currentLocation.country && mongoUser.country && mongoUser.country !== currentLocation.country) {
    const client = await clientPromise;
    const setDoc: Record<string, any> = {
      country: currentLocation.country,
      lastLoginCountry: currentLocation.country,
    };
    if (currentLocation.city) setDoc.lastLoginCity = currentLocation.city;
    if (currentLocation.ip) setDoc.lastLoginIp = currentLocation.ip;
    await client.db().collection("users").updateOne(
      { _id: mongoUser._id },
      {
        $set: setDoc,
        $push: {
          locationHistory: {
            $each: [{ country: currentLocation.country, city: currentLocation.city, ip: currentLocation.ip, timestamp: new Date().toISOString() }],
            $slice: -20,
          },
        } as any,
      },
    );
    mongoUser.country = currentLocation.country;
  }

  if (!mongoUser.country || !mongoUser.signupCountry) {
    const location = await extractRequestLocation(req.headers);
    const countryToPersist = mongoUser.country || mongoUser.signupCountry || location.country;
    if (countryToPersist) {
      const client = await clientPromise;
      const setDoc: Record<string, any> = {};
      if (!mongoUser.country) {
        setDoc.country = countryToPersist;
        mongoUser.country = countryToPersist;
      }
      if (!mongoUser.signupCountry) {
        setDoc.signupCountry = countryToPersist;
        mongoUser.signupCountry = countryToPersist;
      }
      if (location.country) {
        setDoc.lastLoginCountry = location.country;
      }
      if (location.city) {
        setDoc.lastLoginCity = location.city;
      }
      if (location.ip) {
        setDoc.lastLoginIp = location.ip;
      }
      await client.db().collection("users").updateOne(
        { _id: mongoUser._id },
        { $set: setDoc },
      );
    }
  }

  // Every page waits for this answer, so ask for the four together.
  const accountId = mongoUser._id.toString();
  const [creditsResult, activeSubscription, planConfig, trialRecord] = await Promise.all([
    calculateUserCredits(accountId, mongoUser),
    getActiveSubscription(accountId).catch(() => null),
    getPlanConfig(),
    getTrialForUser(accountId).catch(() => null),
  ]);
  const nowMs = Date.now();
  const trialEndsAtMs = trialRecord?.endsAt ? new Date(trialRecord.endsAt).getTime() : 0;
  const canonicalTrialActive = trialRecord?.status === "active" && Number.isFinite(trialEndsAtMs) && trialEndsAtMs > nowMs;
  const subscriptionEndsAtMs = mongoUser.subscriptionExpiresAt ? new Date(mongoUser.subscriptionExpiresAt).getTime() : 0;
  const hasCurrentPaidSubscription = Boolean(activeSubscription) ||
    (Number.isFinite(subscriptionEndsAtMs) && subscriptionEndsAtMs > nowMs);
  const isGrantActive = (grant: { active?: boolean; expiresAt?: string | null } | null | undefined) => {
    if (!grant?.active) return false;
    if (!grant.expiresAt) return true;
    const expiresAtMs = new Date(grant.expiresAt).getTime();
    return Number.isFinite(expiresAtMs) && expiresAtMs > nowMs;
  };
  const hasManagedAccess = mongoUser.role === "admin" ||
    Boolean(mongoUser.ambassador?.active) ||
    isGrantActive(mongoUser.adminTemporaryPlan) ||
    isGrantActive(mongoUser.adminManagedSubscription);
  // Older trial-extension flows wrote "growth" into users.plan. Use the
  // canonical trial record to keep those users eligible to upgrade, unless
  // they also have a current paid or managed plan.
  const isTrialAccess = !hasCurrentPaidSubscription && !hasManagedAccess &&
    (creditsResult.effectivePlan === "trial" || canonicalTrialActive);
  const entitlementPlan = creditsResult.effectivePlan === "admin" ? "growth" : creditsResult.effectivePlan;
  const entitlements = planConfig.plans[entitlementPlan]?.entitlements || planConfig.plans.free.entitlements;
  const clientPlan =
    isTrialAccess
      ? "free"
      : creditsResult.effectivePlan === "admin"
        ? "growth"
        : creditsResult.effectivePlan;
  const trial =
    isTrialAccess
      ? {
          ...(mongoUser.trial || {}),
          active: true,
          status: "active",
          startedAt: trialRecord?.startedAt || mongoUser.trial?.startedAt,
          endsAt: trialRecord?.endsAt || mongoUser.trial?.endsAt,
          durationDays: trialRecord?.durationDays || mongoUser.trial?.durationDays,
        }
      : mongoUser.trial
        ? { ...mongoUser.trial, active: false }
        : null;

  const trialEligibility = await getClientTrialEligibility(
    mongoUser._id.toString(),
    Boolean(trialRecord || mongoUser.trial || mongoUser.trialId),
  );

  const response = NextResponse.json({
    authenticated: true,
    user: {
      _id: mongoUser._id?.toString(),
      name: mongoUser.name,
      email: mongoUser.email,
      role: mongoUser.role || "user",
      appId: mongoUser.appId,
      churchName: mongoUser.churchName || "",
      country: mongoUser.country || "",
      phone: mongoUser.phone || "",
      avatar: mongoUser.avatar || "",
      emailVerified: mongoUser.emailVerified === true,
      provider: mongoUser.provider || "email",
      googleAccount: mongoUser.googleAccount?.email ? { email: mongoUser.googleAccount.email, connectedAt: mongoUser.googleAccount.connectedAt || null } : null,
      credits: creditsResult.credits,
      planAllocation: creditsResult.planAllocation,
      adminGranted: creditsResult.adminGranted,
      totalConsumed: creditsResult.totalConsumed,
      totalAvailable: creditsResult.totalAvailable,
      plan: clientPlan,
      storedPlan: mongoUser.plan || "free",
      effectivePlan: creditsResult.effectivePlan,
      entitlements,
      adminTemporaryPlan: mongoUser.adminTemporaryPlan || null,
      adminManagedSubscription: mongoUser.adminManagedSubscription || null,
      subscriptionExpiresAt: mongoUser.subscriptionExpiresAt || null,
      ambassador: mongoUser.ambassador || null,
      purchaseKind: activeSubscription?.purchaseKind || "subscription",
      oneTimeOfferId: activeSubscription?.oneTimeOfferId || null,
      oneTimeOfferName: activeSubscription?.oneTimeOfferName || null,
      tokenVersion: mongoUser.tokenVersion ?? 0,
      trial,
      trialEligibility,
      onboardingCompleted: mongoUser.onboardingCompleted || false,
      onboarding: mongoUser.onboarding || null,
      password: !!mongoUser.password,
      language: mongoUser.language || "",
    },
  });
  const renewed = cookieUser ? await renewedSessionToken().catch(() => null) : null;
  return renewed ? setAuthCookieOnResponse(response, renewed) : response;
}
