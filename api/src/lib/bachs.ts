import crypto from "node:crypto";

/**
 * Bachs.io hosted checkout (https://docs.bachs.io).
 *
 * Like the other hosted providers, every plan purchase or renewal is a single
 * checkout session priced in major units ("29.00"). Access is granted only
 * after the session is re-read from Bachs and its reference, amount and
 * currency match the stored intent.
 *
 * Sandbox keys (sk_sandbox_…) only work on https://sandbox-api.bachs.io and
 * live keys (sk_live_…) only on https://api.bachs.io, so the base URL follows
 * the key unless BACHS_API_BASE_URL overrides it.
 */

const LIVE_API_BASE = "https://api.bachs.io";
const SANDBOX_API_BASE = "https://sandbox-api.bachs.io";
/** Card checkout in USD and card / bank transfer in NGN. Override with BACHS_SUPPORTED_CURRENCIES. */
const DEFAULT_SUPPORTED_CURRENCIES = ["USD", "NGN"];
/** Bachs's documented minimum fixed amount per currency. */
const MINIMUM_AMOUNTS: Record<string, number> = { USD: 1, NGN: 100 };
/** Bachs's own examples reject webhooks signed more than five minutes ago. */
export const BACHS_WEBHOOK_TOLERANCE_SECONDS = 300;

export class BachsError extends Error {
  constructor(message: string, public statusCode = 502) {
    super(message);
    this.name = "BachsError";
  }
}

export type BachsCheckoutStatus = "open" | "completed" | "expired" | "cancelled";

export interface BachsCheckoutSession {
  checkout_id?: string;
  checkout_url?: string;
  status?: string;
  payment_status?: string | null;
  amount?: string | number | null;
  currency?: string | null;
  reference?: string | null;
  charge?: {
    payment_id?: string;
    id?: string;
    status?: string;
    amount?: string | number | null;
    currency?: string | null;
  } | null;
  payment_method?: string | null;
  metadata?: Record<string, unknown> | null;
  expires_at?: string;
  completed_at?: string | null;
  [key: string]: unknown;
}

function env(...names: string[]) {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return "";
}

export function getBachsSecretKey() {
  return env("BACHS_SECRET_KEY");
}

export function getBachsWebhookSecret() {
  return env("BACHS_WEBHOOK_SECRET");
}

export function isBachsConfigured() {
  return Boolean(getBachsSecretKey());
}

export function isBachsSandboxKey(secretKey = getBachsSecretKey()) {
  return secretKey.startsWith("sk_sandbox_");
}

const PUBLIC_RETURN_BASE = "https://makechurcheazy.com";

function isLocalHost(url: string) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost");
  } catch {
    return true;
  }
}

/**
 * Where Bachs.io sends the payer back to. Bachs refuses localhost URLs, so a
 * local app URL falls back to the public site (or BACHS_RETURN_BASE_URL).
 */
export function getBachsReturnBaseUrl(appUrl = env("NEXT_PUBLIC_APP_URL")) {
  const override = env("BACHS_RETURN_BASE_URL");
  if (override) return override.replace(/\/$/, "");
  const base = (appUrl || "").trim().replace(/\/$/, "");
  return base && !isLocalHost(base) ? base : PUBLIC_RETURN_BASE;
}

export function getBachsApiBase() {
  const override = env("BACHS_API_BASE_URL");
  if (override) return override.replace(/\/$/, "");
  return isBachsSandboxKey() ? SANDBOX_API_BASE : LIVE_API_BASE;
}

export function getBachsSupportedCurrencies(): Set<string> {
  const configured = env("BACHS_SUPPORTED_CURRENCIES");
  const list = configured
    ? configured.split(/[\s,]+/).map((value) => value.trim().toUpperCase()).filter(Boolean)
    : DEFAULT_SUPPORTED_CURRENCIES;
  return new Set(list);
}

export function isBachsCurrencySupported(currency: string) {
  return getBachsSupportedCurrencies().has(String(currency || "").trim().toUpperCase());
}

/** Bachs takes decimal strings in major units, never minor units. */
export function formatBachsAmount(amount: number) {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new BachsError("Bachs.io needs a positive amount", 400);
  }
  return (Math.round((amount + Number.EPSILON) * 100) / 100).toFixed(2);
}

export function meetsBachsMinimum(amount: number, currency: string) {
  const minimum = MINIMUM_AMOUNTS[String(currency || "").trim().toUpperCase()] ?? 0;
  return Number.isFinite(amount) && amount >= minimum;
}

async function parseResponse(response: Response): Promise<Record<string, unknown>> {
  const raw = await response.text();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
  } catch {
    return { detail: raw.slice(0, 500) };
  }
}

