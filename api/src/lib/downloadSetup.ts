import { createHash } from "node:crypto";
import type { Db } from "mongodb";
import { normalizeSignInEmail } from "./emailSignInCode";
import { buildUnsubscribeUrl } from "./emailUnsubscribe";
import { downloadThanksEmail, sendEmail, setupTutorialsEmail } from "./emailTemplates";

type SetupRecord = {
  _id: string;
  requestedAt: Date;
  sentAt?: Date;
  stoppedAt?: Date;
  claimedAt?: Date;
  completedAt?: Date;
};

export function setupRecords(db: Db) {
  return db.collection<SetupRecord>("download_setup");
}

function key(email: string) {
  return createHash("sha256").update(email).digest("hex");
}

const TITLES = /^(pastor|pst|rev|reverend|bishop|apostle|prophet|evangelist|deacon|deaconess|elder|minister|father|fr|sister|brother|dr|mr|mrs|ms|miss)\.?$/i;

/** First name for the greeting. A title keeps the name after it: "Pastor John Ojo" is "Pastor John". */
export function setupName(value: unknown) {
  if (typeof value !== "string" || !/^[\p{L}\p{M} .’'-]{1,60}$/u.test(value)) return "";
  const words = value.trim().split(/ +/);
  return words.slice(0, TITLES.test(words[0]) ? 2 : 1).join(" ");
}

export async function requestSetup(db: Db, email: string, name: string) {
  const records = setupRecords(db);
  const _id = key(email);
  const requestedAt = new Date();
  // A unique key makes concurrent requests across workers share the same cooldown.
  try {
    await records.updateOne(
      { _id, stoppedAt: { $exists: false }, requestedAt: { $lt: new Date(Date.now() - 900_000) } },
      { $set: { requestedAt } }, { upsert: true },
    );
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return true;
    throw error;
  }
  let sent = false;
  try {
    sent = await sendEmail(downloadThanksEmail({
      email, name, unsubscribeUrl: buildUnsubscribeUrl("setup-" + _id),
    }));
    if (sent) await records.updateOne({ _id }, { $set: { sentAt: new Date() } });
    return sent;
  } finally {
    if (!sent) await records.updateOne({ _id, requestedAt }, { $set: { requestedAt: new Date(0) } });
  }
}

/**
 * The "watch this next" email, once per person, to anyone who finishes onboarding with a confirmed
 * email. People who skipped the download form get it too, so the record is created here if needed.
 */
export async function sendSetupTutorials(db: Db, user: {
  email?: string; name?: string; emailVerified?: boolean;
  emailPreferences?: { marketing?: boolean; emailBounced?: boolean };
}) {
  const email = normalizeSignInEmail(user.email);
  if (!email || !user.emailVerified || user.emailPreferences?.marketing === false || user.emailPreferences?.emailBounced) return;
  const records = setupRecords(db);
  const _id = key(email);
  const claimedAt = new Date();
  // A new account is named after its email address until the person types a name: don't greet with that.
  const name = user.name?.trim().toLowerCase() === email.split("@")[0].toLowerCase() ? "" : setupName(user.name);
  try {
    const claim = await records.updateOne({
      _id, stoppedAt: { $exists: false }, completedAt: { $exists: false },
      $or: [{ claimedAt: { $exists: false } }, { claimedAt: { $lt: new Date(Date.now() - 600_000) } }],
    }, { $set: { claimedAt }, $setOnInsert: { requestedAt: new Date(0) } }, { upsert: true });
    if (!claim.modifiedCount && !claim.upsertedCount) return;
  } catch (error) {
    // The record exists but did not match: already sent, unsubscribed, or being sent right now.
    if ((error as { code?: number }).code === 11000) return;
    throw error;
  }
  try {
    const sent = await sendEmail(setupTutorialsEmail({
      email, name, unsubscribeUrl: buildUnsubscribeUrl("setup-" + _id),
    }));
    if (!sent) throw new Error("Tutorial email failed");
    await records.updateOne({ _id, claimedAt }, { $set: { completedAt: new Date() } });
  } finally {
    await records.updateOne({ _id, claimedAt }, { $unset: { claimedAt: "" } });
  }
}
