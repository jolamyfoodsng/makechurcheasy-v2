import { describe, expect, it } from "vitest";
import type { FlutterwaveTransaction } from "./flutterwave";
import {
  evaluateFlutterwaveTransaction,
  settleFlutterwaveIntent,
  settleOpenFlutterwaveIntents,
  type FlutterwaveIntent,
  type FlutterwaveSettlementDeps,
} from "./flutterwaveSettlement";

const REF = "mce_fw_1_abc";

function intent(overrides: Partial<FlutterwaveIntent> = {}): FlutterwaveIntent {
  return {
    _id: REF,
    reference: REF,
    userId: "user-1",
    email: "church@example.com",
    expectedTxRef: REF,
    expectedAmount: 15000,
    expectedCurrency: "UGX",
    metadata: { plan: "basic", billingCycle: "monthly" },
    status: "PENDING",
    createdAt: "2026-12-29T01:47:00.000Z",
    expiresAt: "2026-12-29T02:17:00.000Z",
    ...overrides,
  };
}

/** The customer paid 15,750 with fees; Flutterwave reports our 15,000 as `amount`. */
function paid(data: Record<string, unknown> = {}): FlutterwaveTransaction {
  return {
    status: "success",
    data: { id: 99, tx_ref: REF, status: "successful", amount: 15000, charged_amount: 15750, currency: "UGX", ...data },
  };
}

function harness(start: FlutterwaveIntent, options: {
  byReference?: FlutterwaveTransaction | null | Error;
  byId?: FlutterwaveTransaction | null;
  admin?: boolean;
  failCompletion?: boolean;
} = {}) {
  const rows = new Map([[start._id, { ...start }]]);
  const completions: any[] = [];
  const failures: string[] = [];
  let receipts = 0;
  let failCompletion = options.failCompletion;
  const deps: FlutterwaveSettlementDeps = {
    store: {
      async transition(id, from, set) {
        const row = rows.get(id);
        if (!row || !from.includes(row.status)) return false;
        rows.set(id, { ...row, ...set } as FlutterwaveIntent);
        return true;
      },
      async findById(id) { return rows.get(id) ?? null; },
    },
    getTransactionById: async () => options.byId ?? null,
    getTransactionByReference: async () => {
      if (options.byReference instanceof Error) throw options.byReference;
      return options.byReference ?? null;
    },
    completePayment: async (input) => {
      if (failCompletion) { failCompletion = false; throw new Error("database unavailable"); }
      completions.push(input);
      return { success: true, plan: "basic" };
    },
    activatedByAdmin: async () => Boolean(options.admin),
    onAlreadyActivated: () => { receipts += 1; },
    reportFailure: (_intent, reason) => { failures.push(reason); },
    now: () => new Date("2026-12-29T04:00:00.000Z"),
  };
  return { deps, completions, failures, receipts: () => receipts, row: () => rows.get(REF)! };
}

describe("settleFlutterwaveIntent", () => {
  it("activates a church that paid and never came back, even after the session expired", async () => {
    const h = harness(intent(), { byReference: paid() });
    expect((await settleFlutterwaveIntent(intent(), h.deps)).status).toBe("SUCCESSFUL");
    expect(h.completions).toEqual([expect.objectContaining({ providerReference: REF, userId: "user-1", amount: 15000, currency: "UGX" })]);
    expect(h.row().status).toBe("SUCCESSFUL");
  });

  it("does not call a late but paid return expired", async () => {
    const h = harness(intent(), { byReference: paid() });
    expect((await settleFlutterwaveIntent(intent(), h.deps, { closeWhenExpired: true })).status).toBe("SUCCESSFUL");
  });

  it("grants once when the webhook, return page and scheduled check overlap", async () => {
    const h = harness(intent(), { byReference: paid(), byId: paid() });
    await Promise.all([
      settleFlutterwaveIntent(intent(), h.deps, { transactionId: "99" }),
      settleFlutterwaveIntent(intent(), h.deps, { closeWhenExpired: true }),
      settleFlutterwaveIntent(intent(), h.deps),
    ]);
    await settleFlutterwaveIntent(h.row(), h.deps);
    expect(h.completions).toHaveLength(1);
  });

  it("recovers a payment that was marked failed before the money arrived", async () => {
    const failed = intent({ status: "FAILED", failureReason: "Payment session expired." });
    const h = harness(failed, { byReference: paid() });
    expect((await settleFlutterwaveIntent(failed, h.deps)).status).toBe("SUCCESSFUL");
    expect(h.completions).toHaveLength(1);
  });

  it("ignores another payment's transaction ID", async () => {
    const h = harness(intent(), { byId: paid({ tx_ref: "someone_else" }) });
    expect((await settleFlutterwaveIntent(intent(), h.deps, { transactionId: "5" })).status).toBe("PENDING");
    expect(h.completions).toHaveLength(0);
  });

  it("never grants on the return link's word alone", async () => {
    const h = harness(intent());
    expect((await settleFlutterwaveIntent(intent(), h.deps, { returnStatus: "successful" })).status).toBe("PENDING");
    expect(h.completions).toHaveLength(0);
  });

  it.each([[{ amount: 100 }, "Payment amount mismatch."], [{ currency: "NGN" }, "Payment currency mismatch."]])("refuses %o", async (data, reason) => {
    const h = harness(intent(), { byReference: paid(data) });
    expect(await settleFlutterwaveIntent(intent(), h.deps)).toEqual({ status: "FAILED", reason });
    expect(h.failures).toEqual([reason]);
    expect(h.completions).toHaveLength(0);
  });

  it("leaves an abandoned checkout alone during the scheduled check", async () => {
    const h = harness(intent());
    expect((await settleFlutterwaveIntent(intent(), h.deps)).status).toBe("PENDING");
    expect(h.failures).toHaveLength(0);
  });

  it("keeps the plan an admin set by hand, but still sends a receipt", async () => {
    const h = harness(intent(), { byReference: paid(), admin: true });
    expect((await settleFlutterwaveIntent(intent(), h.deps)).status).toBe("SUCCESSFUL");
    expect(h.completions).toHaveLength(0);
    expect(h.receipts()).toBe(1);
  });

  it("stays open for another try when activation fails", async () => {
    const h = harness(intent(), { byReference: paid(), failCompletion: true });
    await expect(settleFlutterwaveIntent(intent(), h.deps)).rejects.toThrow("database unavailable");
    expect(h.row().status).toBe("PENDING");
    expect((await settleFlutterwaveIntent(h.row(), h.deps)).status).toBe("SUCCESSFUL");
  });
});

it("matches Sierra Leone payments charged in old leones", () => {
  const verdict = evaluateFlutterwaveTransaction(paid({ amount: 120000, currency: "SLL" }), { reference: REF, amount: 120, currency: "SLE" });
  expect(verdict.outcome).toBe("paid");
});

it("reports errors and stops when Flutterwave is unreachable", async () => {
  const rows = Array.from({ length: 10 }, (_, i) => intent({ _id: `r${i}` }));
  const summary = await settleOpenFlutterwaveIntents(rows, async () => { throw new Error("timed out"); });
  expect(summary).toMatchObject({ checked: 3, errors: 3, error: expect.stringContaining("timed out") });
});
