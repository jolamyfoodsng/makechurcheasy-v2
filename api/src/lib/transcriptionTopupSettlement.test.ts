import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  intents: [] as Record<string, any>[],
  recorded: null as object | null,
  credit: vi.fn(),
  byId: vi.fn(),
  byReference: vi.fn(),
  report: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  default: Promise.resolve({
    db: () => ({
      collection: (name: string) => name === "transcription_transactions"
        ? { findOne: async () => state.recorded }
        : {
          findOne: async ({ reference }: any) => state.intents.find((i) => i.reference === reference) || null,
          updateOne: async (filter: any, { $set }: any) => {
            Object.assign(state.intents.find((i) => i.reference === filter.reference || i._id === filter._id)!, $set);
          },
          find: () => ({ sort: () => ({ limit: () => ({ toArray: async () => state.intents.map((i) => ({ ...i })) }) }) }),
        },
    }),
  }),
}));
vi.mock("@/lib/flutterwave", () => ({
  isFlutterwaveConfigured: () => true,
  findFlutterwaveTransactionById: state.byId,
  findFlutterwaveTransactionByReference: state.byReference,
}));
vi.mock("@/lib/transcriptionTopups", async () => ({
  creditTopup: state.credit,
  // The real matching rule is covered by transcriptionTopups.test.ts.
  paidForTopup: (data: any, intent: any) => data?.status === "successful" && data.tx_ref === intent.reference,
}));
vi.mock("@/lib/paymentTelegramNotifications", () => ({ reportPaymentToTelegram: state.report }));

import { settleRecentFlutterwaveTopups, settleTopupByReference } from "./transcriptionTopupSettlement";

const REF = "topup_fw_1_abc";
const paid = { data: { id: 9, tx_ref: REF, status: "successful", amount: 7740.7, currency: "UGX" } };

beforeEach(() => {
  vi.clearAllMocks();
  state.recorded = null;
  state.intents = [{ _id: REF, reference: REF, userId: "u1", email: "c@example.com", seconds: 36000, price: 7740.7, currency: "UGX", status: "PENDING" }];
  state.credit.mockResolvedValue({ credited: true });
  state.byReference.mockResolvedValue(paid);
});

describe("Flutterwave top-up settlement", () => {
  it("credits a paid top-up once", async () => {
    expect(await settleTopupByReference(REF)).toBe("credited");
    expect(await settleTopupByReference(REF)).toBe("already_credited");
    expect(state.credit).toHaveBeenCalledTimes(1);
    expect(state.credit.mock.calls[0][0]).toMatchObject({ userId: "u1", seconds: 36000, amountPaid: 7740.7, reference: REF });
    expect(state.intents[0].status).toBe("SUCCESSFUL");
    expect(state.report).toHaveBeenCalledTimes(1);
  });

  it("leaves an unpaid top-up pending", async () => {
    state.byReference.mockResolvedValue(null);
    expect(await settleTopupByReference(REF)).toBe("unpaid");
    expect(state.credit).not.toHaveBeenCalled();
    expect(state.intents[0].status).toBe("PENDING");
  });

  it("keeps it pending while another request still holds the reference", async () => {
    state.credit.mockResolvedValue({ credited: false });
    await settleTopupByReference(REF);
    expect(state.intents[0].status).toBe("PENDING");
    state.recorded = {};
    expect(await settleTopupByReference(REF)).toBe("already_credited");
    expect(state.intents[0].status).toBe("SUCCESSFUL");
    expect(state.report).not.toHaveBeenCalled();
  });

  it("ignores references it did not start", async () => {
    expect(await settleTopupByReference("topup_fw_other")).toBe("unknown");
    expect(await settleTopupByReference("mce_fw_1")).toBe("unknown");
  });

  it("scheduled check credits, and reports a Flutterwave outage", async () => {
    expect(await settleRecentFlutterwaveTopups()).toEqual({ checked: 1, credited: 1, errors: 0 });
    state.intents[0].status = "PENDING";
    state.byReference.mockRejectedValue(new Error("down"));
    expect(await settleRecentFlutterwaveTopups()).toMatchObject({ errors: 1, error: expect.stringContaining("down") });
  });
});