function errorMessage(data: Record<string, unknown>, status: number) {
  const fieldErrors = Array.isArray(data.errors)
    ? (data.errors as Array<Record<string, unknown>>)
      .map((item) => [item.field, item.message].filter(Boolean).join(": "))
      .filter(Boolean)
    : [];
  const detail = String(data.detail || data.message || data.error || "").trim();
  const base = detail || `Bachs.io request failed (${status})`;
  return fieldErrors.length ? `${base} (${fieldErrors.join("; ")})` : base;
}

async function bachsRequest<T extends Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const secretKey = getBachsSecretKey();
  if (!secretKey) throw new BachsError("Bachs.io is not configured", 500);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetchImpl(`${getBachsApiBase()}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
    const data = await parseResponse(response);
    if (!response.ok) {
      throw new BachsError(
        errorMessage(data, response.status),
        response.status >= 400 && response.status < 500 ? response.status : 502,
      );
    }
    return data as T;
  } catch (error) {
    if (error instanceof BachsError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new BachsError("Bachs.io request timed out", 504);
    }
    throw new BachsError("Could not reach Bachs.io", 502);
  } finally {
    clearTimeout(timeout);
  }
}

export interface CreateBachsCheckoutInput {
  amount: number;
  currency: string;
  reference: string;
  email: string;
  name?: string;
  successUrl: string;
  cancelUrl: string;
  expiresInMinutes?: number;
  /** Sent as strings: Bachs returns metadata on the session and in webhooks. */
  metadata: Record<string, string | number | boolean | null | undefined>;
}

export function buildBachsCheckoutBody(input: CreateBachsCheckoutInput) {
  const currency = input.currency.trim().toUpperCase();
  const metadata: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.metadata)) {
    if (value === undefined || value === null || value === "") continue;
    metadata[key] = String(value);
  }
  return {
    pricing: {
      currency,
      amount: formatBachsAmount(input.amount),
    },
    customer: {
      email: input.email,
      ...(input.name ? { name: input.name } : {}),
    },
    reference: input.reference,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    expires_in_minutes: Math.min(1440, Math.max(1, Math.round(input.expiresInMinutes ?? 60))),
    metadata,
  };
}

export async function createBachsCheckoutSession(input: CreateBachsCheckoutInput, fetchImpl?: typeof fetch) {
  return bachsRequest<BachsCheckoutSession>("/v1/checkout-sessions", {
    method: "POST",
    body: JSON.stringify(buildBachsCheckoutBody(input)),
  }, fetchImpl);
}

export async function getBachsCheckoutSession(checkoutId: string, fetchImpl?: typeof fetch) {
  const normalizedId = String(checkoutId || "").trim();
  if (!normalizedId || normalizedId.length > 120) {
    throw new BachsError("Bachs.io checkout ID is required", 400);
  }
  return bachsRequest<BachsCheckoutSession>(
    `/v1/checkout-sessions/${encodeURIComponent(normalizedId)}`,
    { method: "GET" },
    fetchImpl,
  );
}

// ── Checkout verification ───────────────────────────────────────────────────

const PAID_PAYMENT_STATUSES = new Set(["succeeded", "paid", "accepted", "overpaid"]);

export type BachsCheckoutVerdict =
  | { outcome: "paid"; paymentId: string | null }
  | { outcome: "pending"; reason: string }
  | { outcome: "failed"; reason: string };

function sameMoney(actual: unknown, expected: unknown) {
  const a = Number(actual);
  const e = Number(expected);
  return Number.isFinite(a) && Number.isFinite(e) && Math.round(a * 100) === Math.round(e * 100);
}

function sameCurrency(actual: unknown, expected: unknown) {
  return String(actual || "").trim().toUpperCase() === String(expected || "").trim().toUpperCase();
}

/**
 * Decide what a checkout session read back from Bachs means for a stored
 * intent. Never trust a webhook body or the redirect: only this.
 */
export function evaluateBachsCheckout(
  session: BachsCheckoutSession,
  expected: { reference: string; amount: number; currency: string; checkoutId?: string | null },
): BachsCheckoutVerdict {
  const status = String(session.status || "").trim().toLowerCase();
  if (status === "expired" || status === "cancelled" || status === "canceled") {
    return { outcome: "failed", reason: `Bachs.io checkout ${status}.` };
  }
  if (status !== "completed") {
    return { outcome: "pending", reason: "Waiting for Bachs.io to confirm the payment." };
  }

  if (expected.checkoutId && session.checkout_id && session.checkout_id !== expected.checkoutId) {
    return { outcome: "failed", reason: "Payment checkout could not be verified." };
  }
  if (String(session.reference || "").trim() !== expected.reference) {
    return { outcome: "failed", reason: "Payment reference could not be verified." };
  }

  const paymentStatus = String(session.payment_status || "").trim().toLowerCase();
  const chargeStatus = String(session.charge?.status || "").trim().toLowerCase();
  if (!PAID_PAYMENT_STATUSES.has(paymentStatus) && !PAID_PAYMENT_STATUSES.has(chargeStatus)) {
    if (paymentStatus === "failed" || chargeStatus === "failed" || chargeStatus === "underpaid") {
      return { outcome: "failed", reason: `Bachs.io payment ${chargeStatus || paymentStatus}.` };
    }
    return { outcome: "pending", reason: "Bachs.io is still confirming the payment." };
  }

  if (!sameMoney(session.amount, expected.amount)) {
    return { outcome: "failed", reason: "Payment amount mismatch." };
  }
  if (!sameCurrency(session.currency, expected.currency)) {
    return { outcome: "failed", reason: "Payment currency mismatch." };
  }
  // The customer may pay in another billing currency; only compare the charge
  // when it was taken in the checkout's own currency.
  const charge = session.charge;
  if (
    charge?.amount != null &&
    sameCurrency(charge.currency, expected.currency) &&
    Number(charge.amount) + 0.005 < Number(expected.amount)
  ) {
    return { outcome: "failed", reason: "Payment amount mismatch." };
  }

  return { outcome: "paid", paymentId: String(charge?.payment_id || charge?.id || "").trim() || null };
}

// ── Webhook signatures ──────────────────────────────────────────────────────

function hmacHex(secret: string, timestamp: string, rawBody: string) {
  return crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest("hex");
}

function timingSafeEqualHex(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

/** Parse `t=1700000000,v1=abc,v1=def` (several v1 values during secret rotation). */
export function parseBachsSignatureV2(header: string) {
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === "t") timestamp = value;
    if (key === "v1" && value) signatures.push(value.toLowerCase());
  }
  return { timestamp, signatures };
}

/**
 * Bachs signs `"{timestamp}.{raw body}"` with HMAC-SHA256 (hex) using the
 * endpoint's signing secret. Prefer `X-Bachs-Signature-V2`
 * (`t=…,v1=…`), fall back to `X-Bachs-Signature` + `X-Bachs-Timestamp`, and
 * never accept an unsigned or stale notification.
 */
export function verifyBachsWebhookSignature(input: {
  rawBody: string;
  signatureV2?: string | null;
  signature?: string | null;
  timestamp?: string | null;
  secret?: string;
  nowSeconds?: number;
  toleranceSeconds?: number;
}) {
  const secret = input.secret ?? getBachsWebhookSecret();
  if (!secret) return false;

  let timestamp = "";
  let signatures: string[] = [];
  const v2 = input.signatureV2?.trim();
  if (v2) {
    ({ timestamp, signatures } = parseBachsSignatureV2(v2));
  } else if (input.signature?.trim()) {
    timestamp = String(input.timestamp || "").trim();
    signatures = [input.signature.trim().toLowerCase()];
  }
  if (!/^\d{1,12}$/.test(timestamp) || signatures.length === 0) return false;

  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = input.toleranceSeconds ?? BACHS_WEBHOOK_TOLERANCE_SECONDS;
  if (Math.abs(now - Number(timestamp)) > tolerance) return false;

  const expected = hmacHex(secret, timestamp, input.rawBody);
  return signatures.some((signature) => timingSafeEqualHex(expected, signature));
}

// ── Webhook events ──────────────────────────────────────────────────────────

/**
 * Events that can change a checkout's outcome. `collection.failed` is left
 * out on purpose: Bachs keeps the checkout open so the customer can retry,
 * and `checkout.expired` reports when it was never paid.
 */
const SETTLING_EVENTS = new Set(["checkout.completed", "checkout.expired", "collection.succeeded"]);

export interface BachsWebhookTarget {
  eventId: string;
  type: string;
  /** False for events that do not settle a plan checkout. */
  settles: boolean;
  checkoutId: string;
  reference: string;
}

export function readBachsWebhookTarget(payload: Record<string, any>): BachsWebhookTarget {
  const data = payload?.data && typeof payload.data === "object" ? payload.data as Record<string, any> : {};
  const type = String(payload?.type || "").trim();
  return {
    eventId: String(payload?.id || "").trim(),
    type,
    settles: SETTLING_EVENTS.has(type),
    checkoutId: String(data.checkout_id || "").trim(),
    reference: String(data.reference || "").trim(),
  };
}
