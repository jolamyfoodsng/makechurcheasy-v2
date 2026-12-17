import { NextRequest, NextResponse } from "next/server";
import { getSubscription, upsertSubscription, getPlanConfig } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import type { PlanTier } from "@/types/schemas";

/** Card details never go to the browser: only whether a card is saved and how to label it. */
function publicSubscription<T extends Record<string, any>>(sub: T) {
  const out: Record<string, any> = { ...sub };
  const hasSavedCard = Boolean(sub.paystackAuthorizationReusable && sub.paystackAuthorizationCode);
  for (const key of Object.keys(out)) {
    if (key.startsWith("paystackAuthorization") || key === "flutterwaveToken") delete out[key];
  }
  out.hasSavedCard = hasSavedCard;
  return out as T & { hasSavedCard: boolean };
}

export async function GET() {
  try {
    const authUser = await getAuthUser();
    if (!authUser?.mongoUser?._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = authUser.mongoUser._id.toString();

    const subscription = await getSubscription(userId);

    // Use users.plan as the authoritative plan source.
    // This prevents stale subscription.plan values from causing mismatches.
    const client = await clientPromise;
    const db = client.db();
    const user = await db.collection("users").findOne({ _id: new (await import("mongodb")).ObjectId(userId) });
    const userPlan = (user?.plan as string) || "free";

    if (subscription) {
      // If subscription plan differs from users.plan, sync it
      if (subscription.plan !== userPlan) {
        const syncStatus = userPlan === "free" ? "cancelled" : "active";
        await upsertSubscription(userId, { plan: userPlan as PlanTier, status: syncStatus });
        subscription.plan = userPlan as PlanTier;
      }

      // Check if pendingPlan matches current userPlan. If so, clean it up from DB.
      if (
        subscription.pendingPlan &&
        subscription.pendingPlan.toLowerCase() === userPlan.toLowerCase()
      ) {
        await db.collection("subscriptions").updateOne(
          { userId },
          {
            $unset: {
              pendingPlan: "",
              pendingChangeType: "",
              pendingChangeEffectiveAt: "",
            },
            $set: { updatedAt: new Date().toISOString() },
          }
        );
        try {
          await db.collection("users").updateOne(
            { _id: new (await import("mongodb")).ObjectId(userId) },
            { $unset: { scheduledDowngradeAt: "" } }
          );
        } catch {}
        delete (subscription as any).pendingPlan;
        delete (subscription as any).pendingChangeType;
        delete (subscription as any).pendingChangeEffectiveAt;
      }

      return NextResponse.json(publicSubscription(subscription as any));
    }

    // No subscription record — create one using the authoritative user plan
    const now = new Date().toISOString();
    return NextResponse.json({
      userId,
      plan: userPlan,
      status: "active",
      billingCycle: "month",
      price: 0,
      currency: "USD",
      startDate: now,
      currentPeriodStart: now,
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      nextBillingDate: null,
      autoRenew: false,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    console.error("Get subscription error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await getAuthUser();
    if (!authUser?.mongoUser?._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = authUser.mongoUser._id.toString();

    const body = (await req.json()) as Record<string, any>;
    const { action, plan: targetPlan } = body;

    // ── Scheduled downgrade flow ──────────────────────────────────────────────
    if (action === "scheduleDowngrade" && targetPlan) {
      const planConfig = await getPlanConfig();
      if (!planConfig.plans[targetPlan]) {
        return NextResponse.json(
          { error: `Unknown plan: ${targetPlan}` },
          { status: 400 },
        );
      }

      // Only paid plans can schedule downgrades (free users upgrade via payment)
      if (authUser.mongoUser.plan === "free") {
        return NextResponse.json(
          { error: "Free plan users should upgrade via payment" },
          { status: 400 },
        );
      }

      if (targetPlan.toLowerCase() === (authUser.mongoUser.plan || "").toLowerCase()) {
        return NextResponse.json(
          { error: "Target plan is the same as your current plan" },
          { status: 400 },
        );
      }

      const currentPlan = authUser.mongoUser.plan;
      const currentSubscription = await getSubscription(userId);

      // Determine the effective date: end of current billing period
      const effectiveAt = currentSubscription?.currentPeriodEnd
        || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      // Update the subscription with pending change
      const updated = await upsertSubscription(userId, {
        pendingPlan: targetPlan as PlanTier,
        pendingChangeType: "downgrade",
        pendingChangeEffectiveAt: effectiveAt,
        // Keep current plan active until effective date
        status: "active",
      });

      // Also set on user document for the existing scheduledDowngrade system
      const client = await clientPromise;
      const db = client.db();
      await db.collection("users").updateOne(
        { _id: new (await import("mongodb")).ObjectId(userId) },
        { $set: { scheduledDowngradeAt: effectiveAt } },
      );

      return NextResponse.json({
        ...updated,
        message: `Downgrade to ${targetPlan} scheduled for ${new Date(effectiveAt).toLocaleDateString()}`,
      });
    }

    // ── Cancel scheduled change ───────────────────────────────────────────────
    if (action === "cancelPendingChange") {
      const client = await clientPromise;
      const db = client.db();
      await db.collection("subscriptions").updateOne(
        { userId },
        {
          $unset: {
            pendingPlan: "",
            pendingChangeType: "",
            pendingChangeEffectiveAt: "",
          },
          $set: { updatedAt: new Date().toISOString() },
        }
      );
      // Also clear the user doc field
      try {
        await db.collection("users").updateOne(
          { _id: new (await import("mongodb")).ObjectId(userId) },
          { $unset: { scheduledDowngradeAt: "" } },
        );
      } catch {}

      const updated = await getSubscription(userId);
      return NextResponse.json({ ...updated, message: "Scheduled change cancelled" });
    }

    // ── Automatic renewal: opt in, and cancel any time ───────────────────────
    if (action === "setAutoRenew") {
      const enabled = body.enabled === true;
      const sub = await getSubscription(userId);
      if (!sub) {
        return NextResponse.json({ error: "You do not have a subscription yet." }, { status: 404 });
      }
      const nowIso = new Date().toISOString();

      if (!enabled) {
        // Turning it off is always allowed and never needs a card or a reason.
        const updated = await upsertSubscription(userId, {
          autoRenew: false,
          autoRenewTurnedOffAt: nowIso,
        } as any);
        return NextResponse.json({
          ...publicSubscription(updated as any),
          message: "Automatic renewal is off. You will not be charged again. Your plan stays active until the end of the period you paid for.",
        });
      }

      const paidPlan = String(sub.plan || "").toLowerCase();
      const cycle = String(sub.billingCycle || "").toLowerCase();
      const periodEndMs = new Date(String(sub.currentPeriodEnd || "")).getTime();
      const hasPaidAccess = sub.status === "active" && Number.isFinite(periodEndMs) && periodEndMs > Date.now();
      if (!["basic", "growth"].includes(paidPlan) || !["monthly", "yearly"].includes(cycle) || !hasPaidAccess) {
        return NextResponse.json(
          { error: "Automatic renewal is only available on an active Basic or Growth plan billed monthly or yearly." },
          { status: 409 },
        );
      }
      const hasSavedCard = Boolean((sub as any).paystackAuthorizationReusable && (sub as any).paystackAuthorizationCode);
      if (!hasSavedCard) {
        return NextResponse.json(
          {
            error: "There is no saved card on this subscription yet. Pay once with a card on Paystack and your card is saved, then you can turn this on.",
            code: "no_saved_card",
          },
          { status: 409 },
        );
      }

      const updated = await upsertSubscription(userId, {
        autoRenew: true,
        autoRenewTurnedOnAt: nowIso,
      } as any);
      return NextResponse.json({
        ...publicSubscription(updated as any),
        message: "Automatic renewal is on. Your saved card is charged when your plan ends. You can turn it off any time before then.",
      });
    }

    // ── Legacy update flow (admins only) ──────────────────────────────────────
    // This branch writes plan, status, price and period dates straight from the request,
    // so it must never be open to ordinary accounts.
    if (authUser.mongoUser.role !== "admin") {
      return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
    }
    const { userId: _ignored, action: _a, plan: _p, ...updates } = body;

    const allowedFields = [
      "plan",
      "status",
      "billingCycle",
      "price",
      "currency",
      "startDate",
      "currentPeriodStart",
      "currentPeriodEnd",
      "nextBillingDate",
      "autoRenew",
      "cancelledAt",
    ];

    const sanitized: Record<string, unknown> = {};
    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        sanitized[key] = updates[key];
      }
    }

    if (Object.keys(sanitized).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    if (sanitized.plan) {
      const planConfig = await getPlanConfig();
      if (!planConfig.plans[sanitized.plan as string]) {
        return NextResponse.json({ error: `Unknown plan: ${sanitized.plan}` }, { status: 400 });
      }
    }

    const subscription = await upsertSubscription(userId, sanitized);
    return NextResponse.json(subscription);
  } catch (error) {
    console.error("Upsert subscription error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
