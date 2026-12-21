/**
 * emailType.ts — a short tag for what kind of email was sent ("Welcome",
 * "Payment receipt", …). The email log stores this tag instead of the full
 * HTML body, so the log stays tiny.
 */

export interface EmailTypeInfo {
  type: string;
  label: string;
}

const LIFECYCLE_LABELS: Record<string, EmailTypeInfo> = {
  welcome: { type: "welcome", label: "Welcome" },
};

// First match wins, so keep the more specific rules at the top.
const RULES: Array<[RegExp, EmailTypeInfo]> = [
  [/sign-in code|verification code|login code/i, { type: "sign_in_code", label: "Sign-in code" }],
  [/reset your password/i, { type: "password_reset", label: "Password reset" }],
  [/set your password/i, { type: "set_password", label: "Set password" }],
  [/password has been changed/i, { type: "password_changed", label: "Password changed" }],
  [/verify your (new )?email|confirm your .*email/i, { type: "email_verification", label: "Email verification" }],
  [/email (has been updated|was changed)/i, { type: "email_changed", label: "Email changed" }],
  [/new device connected|connected devices reset|signed out/i, { type: "device_security", label: "Device / security" }],
  [/ambassador/i, { type: "ambassador", label: "Ambassador program" }],
  [/administrator access|account (deleted|restored|suspended)/i, { type: "account_notice", label: "Account notice" }],
  [/payment receipt/i, { type: "payment_receipt", label: "Payment receipt" }],
  [/couldn.t collect payment|payment failed/i, { type: "payment_failed", label: "Payment failed" }],
  [/subscription (has )?(renewed|is active|has been cancelled|has expired|expires|has )/i, { type: "subscription", label: "Subscription" }],
  [/welcome to .*!$|enjoy .* free|free basic period|temporary .* access/i, { type: "plan_change", label: "Plan change" }],
  [/bonus credits|a gift from our team|free day/i, { type: "credits_gift", label: "Credits / gift" }],
  [/trial/i, { type: "trial", label: "Trial" }],
  [/live (q&a|help)/i, { type: "live_session", label: "Live help session" }],
  [/welcome to makechurcheazy|setup starts here|first (bible )?verse|need a hand getting/i, { type: "welcome", label: "Welcome" }],
  [/first service|keep sunday|lyrics ready|church laptop|pastor says|did something get in the way|our mistake/i, { type: "lifecycle", label: "Lifecycle / tips" }],
  [/dev test|\[test\]/i, { type: "test", label: "Test email" }],
];

export function classifyEmail(subject: string | undefined, metadata?: Record<string, unknown>): EmailTypeInfo {
  const explicit = metadata?.emailType;
  if (typeof explicit === "string" && explicit.trim()) {
    const key = explicit.trim();
    return { type: key, label: key.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase()) };
  }
  const lifecycle = metadata?.lifecycle;
  if (typeof lifecycle === "string" && LIFECYCLE_LABELS[lifecycle]) return LIFECYCLE_LABELS[lifecycle];
  const text = subject || "";
  for (const [re, info] of RULES) if (re.test(text)) return info;
  return { type: "other", label: "Other" };
}
