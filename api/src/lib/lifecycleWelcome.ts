/**
 * lifecycleWelcome.ts: the welcome email, sent once, as soon as a person signs up.
 *
 * It is only marked as sent after the provider accepted it, so a failed send is retried by the
 * lifecycle cron (every 15 minutes) instead of being silently skipped. A short claim stops the
 * signup request and the cron from sending it twice at the same moment.
 */

import { DEFAULT_TRIAL_DAYS } from "@/lib/trialDuration";
import type { Db, ObjectId } from "mongodb";
import {
  sendEmail,
  welcomeEmail,
  activationRequiredWelcomeEmail,
} from "@/lib/emailTemplates";
import { getPlatformSettings } from "@/lib/platformSettings";

const CLAIM_MINUTES = 10;

export interface WelcomeRecipient {
  _id: ObjectId;
  email: string;
  name?: string | null;
  trial?: { endsAt?: string; durationDays?: number } | null;
  trialEndsAt?: string | null;
}

export async function sendWelcomeEmailOnce(
  db: Db,
  user: WelcomeRecipient,
  options: { variant?: "standard" | "activation_required"; trialDays?: number; trialEndsAt?: string } = {},
): Promise<"sent" | "skipped" | "failed"> {
  const settings = await getPlatformSettings();
  if (!settings.notifications.welcomeEmail || !user.email) return "skipped";

  const now = new Date();
  const staleClaim = new Date(now.getTime() - CLAIM_MINUTES * 60_000).toISOString();
  const claim = await db.collection("users").updateOne(
    {
      _id: user._id,
      "lifecycleEmails.welcomeDelivered": { $ne: true },
      $or: [
        { "lifecycleEmails.welcomeClaimedAt": { $exists: false } },
        { "lifecycleEmails.welcomeClaimedAt": { $lt: staleClaim } },
      ],
    },
    { $set: { "lifecycleEmails.welcomeClaimedAt": now.toISOString() } },
  );
  if (claim.modifiedCount === 0) return "skipped";

  const trialEndsAt = options.trialEndsAt ?? user.trial?.endsAt ?? user.trialEndsAt ?? undefined;
  const trialDays = options.trialDays ?? user.trial?.durationDays;
  const userName = user.name || "there";

  const email =
    options.variant === "activation_required"
      ? activationRequiredWelcomeEmail({
          userName,
          userEmail: user.email,
          trialDays: trialDays || DEFAULT_TRIAL_DAYS,
          custom: settings.notifications,
        })
      : welcomeEmail({
          userName,
          userEmail: user.email,
          trialDays,
          trialEndsAt,
          custom: settings.notifications,
        });

  const sent = await sendEmail({ ...email, metadata: { ...(email.metadata || {}), lifecycle: "welcome" } });
  if (!sent) {
    await db.collection("users").updateOne(
      { _id: user._id },
      { $unset: { "lifecycleEmails.welcomeClaimedAt": "" } },
    );
    return "failed";
  }

  await db.collection("users").updateOne(
    { _id: user._id },
    { $set: { "lifecycleEmails.welcomeDelivered": true, "lifecycleEmails.welcomeSent": true, "lifecycleEmails.welcomeSentAt": new Date().toISOString() } },
  );
  return "sent";
}
