import assert from "node:assert/strict";
import { test } from "vitest";

import type { BachsCheckoutSession } from "./bachs";
import {
  settleBachsIntent,
  type BachsIntent,
  type BachsIntentStatus,
  type BachsSettlementDeps,
} from "./bachsSettlement";

function intent(overrides: Partial<BachsIntent> = {}): BachsIntent {
  return {
    _id: "mce_bx_1_abc",
    reference: "mce_bx_1_abc",
    userId: "user-1",
    email: "church@example.com",
    expectedAmount: 29,
    expectedCurrency: "USD",
    providerCheckoutId: "chk_123",
    metadata: { plan: "growth", billingCycle: "monthly" },
    status: "PENDING",
    ...overrides,
  };
}

function session(overrides: Partial<BachsCheckoutSession> = {}): BachsCheckoutSession {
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

/** In-memory intent store that behaves like the guarded Mongo updates. */
function harness(start: BachsIntent, checkout: BachsCheckoutSession | (() => Promise<BachsCheckoutSession>)) {
  const rows = new Map<string, BachsIntent>([[start._id, { ...start }]]);
  const completions: Array<Record<string, unknown>> = [];
  const failures: string[] = [];
  let failNextCompletion = false;
  const deps: BachsSettlementDeps = {
    store: {
      async transition(id, fromStatuses: BachsIntentStatus[], set) {
        const row = rows.get(id);
        if (!row || !fromStatuses.includes(row.status)) return false;
        rows.set(id, { ...row, ...set } as BachsIntent);
        return true;
      },
      async findById(id) {
        return rows.get(id) ?? null;
      },
    },
    getCheckoutSession: async () => (typeof checkout === "function" ? checkout() : checkout),
    completePayment: async (input) => {
      if (failNextCompletion) {
        failNextCompletion = false;
        throw new Error("database unavailable");
      }
      completions.push(input);
      return { success: true, plan: "growth", reference: input.providerReference };
    },
    reportFailure: (_intent, reason) => failures.push(reason),
    now: () => new Date("2026-12-12T12:00:00.000Z"),
  };
  return {
    deps,
    rows,
    completions,
    failures,
    failCompletionOnce: () => { failNextCompletion = true; },
  };
}

test("grants the plan once for a completed, matching checkout", async () => {
  const h = harness(intent(), session());
  const first = await settleBachsIntent(intent(), h.deps);
  assert.equal(first.status, "SUCCESSFUL");
  assert.equal(h.completions.length, 1);
  assert.deepEqual(h.completions[0], {
    providerReference: "mce_bx_1_abc",
    userId: "user-1",
    email: "church@example.com",
    amount: 29,
    currency: "USD",
    metadata: { plan: "growth", billingCycle: "monthly" },
  });
  const stored = h.rows.get("mce_bx_1_abc")!;
  assert.equal(stored.status, "SUCCESSFUL");
  assert.equal(stored.providerPaymentId, "pay_1");

  // A duplicate webhook or a second status poll reads the stored result.
  const second = await settleBachsIntent(stored, h.deps);
  assert.equal(second.status, "SUCCESSFUL");
  assert.equal(h.completions.length, 1);
});

test("a stale copy of the intent cannot grant the plan twice", async () => {
  const h = harness(intent(), session());
  await settleBachsIntent(intent(), h.deps);
  // The webhook loaded the intent before the status check finished.
  const raced = await settleBachsIntent(intent(), h.deps);
  assert.equal(raced.status, "SUCCESSFUL");
  assert.equal(h.completions.length, 1);
});

test("stays pending while the checkout is open", async () => {
  const h = harness(intent(), session({ status: "open", payment_status: null, charge: null }));
  const result = await settleBachsIntent(intent(), h.deps);
  assert.equal(result.status, "PENDING");
  assert.equal(h.rows.get("mce_bx_1_abc")!.status, "PENDING");
  assert.equal(h.completions.length, 0);
});

test("marks expired checkouts failed and reports it once", async () => {
  const h = harness(intent(), session({ status: "expired", payment_status: null, charge: null }));
  const result = await settleBachsIntent(intent(), h.deps);
  assert.equal(result.status, "FAILED");
  assert.equal(h.rows.get("mce_bx_1_abc")!.status, "FAILED");
  assert.deepEqual(h.failures, ["Bachs.io checkout expired."]);
  await settleBachsIntent(intent(), h.deps);
  assert.equal(h.failures.length, 1);
});

test("never grants a checkout whose amount does not match the intent", async () => {
  const h = harness(intent(), session({ amount: "1.00" }));
  const result = await settleBachsIntent(intent(), h.deps);
  assert.deepEqual(result, { status: "FAILED", reason: "Payment amount mismatch." });
  assert.equal(h.completions.length, 0);
});

test("waits when the intent has no checkout yet and does not call Bachs", async () => {
  let called = false;
  const h = harness(intent({ providerCheckoutId: null, status: "CREATING" }), async () => {
    called = true;
    return session();
  });
  const result = await settleBachsIntent(intent({ providerCheckoutId: null, status: "CREATING" }), h.deps);
  assert.equal(result.status, "PENDING");
  assert.equal(called, false);
});

test("releases the claim when provisioning fails so a retry can finish it", async () => {
  const h = harness(intent(), session());
  h.failCompletionOnce();
  await assert.rejects(settleBachsIntent(intent(), h.deps), /database unavailable/);
  assert.equal(h.rows.get("mce_bx_1_abc")!.status, "PENDING");

  const retry = await settleBachsIntent(h.rows.get("mce_bx_1_abc")!, h.deps);
  assert.equal(retry.status, "SUCCESSFUL");
  assert.equal(h.completions.length, 1);
});
