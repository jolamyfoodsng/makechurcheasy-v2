import * as OTPAuth from "otpauth";
import type { Db } from "mongodb";

function plain(code: string): string {
  return code.replace(/[\s-]/g, "").toUpperCase();
}

/** Check an authenticator or recovery code. A recovery code works once and is removed when used. */
export async function verifyTwoFactorCode(db: Db, user: Record<string, any>, value: string): Promise<boolean> {
  const token = plain(value);
  if (!token) return false;
  const totp = new OTPAuth.TOTP({
    issuer: "MakeChurchEazy",
    label: user.email || "user",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(user.twoFactorSecret),
  });
  if (totp.validate({ token, window: 1 }) !== null) return true;

  const stored = Array.isArray(user.twoFactorRecoveryCodes)
    ? user.twoFactorRecoveryCodes.find((code: string) => plain(code) === token)
    : undefined;
  if (stored === undefined) return false;
  const removed = await db.collection("users").updateOne(
    { _id: user._id, twoFactorRecoveryCodes: stored },
    { $pull: { twoFactorRecoveryCodes: stored } as any },
  );
  return removed.modifiedCount === 1;
}
