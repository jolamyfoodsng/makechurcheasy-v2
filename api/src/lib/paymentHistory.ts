/**
 * Admin payment history for one church. Plan payments live in billing_transactions;
 * top-ups are only in the credit ledger, so both are read and merged here.
 */
export function mergePaymentHistory(
  billing: Array<Record<string, any>>,
  topups: Array<Record<string, any>>,
) {
  const rows = billing.map((payment) => ({
    plan: String(payment.planName || payment.plan || payment.type || "Payment"),
    amount: Number(payment.amount) || 0,
    currency: String(payment.currency || "NGN").toUpperCase(),
    provider: String(payment.paymentProvider || "unknown"),
    reference: String(payment.providerReference || payment.paystackReference || ""),
    status: String(payment.status || "unknown"),
    paidAt: payment.paidAt || payment.createdAt || null,
  }));
  // One row for each payment, even if the ledger holds a reference twice.
  const seen = new Set(rows.map((row) => row.reference).filter(Boolean));
  for (const topup of topups) {
    const reference = String(topup.requestId || "");
    if (!reference || seen.has(reference)) continue;
    seen.add(reference);
    rows.push({
      plan: `Top-up: ${Number(topup.credits) || 0} credits`,
      amount: Number(topup.amountPaid) || 0,
      currency: String(topup.currency || "NGN").toUpperCase(),
      provider: reference.startsWith("topup_fw_") ? "flutterwave" : "paystack",
      reference,
      status: "success",
      paidAt: topup.createdAt || null,
    });
  }
  rows.sort((a, b) => (Date.parse(String(b.paidAt)) || 0) - (Date.parse(String(a.paidAt)) || 0));

  const totals = new Map<string, { currency: string; amount: number; count: number }>();
  const statusCounts: Record<string, number> = {};
  for (const row of rows) {
    statusCounts[row.status] = (statusCounts[row.status] || 0) + 1;
    if (row.status !== "success") continue;
    const total = totals.get(row.currency) || { currency: row.currency, amount: 0, count: 0 };
    total.amount += row.amount;
    total.count += 1;
    totals.set(row.currency, total);
  }
  return { rows, totals: [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency)), statusCounts };
}
