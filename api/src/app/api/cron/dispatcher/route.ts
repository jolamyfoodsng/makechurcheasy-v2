/**
 * /api/cron/dispatcher
 *
 * Unified cron job dispatcher for Cloudflare Workers and external runners.
 * Routes scheduled events based on cron expression or runs all tasks on demand.
 *
 * Supported crons:
 *   - "every 15 min" (star/15) : High-frequency trial checks, near-payment alerts, and lifecycle emails
 *   - "0 2 * * *"              : Subscription lifecycle & auto-charges (02:00 UTC)
 *   - "0 3 * * *"              : Trial reconciliation & downgrades (03:00 UTC)
 *   - "30 3 * * *"             : Ambassador expiry (03:30 UTC)
 *   - "45 3 * * *"             : Temporary plan expiry (03:45 UTC)
 *   - "15 4 * * *"             : Refresh saved reactivation eligibility, then run win-back offer ladders (04:15 UTC)
 *   - "0 22 * * *"             : Daily Telegram signup report and referral payout digest (22:00 UTC / 23:00 Lagos)
 *
 * Protected by CRON_SECRET.
 */

import { NextRequest, NextResponse } from "next/server";
import { runAllUserTrialAndPaymentChecks } from "@/lib/userTrialPaymentCheck";
import { checkAllExpiredAmbassadors } from "@/lib/ambassadorExpiration";
import { checkAllExpiredAdminTemporaryPlans } from "@/lib/adminTemporaryPlan";
import { runLiveSessionReminders } from "@/lib/liveSessions";
import { settleRecentFlutterwavePayments } from "@/lib/flutterwaveIntents";
import { settleRecentFlutterwaveTopups } from "@/lib/transcriptionTopupSettlement";
import { runTutorialSync } from "@/lib/tutorialSync";
import { runCronStep, sendCronHealthDigest, sendCronRunReport, type CronStepOutcome } from "@/lib/cronMonitor";

const CRON_SECRET = process.env.CRON_SECRET || "";

function verifyAuth(req: NextRequest): boolean {
  if (!CRON_SECRET) {
    console.error("[Cron Dispatcher] FATAL: CRON_SECRET not configured — rejecting request");
    return false;
  }
  const auth = req.headers.get("authorization");
  if (auth === `Bearer ${CRON_SECRET}`) return true;

  const urlSecret = req.nextUrl.searchParams.get("secret");
  return urlSecret === CRON_SECRET;
}

export async function GET(req: NextRequest) {
  return handleDispatch(req);
}

export async function POST(req: NextRequest) {
  return handleDispatch(req);
}

