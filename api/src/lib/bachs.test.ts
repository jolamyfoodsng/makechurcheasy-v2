import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "vitest";

import {
  BachsError,
  buildBachsCheckoutBody,
  createBachsCheckoutSession,
  evaluateBachsCheckout,
  formatBachsAmount,
  getBachsApiBase,
  getBachsCheckoutSession,
  getBachsReturnBaseUrl,
  isBachsCurrencySupported,
  meetsBachsMinimum,
  parseBachsSignatureV2,
  readBachsWebhookTarget,
  verifyBachsWebhookSignature,
} from "./bachs";

// Placeholder values only: never a real key.
const SANDBOX_KEY = "sk_sandbox_test_placeholder";
const WEBHOOK_SECRET = "test-webhook-secret";

function withEnv(values: Record<string, string | undefined>, run: () => Promise<void> | void) {
  const previous: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(values)) {
    previous[name] = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  const restore = () => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
  try {
    const result = run();
    if (result instanceof Promise) return result.finally(restore);
    restore();
    return result;
  } catch (error) {
    restore();
    throw error;
  }
}

function sign(secret: string, timestamp: number, body: string) {
  return crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`, "utf8").digest("hex");
}

const EXPECTED = { reference: "mce_bx_1_abc", amount: 29, currency: "USD", checkoutId: "chk_123" };

function completedSession(overrides: Record<string, unknown> = {}) {
  return {
    checkout_id: "chk_123",
    status: "completed",
    payment_status: "succeeded",
    amount: "29.00",
    currency: "USD",
    reference: "mce_bx_1_abc",
    charge: { payment_id: "pay_1", status: "succeeded", amount: "29.00", currency: "USD" },
    ...overrides,
  };
}

// ── Configuration ───────────────────────────────────────────────────────────

test("uses the sandbox API for sandbox keys and the live API otherwise", () => {
  withEnv({ BACHS_SECRET_KEY: SANDBOX_KEY, BACHS_API_BASE_URL: undefined }, () => {
    assert.equal(getBachsApiBase(), "https://sandbox-api.bachs.io");
  });
  withEnv({ BACHS_SECRET_KEY: "sk_live_placeholder", BACHS_API_BASE_URL: undefined }, () => {
    assert.equal(getBachsApiBase(), "https://api.bachs.io");
  });
  withEnv({ BACHS_SECRET_KEY: SANDBOX_KEY, BACHS_API_BASE_URL: "https://example.test/" }, () => {
    assert.equal(getBachsApiBase(), "https://example.test");
  });
});

test("supports USD and NGN by default and can be overridden", () => {
  withEnv({ BACHS_SUPPORTED_CURRENCIES: undefined }, () => {
    assert.equal(isBachsCurrencySupported("usd"), true);
    assert.equal(isBachsCurrencySupported("NGN"), true);
    assert.equal(isBachsCurrencySupported("GHS"), false);
  });
  withEnv({ BACHS_SUPPORTED_CURRENCIES: "USD, KES" }, () => {
    assert.equal(isBachsCurrencySupported("KES"), true);
    assert.equal(isBachsCurrencySupported("NGN"), false);
  });
});

test("formats amounts as major-unit decimal strings and applies minimums", () => {
  assert.equal(formatBachsAmount(29), "29.00");
  assert.equal(formatBachsAmount(2295.5), "2295.50");
  assert.equal(formatBachsAmount(19.999), "20.00");
  assert.throws(() => formatBachsAmount(0), BachsError);
  assert.equal(meetsBachsMinimum(1, "USD"), true);
  assert.equal(meetsBachsMinimum(0.5, "USD"), false);
  assert.equal(meetsBachsMinimum(99, "NGN"), false);
  assert.equal(meetsBachsMinimum(100, "NGN"), true);
});

// ── Checkout creation ───────────────────────────────────────────────────────

test("builds a fixed-price checkout body with string metadata", () => {
  const body = buildBachsCheckoutBody({
    amount: 29,
    currency: "usd",
    reference: "mce_bx_1_abc",
    email: "church@example.com",
    name: "Grace Church",
    successUrl: "https://app.example.com/billing/success?type=bachs&reference=mce_bx_1_abc",
    cancelUrl: "https://app.example.com/subscription/plans?payment=cancelled",
    expiresInMinutes: 60,
    metadata: { userId: "u1", plan: "growth", billingCycle: "monthly", trialDaysCarried: 3, empty: "", skipped: undefined },
  });
  assert.deepEqual(body, {
    pricing: { currency: "USD", amount: "29.00" },
    customer: { email: "church@example.com", name: "Grace Church" },
    reference: "mce_bx_1_abc",
    success_url: "https://app.example.com/billing/success?type=bachs&reference=mce_bx_1_abc",
    cancel_url: "https://app.example.com/subscription/plans?payment=cancelled",
    expires_in_minutes: 60,
    metadata: { userId: "u1", plan: "growth", billingCycle: "monthly", trialDaysCarried: "3" },
  });
});

test("creates a checkout session with the bearer key against the sandbox (mocked fetch)", async () => {
  await withEnv({ BACHS_SECRET_KEY: SANDBOX_KEY, BACHS_API_BASE_URL: undefined }, async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({
        checkout_id: "chk_123",
        checkout_url: "https://checkout.bachs.io/c/abc",
        status: "open",
      }), { status: 201 });
    }) as unknown as typeof fetch;

    const session = await createBachsCheckoutSession({
      amount: 29,
      currency: "USD",
      reference: "mce_bx_1_abc",
      email: "church@example.com",
      successUrl: "https://app.example.com/ok",
      cancelUrl: "https://app.example.com/cancel",
      metadata: {},
    }, fakeFetch);

    assert.equal(session.checkout_url, "https://checkout.bachs.io/c/abc");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://sandbox-api.bachs.io/v1/checkout-sessions");
    assert.equal(calls[0].init.method, "POST");
    assert.equal((calls[0].init.headers as Record<string, string>).Authorization, `Bearer ${SANDBOX_KEY}`);
    assert.equal(JSON.parse(String(calls[0].init.body)).pricing.amount, "29.00");
  });
});

test("surfaces Bachs validation errors and refuses to run without a key", async () => {
  await withEnv({ BACHS_SECRET_KEY: SANDBOX_KEY }, async () => {
    const fakeFetch = (async () => new Response(JSON.stringify({
      detail: "Invalid request parameters",
      error_code: "VALIDATION_ERROR",
      errors: [{ field: "amount", message: "Amount must be a positive decimal string" }],
    }), { status: 400 })) as unknown as typeof fetch;
    await assert.rejects(
      getBachsCheckoutSession("chk_123", fakeFetch),
      (error: unknown) =>
        error instanceof BachsError &&
        error.statusCode === 400 &&
        error.message.includes("Invalid request parameters") &&
        error.message.includes("amount: Amount must be a positive decimal string"),
    );
  });
  await withEnv({ BACHS_SECRET_KEY: undefined }, async () => {
    await assert.rejects(getBachsCheckoutSession("chk_123"), (error: unknown) => error instanceof BachsError && error.statusCode === 500);
  });
});

// ── Checkout verification ───────────────────────────────────────────────────

test("treats a completed, paid, matching checkout as paid", () => {
  assert.deepEqual(evaluateBachsCheckout(completedSession(), EXPECTED), { outcome: "paid", paymentId: "pay_1" });
});

test("keeps open checkouts pending, including after a failed attempt", () => {
  assert.equal(evaluateBachsCheckout(completedSession({ status: "open", payment_status: null, charge: null }), EXPECTED).outcome, "pending");
  assert.equal(evaluateBachsCheckout(completedSession({ status: "open", payment_status: "failed" }), EXPECTED).outcome, "pending");
  assert.equal(evaluateBachsCheckout(completedSession({ payment_status: "processing", charge: { status: "processing" } }), EXPECTED).outcome, "pending");
});

test("fails expired and cancelled checkouts", () => {
  assert.equal(evaluateBachsCheckout(completedSession({ status: "expired" }), EXPECTED).outcome, "failed");
  assert.equal(evaluateBachsCheckout(completedSession({ status: "cancelled" }), EXPECTED).outcome, "failed");
});

test("rejects reference, amount, currency, checkout and underpayment mismatches", () => {
  const reasons = [
    evaluateBachsCheckout(completedSession({ reference: "someone_else" }), EXPECTED),
    evaluateBachsCheckout(completedSession({ amount: "1.00" }), EXPECTED),
    evaluateBachsCheckout(completedSession({ currency: "NGN" }), EXPECTED),
    evaluateBachsCheckout(completedSession({ checkout_id: "chk_other" }), EXPECTED),
    evaluateBachsCheckout(completedSession({ charge: { status: "succeeded", amount: "10.00", currency: "USD" } }), EXPECTED),
    evaluateBachsCheckout(completedSession({ payment_status: null, charge: { status: "underpaid" } }), EXPECTED),
  ];
  for (const verdict of reasons) assert.equal(verdict.outcome, "failed");
});

test("accepts a charge taken in another billing currency", () => {
  const verdict = evaluateBachsCheckout(
    completedSession({ charge: { payment_id: "pay_2", status: "succeeded", amount: "45000.00", currency: "NGN" } }),
    EXPECTED,
  );
  assert.deepEqual(verdict, { outcome: "paid", paymentId: "pay_2" });
});

// ── Webhook signatures ──────────────────────────────────────────────────────

test("parses V2 signature headers with several v1 values", () => {
  assert.deepEqual(parseBachsSignatureV2("t=1700000000,v1=ABC,v1=def"), {
    timestamp: "1700000000",
    signatures: ["abc", "def"],
  });
});

test("accepts a valid V2 signature and one valid value during secret rotation", () => {
  const body = JSON.stringify({ id: "evt_1", type: "checkout.completed", data: { checkout_id: "chk_123" } });
  const now = 1_700_000_000;
  const good = sign(WEBHOOK_SECRET, now, body);
  assert.equal(verifyBachsWebhookSignature({ rawBody: body, signatureV2: `t=${now},v1=${good}`, secret: WEBHOOK_SECRET, nowSeconds: now }), true);
  assert.equal(
    verifyBachsWebhookSignature({ rawBody: body, signatureV2: `t=${now},v1=${"0".repeat(64)},v1=${good}`, secret: WEBHOOK_SECRET, nowSeconds: now + 10 }),
    true,
  );
});

test("accepts the legacy signature + timestamp headers", () => {
  const body = "{\"id\":\"evt_2\"}";
  const now = 1_700_000_000;
  assert.equal(
    verifyBachsWebhookSignature({ rawBody: body, signature: sign(WEBHOOK_SECRET, now, body), timestamp: String(now), secret: WEBHOOK_SECRET, nowSeconds: now }),
    true,
  );
});

test("rejects tampered bodies, wrong secrets, stale timestamps and unsigned requests", () => {
  const body = "{\"id\":\"evt_3\"}";
  const now = 1_700_000_000;
  const good = sign(WEBHOOK_SECRET, now, body);
  const header = `t=${now},v1=${good}`;
  assert.equal(verifyBachsWebhookSignature({ rawBody: `${body} `, signatureV2: header, secret: WEBHOOK_SECRET, nowSeconds: now }), false);
  assert.equal(verifyBachsWebhookSignature({ rawBody: body, signatureV2: header, secret: "other-secret", nowSeconds: now }), false);
  assert.equal(verifyBachsWebhookSignature({ rawBody: body, signatureV2: header, secret: WEBHOOK_SECRET, nowSeconds: now + 301 }), false);
  assert.equal(verifyBachsWebhookSignature({ rawBody: body, secret: WEBHOOK_SECRET, nowSeconds: now }), false);
  assert.equal(verifyBachsWebhookSignature({ rawBody: body, signatureV2: header, secret: "", nowSeconds: now }), false);
  withEnv({ BACHS_WEBHOOK_SECRET: undefined }, () => {
    assert.equal(verifyBachsWebhookSignature({ rawBody: body, signatureV2: header, nowSeconds: now }), false);
  });
});

test("only checkout-settling events are acted on", () => {
  assert.deepEqual(
    readBachsWebhookTarget({ id: "evt_1", type: "checkout.completed", data: { checkout_id: "chk_1", reference: "mce_bx_1" } }),
    { eventId: "evt_1", type: "checkout.completed", settles: true, checkoutId: "chk_1", reference: "mce_bx_1" },
  );
  assert.equal(readBachsWebhookTarget({ type: "collection.succeeded", data: {} }).settles, true);
  assert.equal(readBachsWebhookTarget({ type: "checkout.expired", data: {} }).settles, true);
  assert.equal(readBachsWebhookTarget({ type: "collection.failed", data: {} }).settles, false);
  assert.equal(readBachsWebhookTarget({ type: "payout.paid", data: {} }).settles, false);
  assert.equal(readBachsWebhookTarget({}).settles, false);
});

test("return URL: localhost falls back to the public site; a public app URL or override is kept", () =>
  withEnv({ BACHS_RETURN_BASE_URL: undefined }, () => {
    assert.equal(getBachsReturnBaseUrl("http://localhost:4000"), "https://makechurcheazy.com");
    assert.equal(getBachsReturnBaseUrl("http://127.0.0.1:4000/"), "https://makechurcheazy.com");
    assert.equal(getBachsReturnBaseUrl(""), "https://makechurcheazy.com");
    assert.equal(getBachsReturnBaseUrl("https://staging.makechurcheazy.com/"), "https://staging.makechurcheazy.com");
    withEnv({ BACHS_RETURN_BASE_URL: "https://preview.example.test/" }, () => {
      assert.equal(getBachsReturnBaseUrl("http://localhost:4000"), "https://preview.example.test");
    });
  }));
