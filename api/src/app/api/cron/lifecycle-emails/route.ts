/**
 * GET /api/cron/lifecycle-emails
 *
 * Cloudflare Workers Cron Trigger — runs daily at 03:15 UTC to send onboarding lifecycle emails:
 *
 *   Email 3: Trial Activated       — 5–10 min after email verification
 *   Email 4: Day 1 Activation      — 24 hours after email verification
 *   Email 5: Day 3 Feature Discovery — 3 days after email verification
 *   Email 6: Day 5 Value Email      — 5 days after email verification
 *   Email 7: Trial Ends in 2 Days   — 48 hours before trial expiry
 *   Email 8: Trial Ends Tomorrow    — 24 hours before trial expiry
 *   Email 9: Trial Expired          — at trial expiry
 *   Email 10: Re-engagement         — 7 days after trial expiry
 *   First verse nudge               — the day after signup, if no verse has been put on screen yet
 *
 * Protected by CRON_SECRET — only the Cloudflare dispatcher or a secret bearer token can call this.
 */

import { NextRequest, NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { DEFAULT_TRIAL_DAYS, LEGACY_TRIAL_DAYS } from "@/lib/trialDuration";
import {
  sendEmail,
  trialActivatedEmail,
  trialDay1ActivationEmail,
  activationNudgeEmail,
  trialDay3FeatureDiscoveryEmail,
  trialDay5FeatureDrivingEmail,
  trialEndingSoonEmail,
  trial1DayRemainingEmail,
  trialExpiredEmail,
  reEngagementEmail,
  inactiveNudgeEmail,
  firstVerseNudgeEmail,
} from "@/lib/emailTemplates";
import { getPlatformSettings } from "@/lib/platformSettings";
import { getPlanConfig, upsertSubscription, insertCreditTransaction } from "@/lib/db";
import { logTrialAction } from "@/lib/trialAudit";
import { notifyTrialEndingSoon, notifyTrialExpired } from "@/lib/notifications";
import { getTrialForUser, updateTrialRecord } from "@/lib/trialRecords";
import { buildUnsubscribeUrl } from "@/lib/emailUnsubscribe";
import { loadOfferConfig } from "@/lib/offerJourneys";
import { CreditTransactionType } from "@/types/schemas";
import { loadRealUseTimes } from "@/lib/userRetention";
import { sendWelcomeEmailOnce } from "@/lib/lifecycleWelcome";

const CRON_SECRET = process.env.CRON_SECRET || "";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/**
 * A failed send must not be recorded as sent: throwing here skips the "sent" flag, so the next
 * run (every 15 minutes) tries again while the person is still inside the email's window.
 */
async function sendOrThrow(options: Parameters<typeof sendEmail>[0]): Promise<void> {
  const ok = await sendEmail(options);
  if (!ok) throw new Error(`Email to ${options.to} was not delivered`);
}

function verifyAuth(req: NextRequest): boolean {
  if (!CRON_SECRET) {
    console.error("[Lifecycle Emails] FATAL: CRON_SECRET not configured — rejecting request");
    return false;
  }
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${CRON_SECRET}`;
}

export async function GET(req: NextRequest) {
  if (!verifyAuth(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const client = await clientPromise;
    const db = client.db();
    const now = new Date();
    const platformSettings = await getPlatformSettings();
    const sendExtensionEmails = platformSettings.trial.sendExtensionEmails;
    const sendTrialExpiryEmails = platformSettings.notifications.trialExpiryReminder;
    const planConfig = await getPlanConfig();
    const freeCredits = planConfig.plans.free.credits;

    const results = {
      trialActivated: 0,
      day1: 0,
      activationNudge: 0,
      day3: 0,
      day5: 0,
      trialEnding2Days: 0,
      trialEndingTomorrow: 0,
      trialExpired: 0,
      reEngagement: 0,
      welcomeRetry: 0,
      inactiveNudge: 0,
      firstVerseNudge: 0,
      errors: 0,
    };

    // ───────────────────────────────────────────────────────────────────────
    // Helper: common trial-active query filter
    // ───────────────────────────────────────────────────────────────────────
    // Welcome email catch-up: anyone from the last 2 days whose welcome did not go out (the
    // signup request failed or was cut off). Signup itself sends it instantly.
    if (platformSettings.notifications.welcomeEmail) {
      const welcomeSince = new Date(now.getTime() - 2 * DAY);
      const welcomeCandidates = await db
        .collection("users")
        .find({
          emailVerified: true,
          "lifecycleEmails.welcomeDelivered": { $ne: true },
          $expr: {
            $and: [
              { $gte: [{ $toDate: "$createdAt" }, welcomeSince] },
              { $lte: [{ $toDate: "$createdAt" }, new Date(now.getTime() - 2 * MIN)] },
            ],
          },
        })
        .limit(200)
        .toArray();

      for (const user of welcomeCandidates) {
        try {
          // Older accounts were flagged before delivery was recorded; do not repeat a welcome
          // that the email log shows really went out.
          const alreadyLogged = await db.collection("email_logs").findOne({
            to: user.email,
            $or: [{ "metadata.lifecycle": "welcome" }, { subject: /welcome to makechurcheasy|setup starts here|first verse on screen in 5 minutes/i }],
          });
          if (alreadyLogged) {
            await db.collection("users").updateOne(
              { _id: user._id },
              { $set: { "lifecycleEmails.welcomeDelivered": true } },
            );
            continue;
          }
          const outcome = await sendWelcomeEmailOnce(db, user as any);
          if (outcome === "sent") results.welcomeRetry++;
          if (outcome === "failed") results.errors++;
        } catch (err) {
          console.error(`[Lifecycle Emails] Welcome retry failed for ${user.email}:`, err);
          results.errors++;
        }
      }
    }

    const activeTrialFilter = {
      $or: [
        { "trial.status": "active", "trial.endsAt": { $exists: true, $nin: [null, ""] } },
        { "trial.active": true, "trial.endsAt": { $exists: true, $nin: [null, ""] }, "trial.status": { $exists: false } },
        { trialEndsAt: { $exists: true, $nin: [null, ""] }, trialStartedAt: { $exists: true, $ne: null } },
      ],
    };

    // ───────────────────────────────────────────────────────────────────────
    // Email 3: Trial Activated — 5–10 minutes after emailVerifiedAt
    // ───────────────────────────────────────────────────────────────────────
    // Old enough (5 minutes), not too old (6 hours) so a missed run is caught up.
    const fiveMinsAgo = new Date(now.getTime() - 5 * MIN);
    const tenMinsAgo = new Date(now.getTime() - 6 * HOUR);

    const trialActivatedUsers = await db
      .collection("users")
      .find({
        emailVerified: true,
        emailVerifiedAt: { $exists: true, $nin: [null, ""] },
        ...activeTrialFilter,
        "lifecycleEmails.trialActivatedSent": { $ne: true },
        $expr: {
          $and: [
            { $lte: [{ $toDate: "$emailVerifiedAt" }, fiveMinsAgo.toISOString()] },
            { $gt: [{ $toDate: "$emailVerifiedAt" }, tenMinsAgo.toISOString()] },
          ],
        },
      })
      .toArray();

    for (const user of trialActivatedUsers) {
      try {
        const userTrial = user.trial;
        const trialEndsAt = userTrial?.endsAt || user.trialEndsAt;
        const trialDays = userTrial?.durationDays || LEGACY_TRIAL_DAYS;

        if (sendExtensionEmails && trialEndsAt) {
          await sendOrThrow(
            trialActivatedEmail({
              userName: user.name || "there",
              userEmail: user.email,
              trialDays,
              trialEndsAt,
            })
          );
        }

        await db.collection("users").updateOne(
          { _id: user._id },
          { $set: { "lifecycleEmails.trialActivatedSent": true } }
        );
        results.trialActivated++;
      } catch (err) {
        console.error(`[Lifecycle Emails] Failed to send trial activated email to ${user.email}:`, err);
        results.errors++;
      }
    }

    // ───────────────────────────────────────────────────────────────────────
    // Email 4: Day 1 Activation — ~24 hours after emailVerifiedAt
    // ───────────────────────────────────────────────────────────────────────
    const twentyFourHoursAgo = new Date(now.getTime() - 48 * HOUR);
    const twentyTwoHoursAgo = new Date(now.getTime() - 22 * HOUR);

    const day1Users = await db
      .collection("users")
      .find({
        emailVerified: true,
        emailVerifiedAt: { $exists: true, $nin: [null, ""] },
        ...activeTrialFilter,
        "lifecycleEmails.day1ActivationSent": { $ne: true },
        $expr: {
          $and: [
            { $lte: [{ $toDate: "$emailVerifiedAt" }, twentyTwoHoursAgo.toISOString()] },
            { $gt: [{ $toDate: "$emailVerifiedAt" }, twentyFourHoursAgo.toISOString()] },
          ],
        },
      })
      .toArray();

    for (const user of day1Users) {
      try {
        const userTrial = user.trial;
        const trialEndsAt = userTrial?.endsAt || user.trialEndsAt;
        const trialDays = userTrial?.durationDays || LEGACY_TRIAL_DAYS;

        if (sendExtensionEmails && trialEndsAt) {
          await sendOrThrow(
            trialDay1ActivationEmail({
              userName: user.name || "there",
              userEmail: user.email,
              trialDays,
              trialEndsAt,
            })
          );
        }

        await db.collection("users").updateOne(
          { _id: user._id },
          { $set: { "lifecycleEmails.day1ActivationSent": true } }
        );
        results.day1++;
      } catch (err) {
        console.error(`[Lifecycle Emails] Failed to send day 1 email to ${user.email}:`, err);
        results.errors++;
      }
    }

    // Activated-trial users do not have an active trial until they connect
    // OBS. Give them one focused reminder instead of pretending the trial is
    // already running.
    const activationNudgeStart = new Date(now.getTime() - 20 * HOUR);
    const activationNudgeEnd = new Date(now.getTime() - 72 * HOUR);
    const activationNudgeUsers = await db
      .collection("users")
      .find({
        emailVerified: true,
        "trialExperiment.variant": "activated_7d",
        "trialExperiment.activationRequired": true,
        "lifecycleEmails.activationNudgeSent": { $ne: true },
        "activationMilestones.obsConnected": { $ne: true },
        emailVerifiedAt: { $exists: true, $nin: [null, ""] },
        $expr: {
          $and: [
            { $lte: [{ $toDate: "$emailVerifiedAt" }, activationNudgeStart.toISOString()] },
            { $gt: [{ $toDate: "$emailVerifiedAt" }, activationNudgeEnd.toISOString()] },
          ],
        },
      })
      .toArray();

    for (const user of activationNudgeUsers) {
      try {
        if (sendExtensionEmails) {
          await sendOrThrow(
            activationNudgeEmail({
              userName: user.name || "there",
              userEmail: user.email,
              trialDays: user.trialExperiment?.durationDays || DEFAULT_TRIAL_DAYS,
              activationRequired: true,
            }),
          );
        }
        await db.collection("users").updateOne(
          { _id: user._id },
          { $set: { "lifecycleEmails.activationNudgeSent": true } },
        );
        results.activationNudge++;
      } catch (err) {
        console.error(`[Lifecycle Emails] Failed to send activation reminder to ${user.email}:`, err);
        results.errors++;
      }
    }

    // ───────────────────────────────────────────────────────────────────────
    // Email 5: Day 3 Feature Discovery — ~3 days after emailVerifiedAt
    // ───────────────────────────────────────────────────────────────────────
    const threeDaysAgo = new Date(now.getTime() - 4 * DAY);
    const twoAndHalfDaysAgo = new Date(now.getTime() - 2.5 * DAY);

    const day3Users = await db
      .collection("users")
      .find({
        emailVerified: true,
        emailVerifiedAt: { $exists: true, $nin: [null, ""] },
        ...activeTrialFilter,
        "lifecycleEmails.day3FeatureDiscoverySent": { $ne: true },
        $expr: {
          $and: [
            { $lte: [{ $toDate: "$emailVerifiedAt" }, twoAndHalfDaysAgo.toISOString()] },
            { $gt: [{ $toDate: "$emailVerifiedAt" }, threeDaysAgo.toISOString()] },
          ],
        },
      })
      .toArray();

    for (const user of day3Users) {
      try {
        const userTrial = user.trial;
        const trialEndsAt = userTrial?.endsAt || user.trialEndsAt;
        const trialDays = userTrial?.durationDays || LEGACY_TRIAL_DAYS;

        if (sendExtensionEmails && trialEndsAt) {
          await sendOrThrow(
            trialDay3FeatureDiscoveryEmail({
              userName: user.name || "there",
              userEmail: user.email,
              trialDays,
              trialEndsAt,
            })
          );
        }

        await db.collection("users").updateOne(
          { _id: user._id },
          { $set: { "lifecycleEmails.day3FeatureDiscoverySent": true } }
        );
        results.day3++;
      } catch (err) {
        console.error(`[Lifecycle Emails] Failed to send day 3 email to ${user.email}:`, err);
        results.errors++;
      }
    }

    // ───────────────────────────────────────────────────────────────────────
    // Email 6: Day 5 Value Email — ~5 days after emailVerifiedAt
    // ───────────────────────────────────────────────────────────────────────
    const fiveDaysAgo = new Date(now.getTime() - 7 * DAY);
    const fourAndHalfDaysAgo = new Date(now.getTime() - 4.5 * DAY);

    const day5Users = await db
      .collection("users")
      .find({
        emailVerified: true,
        emailVerifiedAt: { $exists: true, $nin: [null, ""] },
        ...activeTrialFilter,
        "lifecycleEmails.day5ValueSent": { $ne: true },
        $expr: {
          $and: [
            { $lte: [{ $toDate: "$emailVerifiedAt" }, fourAndHalfDaysAgo.toISOString()] },
            { $gt: [{ $toDate: "$emailVerifiedAt" }, fiveDaysAgo.toISOString()] },
          ],
        },
      })
      .toArray();

    for (const user of day5Users) {
      try {
        const userTrial = user.trial;
        const trialEndsAt = userTrial?.endsAt || user.trialEndsAt;
        const trialDays = userTrial?.durationDays || LEGACY_TRIAL_DAYS;

        if (sendExtensionEmails && trialEndsAt) {
          await sendOrThrow(
            trialDay5FeatureDrivingEmail({
              userName: user.name || "there",
              userEmail: user.email,
              trialDays,
              trialEndsAt,
            })
          );
        }

        await db.collection("users").updateOne(
          { _id: user._id },
          { $set: { "lifecycleEmails.day5ValueSent": true } }
        );
        results.day5++;
      } catch (err) {
        console.error(`[Lifecycle Emails] Failed to send day 5 email to ${user.email}:`, err);
        results.errors++;
      }
    }

    // ───────────────────────────────────────────────────────────────────────
    // Email 7: Trial Ends in 2 Days — 48 hours before trial expiry
    // ───────────────────────────────────────────────────────────────────────
    const twoDaysFromNow = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    const oneAndHalfDaysFromNow = new Date(now.getTime() + 1.5 * 24 * 60 * 60 * 1000);

    const trialEnding2Users = await db
      .collection("users")
      .find({
        ...activeTrialFilter,
        "lifecycleEmails.trialEnding2DaysSent": { $ne: true },
        $and: [
          {
            $expr: {
              $gt: [
                { $toDate: { $ifNull: ["$trial.endsAt", "$trialEndsAt"] } },
                now.toISOString(),
              ],
            },
          },
          {
            $expr: {
              $lte: [
                { $toDate: { $ifNull: ["$trial.endsAt", "$trialEndsAt"] } },
                twoDaysFromNow.toISOString(),
              ],
            },
          },
          {
            $expr: {
              $gt: [
                { $toDate: { $ifNull: ["$trial.endsAt", "$trialEndsAt"] } },
                oneAndHalfDaysFromNow.toISOString(),
              ],
            },
          },
        ],
      })
      .toArray();

    for (const user of trialEnding2Users) {
      try {
        const userTrialEndsAt = user.trial?.endsAt || user.trialEndsAt;
        const trialDays = user.trial?.durationDays || LEGACY_TRIAL_DAYS;

        if (sendExtensionEmails && sendTrialExpiryEmails && userTrialEndsAt) {
          await sendOrThrow(
            trialEndingSoonEmail({
              userName: user.name || "there",
              userEmail: user.email,
              trialDays: 2,
              trialEndsAt: userTrialEndsAt,
            })
          );
        }

        await db.collection("users").updateOne(
          { _id: user._id },
          { $set: { "lifecycleEmails.trialEnding2DaysSent": true } }
        );
        await notifyTrialEndingSoon(user._id.toString(), 2).catch(() => { });
        results.trialEnding2Days++;
      } catch (err) {
        console.error(`[Lifecycle Emails] Failed to send 2-day trial ending email to ${user.email}:`, err);
        results.errors++;
      }
    }

    // ───────────────────────────────────────────────────────────────────────
    // Email 8: Trial Ends Tomorrow — 24 hours before trial expiry
    // ───────────────────────────────────────────────────────────────────────
    const tomorrow = new Date(now.getTime() + 1.5 * 24 * 60 * 60 * 1000);

    const trialEndingTomorrowUsers = await db
      .collection("users")
      .find({
        ...activeTrialFilter,
        "lifecycleEmails.trialEndingTomorrowSent": { $ne: true },
        $and: [
          {
            $expr: {
              $gt: [
                { $toDate: { $ifNull: ["$trial.endsAt", "$trialEndsAt"] } },
                now.toISOString(),
              ],
            },
          },
          {
            $expr: {
              $lte: [
                { $toDate: { $ifNull: ["$trial.endsAt", "$trialEndsAt"] } },
                tomorrow.toISOString(),
              ],
            },
          },
        ],
      })
      .toArray();

    for (const user of trialEndingTomorrowUsers) {
      try {
        const userTrialEndsAt = user.trial?.endsAt || user.trialEndsAt;
        const trialDays = user.trial?.durationDays || LEGACY_TRIAL_DAYS;

        if (sendExtensionEmails && sendTrialExpiryEmails && userTrialEndsAt) {
          await sendOrThrow(
            trial1DayRemainingEmail({
              userName: user.name || "there",
              userEmail: user.email,
              trialDays: 1,
              trialEndsAt: userTrialEndsAt,
            })
          );
        }

        await db.collection("users").updateOne(
          { _id: user._id },
          { $set: { "lifecycleEmails.trialEndingTomorrowSent": true } }
        );
        await notifyTrialEndingSoon(user._id.toString(), 1).catch(() => { });
        results.trialEndingTomorrow++;
      } catch (err) {
        console.error(`[Lifecycle Emails] Failed to send tomorrow trial ending email to ${user.email}:`, err);
        results.errors++;
      }
    }

    // ───────────────────────────────────────────────────────────────────────
    // Email 9: Trial Expired — trial has ended
    // ───────────────────────────────────────────────────────────────────────
    const expiredUsers = await db
      .collection("users")
      .find({
        ...activeTrialFilter,
        "lifecycleEmails.trialExpiredSent": { $ne: true },
        $expr: {
          $lte: [
            { $toDate: { $ifNull: ["$trial.endsAt", "$trialEndsAt"] } },
            now.toISOString(),
          ],
        },
      })
      .toArray();

    for (const user of expiredUsers) {
      try {
        const userTrialEndsAt = user.trial?.endsAt || user.trialEndsAt;
        const prevCredits = typeof user.credits === "number" ? user.credits : freeCredits;

        // Send trial expired email
        if (sendExtensionEmails && sendTrialExpiryEmails) {
          await sendOrThrow(
            trialExpiredEmail({
              userName: user.name || "there",
              userEmail: user.email,
            })
          );
        }

        // Update trial record in trials collection (source of truth) AND
        // sync back to user doc via updateTrialRecord.
        const trialRecord = await getTrialForUser(user._id.toString());
        if (trialRecord?._id) {
          await updateTrialRecord(trialRecord._id.toString(), { status: "expired" }).catch(() => { });
        }

        // Downgrade plan, clear legacy fields, and update lifecycle flags
        await db.collection("users").updateOne(
          { _id: user._id },
          {
            $set: {
              plan: "free",
              "lifecycleEmails.trialExpiredSent": true,
              credits: freeCredits,
            },
            $unset: {
              trialStartedAt: "",
              trialEndsAt: "",
              trialDurationDays: "",
            },
          }
        );

        // Sync subscription collection
        await upsertSubscription(user._id.toString(), { plan: "free", status: "cancelled" }).catch(() => { });

        // Audit log
        await logTrialAction({
          userId: user._id.toString(),
          action: "expired",
          performedBy: "system",
          previousExpiry: userTrialEndsAt,
          newExpiry: userTrialEndsAt,
          notes: "Auto-expired by lifecycle cron",
        }).catch(() => { });

        // Credit transaction
        await insertCreditTransaction({
          userId: user._id.toString(),
          type: CreditTransactionType.ALLOCATION,
          source: "trial_expired",
          amount: freeCredits,
          balanceAfter: freeCredits,
          description: "Trial Expired — Plan Downgraded to Free",
          metadata: {
            previousCredits: prevCredits,
            previousPlan: user.plan || "free",
          },
          createdAt: new Date().toISOString(),
        });

        await notifyTrialExpired(user._id.toString()).catch(() => { });
        results.trialExpired++;
      } catch (err) {
        console.error(`[Lifecycle Emails] Failed to process expired trial for ${user.email}:`, err);
        results.errors++;
      }
    }

    // ───────────────────────────────────────────────────────────────────────
    // Email 10: Re-engagement — 7 days after trial expiry
    // ───────────────────────────────────────────────────────────────────────
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // When the win-back ladder for ended trials is switched on it takes over
    // from this email: it sends better-timed, escalating offers instead.
    const offerConfig = await loadOfferConfig().catch(() => null);
    const winbackLadderLive = Boolean(
      offerConfig?.settings.enabled &&
        offerConfig.ladders.some((ladder) => ladder.trigger === "trial_expired" && ladder.enabled),
    );

    const reEngagementUsers = winbackLadderLive ? [] : await db
      .collection("users")
      .find({
        plan: "free",
        emailVerified: true,
        "lifecycleEmails.trialExpiredSent": true,
        "lifecycleEmails.reEngagementSent": { $ne: true },
        "emailPreferences.marketing": { $ne: false },
        "trial.status": "expired",
        $or: [
          { "trial.stoppedAt": { $exists: false } },
          { "trial.stoppedAt": null },
          { "trial.stoppedAt": "" },
        ],
        $expr: {
          $and: [
            {
              $lte: [
                { $toDate: { $ifNull: ["$trial.stoppedAt", "$trial.stoppedAt"] } },
                sevenDaysAgo.toISOString(),
              ],
            },
          ],
        },
      })
      .toArray();

    // Also find users where the trial ended 7+ days ago but we don't have a stoppedAt
    // Use emailVerifiedAt + trial duration as a fallback
    const reEngagementUsersAlt = winbackLadderLive ? [] : await db
      .collection("users")
      .find({
        plan: "free",
        emailVerified: true,
        "lifecycleEmails.trialExpiredSent": true,
        "lifecycleEmails.reEngagementSent": { $ne: true },
        "emailPreferences.marketing": { $ne: false },
        "trial.status": "expired",
        "trial.endsAt": { $exists: true, $nin: [null, ""] },
        $expr: {
          $lte: [
            { $toDate: "$trial.endsAt" },
            sevenDaysAgo.toISOString(),
          ],
        },
      })
      .toArray();

    // Merge both result sets (deduplicate by _id)
    const reEngagementMap = new Map<string, any>();
    for (const u of [...reEngagementUsers, ...reEngagementUsersAlt]) {
      reEngagementMap.set(u._id.toString(), u);
    }
    const allReEngagementUsers = Array.from(reEngagementMap.values());

    for (const user of allReEngagementUsers) {
      try {
        await sendOrThrow(
          reEngagementEmail({
            userName: user.name || "there",
            userEmail: user.email,
            unsubscribeUrl: buildUnsubscribeUrl(user._id.toString()),
          })
        );

        await db.collection("users").updateOne(
          { _id: user._id },
          { $set: { "lifecycleEmails.reEngagementSent": true } }
        );
        results.reEngagement++;
      } catch (err) {
        console.error(`[Lifecycle Emails] Failed to send re-engagement email to ${user.email}:`, err);
        results.errors++;
      }
    }

    // The day after signup: anyone who has not put a verse on screen yet gets one small step.
    // Sent once, to people who have not opted out of marketing email and have no real use yet.
    const firstVerseCandidates = await db
      .collection("users")
      .find({
        emailVerified: true,
        "lifecycleEmails.firstVerseNudgeSent": { $ne: true },
        "lifecycleEmails.activationNudgeSent": { $ne: true },
        "activationMilestones.firstPresentation": { $ne: true },
        "emailPreferences.marketing": { $ne: false },
        emailVerifiedAt: { $exists: true, $nin: [null, ""] },
        $expr: {
          $and: [
            { $lte: [{ $toDate: "$emailVerifiedAt" }, new Date(now.getTime() - 20 * HOUR)] },
            { $gt: [{ $toDate: "$emailVerifiedAt" }, new Date(now.getTime() - 72 * HOUR)] },
          ],
        },
      })
      .limit(300)
      .toArray();

    if (firstVerseCandidates.length > 0) {
      const firstUseTimes = await loadRealUseTimes(db, firstVerseCandidates.map((u) => u._id.toString()));
      for (const user of firstVerseCandidates) {
        try {
          // Already used the app for real (older accounts have no milestone): leave them alone.
          if (firstUseTimes.get(user._id.toString())?.lastUseAt) continue;
          await sendOrThrow(
            firstVerseNudgeEmail({
              userName: user.name || "there",
              userEmail: user.email,
              unsubscribeUrl: buildUnsubscribeUrl(user._id.toString()),
            }),
          );
          await db.collection("users").updateOne(
            { _id: user._id },
            { $set: { "lifecycleEmails.firstVerseNudgeSent": true, "lifecycleEmails.firstVerseNudgeSentAt": now.toISOString() } },
          );
          results.firstVerseNudge++;
        } catch (err) {
          console.error(`[Lifecycle Emails] Failed to send first-verse email to ${user.email}:`, err);
          results.errors++;
        }
      }
    }

    // Inactive for 3 days: one friendly nudge to a verified user who has not really used the
    // app (presented, searched, imported...) for 3 days. Sent once per person.
    const inactiveCandidates = await db
      .collection("users")
      .find({
        emailVerified: true,
        "lifecycleEmails.inactiveNudgeSent": { $ne: true },
        "emailPreferences.marketing": { $ne: false },
        emailVerifiedAt: { $exists: true, $nin: [null, ""] },
        $expr: {
          $and: [
            { $lte: [{ $toDate: "$emailVerifiedAt" }, new Date(now.getTime() - 3 * DAY)] },
            { $gt: [{ $toDate: "$emailVerifiedAt" }, new Date(now.getTime() - 21 * DAY)] },
          ],
        },
      })
      .sort({ emailVerifiedAt: -1 })
      .limit(300)
      .toArray();

    if (inactiveCandidates.length > 0) {
      const useTimes = await loadRealUseTimes(db, inactiveCandidates.map((u) => u._id.toString()));
      for (const user of inactiveCandidates) {
        try {
          const lastUse = useTimes.get(user._id.toString())?.lastUseAt;
          const reference = new Date(lastUse || user.emailVerifiedAt).getTime();
          const daysAway = Math.floor((now.getTime() - reference) / DAY);
          if (!Number.isFinite(reference) || daysAway < 3) continue;

          await sendOrThrow(
            inactiveNudgeEmail({
              userName: user.name || "there",
              userEmail: user.email,
              daysAway,
              unsubscribeUrl: buildUnsubscribeUrl(user._id.toString()),
            }),
          );
          await db.collection("users").updateOne(
            { _id: user._id },
            { $set: { "lifecycleEmails.inactiveNudgeSent": true, "lifecycleEmails.inactiveNudgeSentAt": now.toISOString() } },
          );
          results.inactiveNudge++;
        } catch (err) {
          console.error(`[Lifecycle Emails] Failed to send inactivity email to ${user.email}:`, err);
          results.errors++;
        }
      }
    }

    console.log(
      `[Lifecycle Emails] Done: ${results.trialActivated} trial-activated, ${results.day1} day-1, ${results.activationNudge} activation reminders, ${results.day3} day-3, ${results.day5} day-5, ${results.trialEnding2Days} ending-2d, ${results.trialEndingTomorrow} ending-tmrw, ${results.trialExpired} expired, ${results.reEngagement} re-engagement, ${results.firstVerseNudge} first-verse, ${results.errors} errors`
    );

    return NextResponse.json({
      success: true,
      ...results,
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error("[Lifecycle Emails] Error:", error);
    return NextResponse.json({ error: "Lifecycle email check failed" }, { status: 500 });
  }
}
