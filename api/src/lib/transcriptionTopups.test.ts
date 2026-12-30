import assert from "node:assert/strict";
import test from "node:test";
import { paidForTopup } from "./transcriptionTopups";
import { mergePaymentHistory } from "./paymentHistory";

test("only the matching, fully paid transaction counts for a top-up", () => {
  const intent = { reference: "topup_fw_1", price: 7740.7, currency: "UGX" };
  const data = { status: "successful", tx_ref: "topup_fw_1", amount: 7740.7, currency: "UGX" } as any;
  assert.equal(paidForTopup(data, intent), true);
  assert.equal(paidForTopup({ ...data, tx_ref: "topup_fw_other" }, intent), false);
  assert.equal(paidForTopup({ ...data, amount: 100 }, intent), false);
  assert.equal(paidForTopup({ ...data, currency: "NGN" }, intent), false);
  assert.equal(paidForTopup({ ...data, status: "pending" }, intent), false);
});

test("payment history includes each top-up once", () => {
  const topup = { requestId: "topup_fw_1", credits: 600, amountPaid: 7740.7, currency: "UGX", createdAt: "2026-12-30T15:16:03Z" };
  const history = mergePaymentHistory(
    [{ plan: "Basic", amount: 15000, currency: "UGX", status: "success", providerReference: "mce_fw_1", paidAt: new Date("2026-12-15T12:39:00Z") }],
    [topup, { ...topup }],
  );
  assert.deepEqual(history.rows.map((row) => row.plan), ["Top-up: 600 credits", "Basic"]);
  assert.deepEqual(history.totals, [{ currency: "UGX", amount: 22740.7, count: 2 }]);
  assert.deepEqual(history.statusCounts, { success: 2 });
});