async function handleDispatch(req: NextRequest) {
  if (!verifyAuth(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cronParam =
    req.nextUrl.searchParams.get("cron") ||
    req.headers.get("x-cloudflare-cron") ||
    "";
  const runAll = req.nextUrl.searchParams.get("all") === "true" || cronParam === "all";

  const results: Record<string, unknown> = {
    dispatcherTimestamp: new Date().toISOString(),
    matchedCron: cronParam || (runAll ? "all" : "default"),
  };

  const cronLabel = cronParam || (runAll ? "all" : "default");
  const every15 = runAll || cronParam.includes("*/15") || !cronParam;

  /** Calls another cron route in-process and returns its JSON body (or its HTTP status). */
  const callRoute = (path: string, load: () => Promise<{ GET: (r: NextRequest) => Promise<Response> }>) => async () => {
    const { GET: handler } = await load();
    const res = await handler(
      new NextRequest(new URL(path, req.url), { headers: { authorization: `Bearer ${CRON_SECRET}` } }),
    );
    const body = await res.json().catch(() => ({ status: res.status }));
    if (!res.ok && body && typeof body === "object" && !("error" in body)) {
      return { ...(body as object), error: `HTTP ${res.status}` };
    }
    return body;
  };

  // Every job is run through runCronStep: it records ok/failed, how long it took and the error,
  // and sends a Telegram alert on failure. A failing job never stops the ones after it.
  const outcomes: CronStepOutcome[] = [];
  const runStartedAt = Date.now();
  const step = async (key: string, job: () => Promise<unknown>) => {
    results[key] = await runCronStep(key, cronLabel, job, outcomes);
  };

  try {
    // 1. High frequency checks (trials, near payment, low credits): */15 * * * *
    if (every15) {
      // 1a. Churches that paid through Flutterwave but never returned to the site. Runs first,
      // so the trial and payment checks below already see their new plan.
      await step("flutterwavePayments", () => settleRecentFlutterwavePayments());
      await step("flutterwaveTopups", () => settleRecentFlutterwaveTopups());
      await step("userTrialAndPayments", () => runAllUserTrialAndPaymentChecks());
      // 1b. Scheduled Admin > Broadcast Email sends that are now due.
      // 1c. Live help: repeat weekly bookings and email reminders an hour before.
      await step("liveSessionReminders", () => runLiveSessionReminders());
      // 1d. Lifecycle emails: welcome retry, follow-ups 5 minutes / 1 day / 3 days / 5 days after
      // signup, trial reminders and the 3-day inactivity nudge. Each is sent once (flagged).
      await step("lifecycleEmails", callRoute("/api/cron/lifecycle-emails", () => import("@/app/api/cron/lifecycle-emails/route")));
      // 1e. New public YouTube tutorials: checks at most every 6 hours, and only when switched on in Admin > Tutorials.
      await step("tutorialSync", () => runTutorialSync());
      await step("broadcastDispatch", callRoute("/api/cron/broadcast-dispatch", () => import("@/app/api/cron/broadcast-dispatch/route")));
    }

    // 2. Subscription lifecycle (0 2 * * *)
    if (runAll || cronParam.includes("0 2 *")) {
      await step("subscriptionLifecycle", callRoute("/api/cron/subscription-lifecycle", () => import("@/app/api/cron/subscription-lifecycle/route")));
    }

    // 3. Ambassador expiry (30 3 * * *)
    if (runAll || cronParam.includes("30 3 *")) {
      await step("ambassadorExpiry", () => checkAllExpiredAmbassadors());
    }

    // 4. Temporary plan expiry (45 3 * * *)
    if (runAll || cronParam.includes("45 3 *")) {
      await step("temporaryPlanExpiry", () => checkAllExpiredAdminTemporaryPlans());
    }

    // 5. Trial check daily routine (0 3 * * *)
    if (runAll || cronParam.includes("0 3 *")) {
      await step("trialCheck", callRoute("/api/cron/trial-check", () => import("@/app/api/cron/trial-check/route")));
    }

    // 6. Internal reactivation audience refresh (04:15 UTC). This stores
    // eligibility/suppression only and must never send or export email data.
    if (runAll || cronParam.includes("15 4 *")) {
      await step("reactivationAudience", callRoute("/api/cron/reactivation-audience", () => import("@/app/api/cron/reactivation-audience/route")));
      // 6b. Win-back offer ladders (after trials and temporary plans have expired for the day).
      // Does nothing unless switched on in Admin > Offers.
      await step("offerJourneys", callRoute("/api/cron/offer-journeys", () => import("@/app/api/cron/offer-journeys/route")));
    }

    // 7. Daily Telegram reports (0 22 * * *)
    if (runAll || cronParam.includes("0 22 *")) {
      await step("signupReport", callRoute("/api/cron/signup-report", () => import("@/app/api/cron/signup-report/route")));
      await step("referralPayoutDigest", callRoute("/api/cron/referral-payout-digest", () => import("@/app/api/cron/referral-payout-digest/route")));
    }

    // 8. Lifecycle emails now run every 15 minutes (see the */15 block above).

    // 10. Stale data cleanup (0 3 * * *). A manual full run only reports counts; only the real daily cron deletes.
    if (runAll || cronParam.includes("0 3 *")) {
      const apply = cronParam.includes("0 3 *");
      await step("staleDataCleanup", callRoute(`/api/cron/stale-data-cleanup?apply=${apply}`, () => import("@/app/api/cron/stale-data-cleanup/route")));
    }

    // 11. Daily cron health summary to Telegram, after the other 22:00 jobs have been recorded.
    if (cronParam.includes("0 22 *")) {
      try {
        results.cronHealthDigest = await sendCronHealthDigest();
      } catch (err) {
        console.error("[Cron Dispatcher] Cron health digest failed:", err);
        results.cronHealthDigest = { error: err instanceof Error ? err.message : "Failed" };
      }
    }

    // One Telegram message per run, right after the jobs finish: what ran, what it did, what failed.
    results.telegramRunReport = await sendCronRunReport(cronLabel, outcomes, Date.now() - runStartedAt);

    return NextResponse.json({ success: true, ...results });
  } catch (error) {
    console.error("[Cron Dispatcher] Fatal error during dispatch:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal Server Error" },
      { status: 500 }
    );
  }
}
