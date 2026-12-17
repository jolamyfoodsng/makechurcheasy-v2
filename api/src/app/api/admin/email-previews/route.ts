import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { renderEmailHtml } from "@/lib/emailBranding";
import { getPlatformSettings } from "@/lib/platformSettings";
import { DEFAULT_LADDERS, buildRungButtons, describeRung, heroForRung, offerCodeFor } from "@/lib/offerLadderLogic";
import {
  adminManagedSubscriptionEmail,
  adminTemporaryPlanEndedEmail,
  adminTemporaryPlanGrantedEmail,
  ambassadorWelcomeEmail,
  emailChangeConfirmedEmail,
  emailChangeNotificationEmail,
  emailChangeVerificationEmail,
  loginCodeEmail,
  migrationEmail,
  newDeviceLoginEmail,
  offerFreePeriodEndingEmail,
  offerJourneyEmail,
  passwordChangedEmail,
  passwordResetEmail,
  paymentFailedEmail,
  paymentReceiptEmail,
  planUpgradeEmail,
  reEngagementEmail,
  subscriptionActivatedEmail,
  subscriptionCancelledEmail,
  subscriptionExpiringSoonEmail,
  subscriptionRenewedEmail,
  trial1DayRemainingEmail,
  trialActivatedEmail,
  trialDay1ActivationEmail,
  trialDay3FeatureDiscoveryEmail,
  trialDay5FeatureDrivingEmail,
  trialEndingSoonEmail,
  trialExpiredEmail,
  verificationCodeEmail,
  verificationEmail,
  welcomeEmail,
  sendEmail,
} from "@/lib/emailTemplates";

type EmailPreview = {
  id: string;
  name: string;
  category: string;
  description: string;
  trigger: string;
  to: string;
  subject: string;
  html: string;
};

const SAMPLE_USER = {
  userName: "Ada",
  userEmail: "ada@example.com",
};

const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

function sampleDates() {
  return {
    subscriptionEndsAt: daysFromNow(30),
    temporaryAccessEndsAt: daysFromNow(14),
    paidAt: new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }),
  };
}

function preview(
  id: string,
  name: string,
  category: string,
  description: string,
  trigger: string,
  email: { to: string; subject: string; html: string },
): EmailPreview {
  return { id, name, category, description, trigger, ...email };
}

function withRecipient(email: { to: string; subject: string; html: string }, to = SAMPLE_USER.userEmail) {
  return { ...email, to: email.to || to };
}

const OFFER_NAMES: Record<string, string> = {
  "offer-downgrade": "Former subscriber",
  "offer-price-cut": "Expired trial",
  "offer-free-month": "30 days free",
  "offer-trial-extension": "Trial extension",
  "offer-second-chance": "A second invitation",
};

const PREVIEW_APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://makechurcheazy.com").replace(/\/$/, "");

/** An offer email built from a rung of a built-in ladder, so the preview shows the wording users actually get. */
function offerPreview(ladderId: string, rungIndex: number, previewId: string, description: string, trigger: string): EmailPreview {
  const ladder = DEFAULT_LADDERS.find((item) => item.id === ladderId);
  const rung = ladder?.rungs[rungIndex];
  if (!ladder || !rung) throw new Error(`Unknown offer rung ${ladderId}/${rungIndex}`);
  const [primary, secondary] = buildRungButtons(ladder, rungIndex);
  const email = offerJourneyEmail({
    toEmail: SAMPLE_USER.userEmail,
    name: SAMPLE_USER.userName,
    subject: rung.emailSubject,
    title: rung.title,
    message: rung.message,
    offerSummary: describeRung(rung),
    primary: { label: primary.label, url: `${PREVIEW_APP_URL}${primary.url}` },
    secondary: secondary ? { label: secondary.label, url: `${PREVIEW_APP_URL}${secondary.url}` } : null,
    promoCode: rung.percentOff > 0 ? offerCodeFor(ladder, rungIndex) : null,
    closesAt: new Date(Date.now() + rung.openDays * 24 * 60 * 60 * 1000).toISOString(),
    unsubscribeUrl: `${PREVIEW_APP_URL}/unsubscribe?preview=1`,
    hero: heroForRung(ladder, rung),
  });
  return preview(previewId, OFFER_NAMES[previewId] ?? rung.label, "Win-back offers", description, trigger, email);
}

