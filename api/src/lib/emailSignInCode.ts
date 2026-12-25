/**
 * emailSignInCode.ts — the 6-digit codes behind "Continue with email" in the desktop app.
 *
 * Each request gets its own random requestId, which only the asking computer knows. A code works
 * only together with that id, so nobody can guess against a code someone else asked for, and
 * asking for a code never cancels another person's. Limits are kept in the database per email
 * address (the in-memory limiter is per server and per network only).
 */

import crypto from "node:crypto";
import type { Db } from "mongodb";

export const SIGN_IN_CODES = "emailSignInCodes";
export const CODE_TTL_MS = 10 * 60_000;
export const MAX_CODE_ATTEMPTS = 5;
const DAY_MS = 24 * 60 * 60_000;
/** Codes one email address can be sent. */
export const SEND_LIMITS = [
  { windowMs: 15 * 60_000, max: 5 },
  { windowMs: DAY_MS, max: 20 },
] as const;

export interface SignInCodeRecord {
  requestId: string;
  email: string;
  codeHash: string;
  attempts: number;
  used: boolean;
  createdAt: Date;
  expiresAt: Date;
  /** Kept for a day so the send limits can count it, then removed by the TTL index. */
  purgeAt: Date;
}

/** Trimmed, lower-case address, or null when it is not a usable one. */
export function normalizeSignInEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;".]+$/.test(email) ? email : null;
}

function hashCode(requestId: string, code: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not configured");
  return crypto.createHmac("sha256", secret).update(`${requestId}:${code}`).digest("hex");
}

let indexesReady: Promise<unknown> | null = null;
function ensureIndexes(db: Db): Promise<unknown> {
  indexesReady ??= Promise.all([
    db.collection(SIGN_IN_CODES).createIndex({ requestId: 1 }, { unique: true }),
    db.collection(SIGN_IN_CODES).createIndex({ email: 1, createdAt: -1 }),
    db.collection(SIGN_IN_CODES).createIndex({ purgeAt: 1 }, { expireAfterSeconds: 0 }),
  ]).catch((error) => {
    indexesReady = null;
    throw error;
  });
  return indexesReady;
}

/** Make and store a new code. Returns null when this address has been sent too many. */
export async function createSignInCode(
  db: Db,
  email: string,
  now = new Date(),
): Promise<{ requestId: string; code: string } | null> {
  await ensureIndexes(db);
  const codes = db.collection<SignInCodeRecord>(SIGN_IN_CODES);
  for (const { windowMs, max } of SEND_LIMITS) {
    const sent = await codes.countDocuments({ email, createdAt: { $gte: new Date(now.getTime() - windowMs) } });
    if (sent >= max) return null;
  }
  const requestId = crypto.randomBytes(24).toString("base64url");
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  await codes.insertOne({
    requestId,
    email,
    codeHash: hashCode(requestId, code),
    attempts: 0,
    used: false,
    createdAt: now,
    expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    purgeAt: new Date(now.getTime() + DAY_MS),
  });
  return { requestId, code };
}

/**
 * Check a code. The attempt is counted before comparing, in one database step, so parallel
 * guesses cannot get past the limit. A right code stays usable until `consumeSignInCode`, which
 * lets an account with two-step sign-in send it again with the authenticator code.
 */
export async function checkSignInCode(
  db: Db,
  input: { requestId: string; email: string; code: string },
  now = new Date(),
): Promise<"ok" | "wrong" | "expired"> {
  const record = await db.collection<SignInCodeRecord>(SIGN_IN_CODES).findOneAndUpdate(
    {
      requestId: input.requestId,
      email: input.email,
      used: false,
      expiresAt: { $gt: now },
      attempts: { $lt: MAX_CODE_ATTEMPTS },
    },
    { $inc: { attempts: 1 } },
    { returnDocument: "after" },
  );
  if (!record) return "expired";
  const expected = Buffer.from(record.codeHash, "hex");
  const given = Buffer.from(hashCode(input.requestId, input.code), "hex");
  if (expected.length === given.length && crypto.timingSafeEqual(expected, given)) return "ok";
  return record.attempts >= MAX_CODE_ATTEMPTS ? "expired" : "wrong";
}

/** Use the code up. False when another request already used it. */
export async function consumeSignInCode(db: Db, requestId: string): Promise<boolean> {
  const result = await db.collection<SignInCodeRecord>(SIGN_IN_CODES).updateOne(
    { requestId, used: false },
    { $set: { used: true } },
  );
  return result.modifiedCount === 1;
}
