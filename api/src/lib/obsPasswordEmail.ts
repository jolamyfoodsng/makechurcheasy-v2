/**
 * obsPasswordEmail.ts — when OBS turns down someone's password, email them how to fix it.
 *
 * Every app version that reports problems sends the message it showed, so this works without an app
 * update. One email per person per 30 days, however often they retry, and none to people who
 * unsubscribed, never confirmed their address, or whose address bounces.
 */
import type { Db } from "mongodb";
import { setupName } from "./downloadSetup";
import { normalizeSignInEmail } from "./emailSignInCode";
import { obsPasswordHelpEmail, sendEmail } from "./emailTemplates";
import { buildUnsubscribeUrl } from "./emailUnsubscribe";

const REPEAT_MS = 30 * 24 * 60 * 60 * 1000;
/** The app sends problems it had offline later. By then the person has moved on. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const OBS_AREAS = new Set(["obs_connect", "obs_setup"]);

export interface ObsPasswordUser {
  id: string;
  email?: string;
  name?: string;
  emailVerified?: boolean;
  emailPreferences?: { marketing?: boolean; emailBounced?: boolean };
}

/** "OBS did not accept the password", "Authentication failed."... in any of the app's wordings. */
export function isObsPasswordProblem(event: string, props: Record<string, unknown>): boolean {
  return event === "app_problem"
    && OBS_AREAS.has(String(props.area))
    && typeof props.reason === "string"
    && /password|authenticat/i.test(props.reason);
}

/** Never throws: an email must not stop the event from being saved. Returns whether it was sent. */
export async function emailObsPasswordHelp(
  db: Db,
  user: ObsPasswordUser,
  event: string,
  props: Record<string, unknown>,
  at: Date,
  now = new Date(),
): Promise<boolean> {
  try {
    if (!isObsPasswordProblem(event, props) || now.getTime() - at.getTime() > MAX_AGE_MS) return false;
    const email = normalizeSignInEmail(user.email);
    if (!user.id || !email || !user.emailVerified) return false;
    if (user.emailPreferences?.marketing === false || user.emailPreferences?.emailBounced) return false;

    const sent = db.collection<{ _id: string; sentAt: Date }>("obs_password_emails");
    try {
      // The unique key makes two reports at the same moment send one email.
      const claim = await sent.updateOne(
        { _id: user.id, sentAt: { $lte: new Date(now.getTime() - REPEAT_MS) } },
        { $set: { sentAt: now } },
        { upsert: true },
      );
      if (!claim.modifiedCount && !claim.upsertedCount) return false;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return false;
      throw error;
    }

    // A new account is named after its email address until the person types a name: don't greet with that.
    const name = user.name?.trim().toLowerCase() === email.split("@")[0].toLowerCase() ? "" : setupName(user.name);
    let delivered = false;
    try {
      delivered = await sendEmail(obsPasswordHelpEmail({ email, name, unsubscribeUrl: buildUnsubscribeUrl(user.id) }));
    } finally {
      // Not delivered: the next refused password may try again.
      if (!delivered) await sent.deleteOne({ _id: user.id, sentAt: now });
    }
    return delivered;
  } catch (error) {
    console.warn("[obs-password-email] Not sent:", error instanceof Error ? error.message : error);
    return false;
  }
}