async function buildEmailPreviews(): Promise<EmailPreview[]> {
  const { notifications } = await getPlatformSettings();
  const SAMPLE_DATES = sampleDates();
  const previews = [
    preview(
      "login-code",
      "Login code",
      "Auth",
      "One-time code for signing in.",
      "Email login request",
      withRecipient(loginCodeEmail("482913")),
    ),
    preview(
      "email-verification-link",
      "Email verification link",
      "Auth",
      "Button-based email verification.",
      "Legacy verification link flow",
      withRecipient(verificationEmail("https://makechurcheazy.com/verify-email?token=sample-token")),
    ),
    preview(
      "email-verification-code",
      "Email verification code",
      "Auth",
      "Numeric code for account verification.",
      "Signup / resend verification code",
      withRecipient(verificationCodeEmail("918274")),
    ),
    preview(
      "welcome",
      "Welcome",
      "Auth",
      "Sent after email verification and trial activation.",
      "Email confirmed",
      welcomeEmail({
        ...SAMPLE_USER,
        trialDays: 14,
        trialEndsAt: daysFromNow(14),
        custom: notifications,
      }),
    ),
    preview(
      "password-reset",
      "Password reset",
      "Auth",
      "Password reset link.",
      "Forgot password",
      withRecipient(passwordResetEmail("https://makechurcheazy.com/reset-password?token=sample-token")),
    ),
    preview(
      "migration-password",
      "Set password after migration",
      "Auth",
      "Sent to users migrating from social login to password login.",
      "Account migration",
      withRecipient(migrationEmail("https://makechurcheazy.com/migrate-account?token=sample-token")),
    ),
    preview(
      "password-changed",
      "Password changed",
      "Security",
      "Security notice after password update.",
      "Password changed",
      passwordChangedEmail({ ...SAMPLE_USER, changedBy: "reset" }),
    ),
    preview(
      "email-change-verification",
      "Verify new email",
      "Security",
      "Verifies a requested email address change.",
      "Email change requested",
      emailChangeVerificationEmail("new-email@example.com", "sample-email-change-token"),
    ),
    preview(
      "email-change-notification",
      "Email changed notice",
      "Security",
      "Notice sent to the previous email address.",
      "Email change confirmed",
      emailChangeNotificationEmail("old-email@example.com", "new-email@example.com"),
    ),
    preview(
      "email-change-confirmed",
      "Email update confirmed",
      "Security",
      "Confirmation sent to the new email address.",
      "New email verified",
      emailChangeConfirmedEmail("new-email@example.com"),
    ),
    preview(
      "new-device-login",
      "New device connected",
      "Security",
      "Security notice when a new desktop device is paired.",
      "Device pairing",
      newDeviceLoginEmail({
        ...SAMPLE_USER,
        deviceName: "Ada’s MacBook Pro",
        deviceOs: "macOS",
        loginTime: new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }),
      }),
    ),
    preview(
      "subscription-activated",
      "Subscription activated",
      "Billing",
      "Plan activation / checkout success.",
      "Payment verification",
      subscriptionActivatedEmail({
        ...SAMPLE_USER,
        planName: "Growth",
        billingCycle: "Monthly",
        credits: 2000,
        expiresAt: SAMPLE_DATES.subscriptionEndsAt,
        amountPaid: "$29",
      }),
    ),
    preview(
      "subscription-renewed",
      "Subscription renewed",
      "Billing",
      "Sent after successful renewal.",
      "Subscription renewal",
      subscriptionRenewedEmail({
        ...SAMPLE_USER,
        planName: "Growth",
        expiresAt: SAMPLE_DATES.subscriptionEndsAt,
        amountPaid: "$29",
      }),
    ),
    preview(
      "admin-managed-subscription",
      "Admin-managed subscription",
      "Billing",
      "Sent when an admin activates paid access manually.",
      "Admin subscription grant",
      adminManagedSubscriptionEmail({
        ...SAMPLE_USER,
        planName: "Growth",
        billingCycle: "Monthly",
        mode: "started",
        expiresAt: SAMPLE_DATES.subscriptionEndsAt,
        amountPaid: "NGN 25,000",
        paymentReference: "vc_sample_reference",
      }),
    ),
    preview(
      "subscription-cancelled",
      "Subscription cancelled",
      "Billing",
      "Cancellation confirmation.",
      "Subscription cancelled",
      subscriptionCancelledEmail({
        ...SAMPLE_USER,
        planName: "Growth",
        expiresAt: SAMPLE_DATES.subscriptionEndsAt,
      }),
    ),
    preview(
      "payment-failed",
      "Payment failed",
      "Billing",
      "Failed renewal/payment notice.",
      "Payment provider failure",
      paymentFailedEmail({ ...SAMPLE_USER, planName: "Growth" }),
    ),
    preview(
      "subscription-expiring-soon",
      "Subscription expiring soon",
      "Billing",
      "Warns a user before paid access expires.",
      "Lifecycle cron",
      subscriptionExpiringSoonEmail({
        ...SAMPLE_USER,
        planName: "Growth",
        expiresAt: daysFromNow(5),
        daysLeft: 5,
      }),
    ),
    preview(
      "payment-receipt",
      "Payment receipt",
      "Billing",
      "Receipt for successful payment.",
      "Payment verification / renewal",
      paymentReceiptEmail({
        ...SAMPLE_USER,
        planName: "Growth",
        amount: "$29",
        billingCycle: "Monthly",
        paidAt: SAMPLE_DATES.paidAt,
        receiptNumber: "MCE-2026-0001",
      }),
    ),
    preview(
      "plan-upgrade",
      "Plan upgrade",
      "Billing",
      "Sent when a user moves to a higher plan.",
      "Plan upgrade",
      planUpgradeEmail({
        ...SAMPLE_USER,
        fromPlan: "Basic",
        toPlan: "Growth",
        newFeatures: ["2,000 AI credits", "Live translation", "MultiView layouts", "Cloud sync"],
      }),
    ),
    preview(
      "temporary-plan-granted",
      "Temporary plan granted",
      "Admin",
      "Admin-granted temporary plan access.",
      "Admin temporary plan action",
      adminTemporaryPlanGrantedEmail({
        ...SAMPLE_USER,
        previousPlan: "Free",
        newPlan: "Growth",
        expiresAt: SAMPLE_DATES.temporaryAccessEndsAt,
        reason: "We hope this gives your church time to prepare for the Christmas service.",
      }),
    ),
    preview(
      "temporary-plan-ended",
      "Temporary plan ended",
      "Admin",
      "Sent when admin temporary access expires or is ended.",
      "Temporary access expiry",
      adminTemporaryPlanEndedEmail({
        ...SAMPLE_USER,
        endedPlan: "Growth",
        reason: "expired",
      }),
    ),
    preview(
      "ambassador-welcome",
      "Ambassador welcome",
      "Admin",
      "Welcome email for the ambassador program.",
      "Ambassador activation",
      withRecipient(ambassadorWelcomeEmail({
        name: SAMPLE_USER.userName,
        credits: 10000,
        expiresAt: new Date(SAMPLE_DATES.subscriptionEndsAt).toLocaleDateString("en-US"),
      })),
    ),
    preview(
      "trial-activated",
      "Trial activated",
      "Trial",
      "Sent when the Growth trial begins.",
      "Trial activation",
      trialActivatedEmail({ ...SAMPLE_USER, trialDays: 14, trialEndsAt: daysFromNow(14) }),
    ),
    preview(
      "trial-day-1",
      "Trial day 1 activation",
      "Trial",
      "First trial onboarding email.",
      "Lifecycle cron",
      trialDay1ActivationEmail({ ...SAMPLE_USER, trialDays: 13, trialEndsAt: daysFromNow(13) }),
    ),
    preview(
      "trial-day-3",
      "Trial day 3 feature discovery",
      "Trial",
      "Highlights Speech-to-Scripture.",
      "Lifecycle cron",
      trialDay3FeatureDiscoveryEmail({ ...SAMPLE_USER, trialDays: 11, trialEndsAt: daysFromNow(11) }),
    ),
    preview(
      "trial-day-5",
      "Trial day 5 feature driving",
      "Trial",
      "Highlights popular trial features.",
      "Lifecycle cron",
      trialDay5FeatureDrivingEmail({ ...SAMPLE_USER, trialDays: 9, trialEndsAt: daysFromNow(9) }),
    ),
    preview(
      "trial-ending-soon",
      "Trial ending soon",
      "Trial",
      "Warns before trial end.",
      "Lifecycle cron",
      trialEndingSoonEmail({ ...SAMPLE_USER, trialDays: 3, trialEndsAt: daysFromNow(3) }),
    ),
    preview(
      "trial-one-day-left",
      "Trial ends tomorrow",
      "Trial",
      "Final trial reminder.",
      "Lifecycle cron",
      trial1DayRemainingEmail({ ...SAMPLE_USER, trialDays: 1, trialEndsAt: daysFromNow(1) }),
    ),
    preview(
      "trial-expired",
      "Trial expired",
      "Trial",
      "Sent after trial access ends.",
      "Trial expired",
      trialExpiredEmail({ ...SAMPLE_USER, freeCredits: 25 }),
    ),
    preview(
      "re-engagement",
      "Re-engagement",
      "Trial",
      "Win-back offer after trial expiry.",
      "Lifecycle cron",
      reEngagementEmail({ ...SAMPLE_USER, unsubscribeUrl: `${PREVIEW_APP_URL}/unsubscribe?preview=1` }),
    ),
    offerPreview(
      "downgrade_winback",
      0,
      "offer-downgrade",
      "Ask former subscribers what changed and invite them back at half price for two months.",
      "After a paying church returns to Free",
    ),
    offerPreview(
      "post_trial_winback",
      0,
      "offer-price-cut",
      "Ask how the trial went and offer 50% off Basic for two months.",
      "Free trial ended and the church is still on Free, after a quiet week",
    ),
    offerPreview(
      "post_trial_winback",
      2,
      "offer-free-month",
      "The last step of the win-back ladder: a free month, only for people who barely used the app.",
      "About 60 days after the trial, if they stayed quiet and used the app on at most 2 days",
    ),
    offerPreview(
      "light_use_rescue",
      0,
      "offer-trial-extension",
      "Extra trial days for someone who tried the app once, then went quiet.",
      "Trial still running, one day of use, quiet for 5+ days",
    ),
    offerPreview(
      "post_trial_restart",
      0,
      "offer-second-chance",
      "The one-time second chance, sent months after the first ladder ended without a sale.",
      "120 days after the win-back ladder finished, still on Free",
    ),
    preview(
      "offer-free-period-ending",
      "Offer: free period ending soon",
      "Win-back offers",
      "Sent 2 days before a free Basic period ends, for offers that also carry a discount.",
      "Free period claimed, ends in 2 days",
      offerFreePeriodEndingEmail({
        toEmail: SAMPLE_USER.userEmail,
        name: SAMPLE_USER.userName,
        freeUntil: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        percentOff: 50,
        discountMonths: 2,
        ctaUrl: `${PREVIEW_APP_URL}/subscription/plans?promo=COMEBACK-R2&plan=basic&billing=monthly`,
        promoCode: "COMEBACK-R2",
        unsubscribeUrl: `${PREVIEW_APP_URL}/unsubscribe?preview=1`,
      }),
    ),
  ];

  return Promise.all(
    previews.map(async (item) => ({
      ...item,
      html: await renderEmailHtml(item.html, { recipient: item.to }),
    })),
  );
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const previews = await buildEmailPreviews();
  return NextResponse.json({
    previews,
    count: previews.length,
    generatedAt: new Date().toISOString(),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as { previewId?: string; toEmail?: string };
    const { previewId, toEmail } = body;

    if (!toEmail || typeof toEmail !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail.trim())) {
      return NextResponse.json({ error: "A valid recipient email is required" }, { status: 400 });
    }

    const previews = await buildEmailPreviews();
    const target = previews.find((p) => p.id === previewId);

    if (!target) {
      return NextResponse.json({ error: "Email preview template not found" }, { status: 404 });
    }

    const success = await sendEmail({
      to: toEmail.trim(),
      subject: `[TEST] ${target.subject}`,
      html: target.html,
    });

    if (!success) {
      return NextResponse.json({ error: "Failed to send test email" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `Test email "${target.name}" sent to ${toEmail}`,
      sentAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to send test email" },
      { status: 500 },
    );
  }
}
