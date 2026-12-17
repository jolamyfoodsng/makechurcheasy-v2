"use client";

import { useCallback, useMemo, useState } from "react";
import PaymentReceiptDialog, { type PaymentRecord } from "./PaymentReceiptDialog";
import type { UserActionProps } from "../derived";
import { Receipt } from "lucide-react";
import { formatAdminDate } from "@/components/admin/AdminUi";
import { formatRelativeTime, paymentStatusBadge, paymentStatusLabel, formatCurrency } from "../types";

export default function PaymentsTab({ user, onPatch }: Pick<UserActionProps, "user" | "onPatch">) {
  const [paymentPageLoading, setPaymentPageLoading] = useState(false);
  const [paymentPageError, setPaymentPageError] = useState("");
  const [paymentPage, setPaymentPage] = useState(user.paymentPage || 1);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<"all" | "success" | "failed" | "cancelled" | "pending">("all");
  const [receipt, setReceipt] = useState<PaymentRecord | null>(null);

  const filteredPayments = useMemo(() => {
    const all = user.payments || [];
    const match: Record<string, string[]> = {
      success: ["success", "paid"],
      failed: ["failed", "failure", "error"],
      cancelled: ["cancelled", "canceled", "abandoned"],
      pending: ["pending", "processing"],
    };
    return paymentStatusFilter === "all" ? all : all.filter((p) => match[paymentStatusFilter].includes(p.status));
  }, [user.payments, paymentStatusFilter]);

  const paymentCounts = useMemo(() => {
    // Counts come from the API (all payments), not just the 50 on this page.
    const c = user.paymentStatusCounts || {};
    const sum = (...keys: string[]) => keys.reduce((n, k) => n + (c[k] || 0), 0);
    return {
      all: user.paymentCount ?? (user.payments || []).length,
      success: sum("success", "paid"),
      failed: sum("failed", "failure", "error"),
      cancelled: sum("cancelled", "canceled", "abandoned"),
      pending: sum("pending", "processing"),
    };
  }, [user.paymentStatusCounts, user.paymentCount, user.payments]);

  const loadPaymentPage = useCallback(
    async (nextPage: number) => {
      if (nextPage < 1 || (user.paymentPageCount && nextPage > user.paymentPageCount)) return;
      setPaymentPageLoading(true);
      setPaymentPageError("");
      try {
        const res = await fetch(`/api/admin/users/${user.id}?paymentsPage=${nextPage}&activityPage=${user.activityPage || 1}`, { credentials: "include" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        onPatch({
          payments: data.payments || [],
          paymentPage: data.paymentPage || nextPage,
          paymentPageCount: data.paymentPageCount || 1,
          paymentCount: data.paymentCount || 0,
          paymentStatusCounts: data.paymentStatusCounts || user.paymentStatusCounts,
        });
        setPaymentPage(data.paymentPage || nextPage);
      } catch (err: any) {
        setPaymentPageError(err?.message || "Could not load payment history. Try again.");
      } finally {
        setPaymentPageLoading(false);
      }
    },
    [user.id, user.paymentPageCount, user.activityPage, user.paymentStatusCounts, onPatch],
  );

  return (
    <>
      <section aria-label="User payments" className="space-y-4">
        {/* Payment Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-(--mce-admin-text-muted)">Total Records</p>
            <p className="mt-2 text-2xl font-semibold text-(--mce-admin-text)">{paymentCounts.all.toLocaleString()}</p>
            <p className="mt-1 text-xs text-(--mce-admin-text-muted)">All recorded billing attempts</p>
          </div>
          <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-(--mce-admin-success)">Successful Payments</p>
            <p className="mt-2 text-2xl font-semibold text-(--mce-admin-success)">{paymentCounts.success.toLocaleString()}</p>
            <p className="mt-1 text-xs text-(--mce-admin-text-muted)">Completed transactions</p>
          </div>
          {(user.paymentTotals || []).map((total) => (
            <div key={total.currency} className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-(--mce-admin-text-muted)">Collected · {total.currency}</p>
              <p className="mt-2 text-2xl font-semibold text-(--mce-admin-text)">{formatCurrency(total.amount, total.currency)}</p>
              <p className="mt-1 text-xs text-(--mce-admin-text-muted)">{total.count} success records</p>
            </div>
          ))}
          <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-(--mce-admin-danger)">Failed / Cancelled</p>
            <p className="mt-2 text-2xl font-semibold text-(--mce-admin-danger)">{(paymentCounts.failed + paymentCounts.cancelled).toLocaleString()}</p>
            <p className="mt-1 text-xs text-(--mce-admin-text-muted)">{paymentCounts.failed} failed · {paymentCounts.cancelled} cancelled</p>
          </div>
        </div>

        {/* Payment History Card with Filter Pills */}
        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-(--mce-admin-border) px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center">
                <Receipt className="w-4 h-4 text-(--mce-admin-accent-bright)" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-(--mce-admin-text)">Payment history & transactions</h2>
                <p className="text-xs text-(--mce-admin-text-muted)">All billing records including successes, failures, and cancellations</p>
              </div>
            </div>

            {/* Payment Status Filter Buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {([
                { id: "all", label: "All", count: paymentCounts.all },
                { id: "success", label: "Successful", count: paymentCounts.success },
                { id: "failed", label: "Failed", count: paymentCounts.failed },
                { id: "cancelled", label: "Cancelled", count: paymentCounts.cancelled },
                { id: "pending", label: "Pending", count: paymentCounts.pending },
              ] as const).map((tab) => {
                if (tab.count === 0 && tab.id !== "all" && tab.id !== "success") return null;
                const isActive = paymentStatusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPaymentStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? "bg-(--mce-admin-accent) text-(--mce-admin-text) shadow"
                        : "bg-(--mce-admin-bg) text-(--mce-admin-text-secondary) hover:text-(--mce-admin-text) border border-(--mce-admin-border) hover:bg-(--mce-admin-surface-hover)"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`px-1.5 py-0.2 rounded text-xs ${isActive ? "bg-(--mce-admin-text)/20 text-(--mce-admin-text)" : "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary)"}`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {filteredPayments.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-(--mce-admin-bg)/40 text-left text-xs uppercase tracking-wide text-(--mce-admin-text-muted)">
                  <tr>
                    <th scope="col" className="px-6 py-3 font-medium">Plan / item</th>
                    <th scope="col" className="px-6 py-3 font-medium">Date</th>
                    <th scope="col" className="px-6 py-3 font-medium">Provider</th>
                    <th scope="col" className="px-6 py-3 font-medium">Reference</th>
                    <th scope="col" className="px-6 py-3 font-medium">Status</th>
                    <th scope="col" className="px-6 py-3 text-right font-medium">Amount</th>
                    <th scope="col" className="px-6 py-3 text-right font-medium">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--mce-admin-border)">
                  {filteredPayments.map((payment, index) => (
                    <tr key={`${payment.reference}-${index}`} className="hover:bg-(--mce-admin-surface-hover)/30 transition-colors">
                      <td className="px-6 py-4 font-medium text-(--mce-admin-text)">{payment.plan}</td>
                      <td className="px-6 py-4">
                        <p className="text-(--mce-admin-text) text-xs font-medium">{formatRelativeTime(payment.paidAt)}</p>
                        <p className="text-(--mce-admin-text-muted) text-xs">{formatAdminDate(payment.paidAt)}</p>
                      </td>
                      <td className="px-6 py-4 capitalize text-(--mce-admin-text-secondary)">{payment.provider.replaceAll("_", " ")}</td>
                      <td className="max-w-[200px] truncate px-6 py-4 font-mono text-xs text-(--mce-admin-text-secondary)">{payment.reference || "—"}</td>
                      <td className="px-6 py-4">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase border ${paymentStatusBadge(payment.status)}`}>
                          {paymentStatusLabel(payment.status)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right font-semibold text-(--mce-admin-text)">{formatCurrency(payment.amount, payment.currency)}</td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => setReceipt(payment)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-(--mce-admin-accent)/10 hover:bg-(--mce-admin-accent)/20 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/30 transition cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5 text-(--mce-admin-accent-bright)" />
                          Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-6 py-12 text-center text-sm text-(--mce-admin-text-muted)">
              {paymentStatusFilter === "all"
                ? "No payment records found for this user."
                : `No ${paymentStatusFilter} payment records found for this user.`}
            </p>
          )}
          {paymentPageError && <p role="alert" className="border-t border-(--mce-admin-border) px-6 py-3 text-sm text-(--mce-admin-danger)">{paymentPageError}</p>}
          {!!user.paymentCount && (
            <div className="flex items-center justify-between gap-4 border-t border-(--mce-admin-border) px-6 py-3">
              <p className="text-xs text-(--mce-admin-text-muted)">Page {paymentPage} of {user.paymentPageCount || 1} · {user.paymentCount.toLocaleString()} records</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => void loadPaymentPage(paymentPage - 1)} disabled={paymentPage <= 1 || paymentPageLoading} className="rounded-lg border border-(--mce-admin-border) px-3 py-2 text-xs text-(--mce-admin-text-secondary) hover:bg-(--mce-admin-surface-hover) disabled:opacity-40">Previous</button>
                <button type="button" onClick={() => void loadPaymentPage(paymentPage + 1)} disabled={paymentPage >= (user.paymentPageCount || 1) || paymentPageLoading} className="rounded-lg border border-(--mce-admin-border) px-3 py-2 text-xs text-(--mce-admin-text-secondary) hover:bg-(--mce-admin-surface-hover) disabled:opacity-40">{paymentPageLoading ? "Loading…" : "Next"}</button>
              </div>
            </div>
          )}
        </div>
      </section>
      {receipt && <PaymentReceiptDialog payment={receipt} user={user} onClose={() => setReceipt(null)} />}
    </>
  );
}
