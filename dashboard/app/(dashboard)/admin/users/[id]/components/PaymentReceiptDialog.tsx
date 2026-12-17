"use client";

import { useState } from "react";
import { AlertTriangle, Check, Copy, Receipt } from "lucide-react";
import { AdminModal, formatAdminDate } from "@/components/admin/AdminUi";
import { formatCurrency, formatRelativeTime, paymentStatusBadge, paymentStatusLabel, type UserDetail } from "../types";

export type PaymentRecord = NonNullable<UserDetail["payments"]>[number];

const isSuccess = (status: string) => status === "success" || status === "paid";
const isFailed = (status: string) => status === "failed" || status === "failure";

/** One payment as a receipt that can be copied, printed or saved as PDF. */
export default function PaymentReceiptDialog({
  payment,
  user,
  onClose,
}: {
  payment: PaymentRecord;
  user: Pick<UserDetail, "name" | "email" | "churchName" | "appId">;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const rows: Array<[string, string, boolean?]> = [
    ["Customer / church", `${user.name || user.email}${user.churchName ? ` (${user.churchName})` : ""}`],
    ["Email address", user.email, true],
    ["App ID", user.appId || "N/A", true],
    ["Plan / item", `${payment.plan} plan`],
    ["Payment gateway", payment.provider.replaceAll("_", " ")],
    ["Payment date and time", formatAdminDate(payment.paidAt)],
    ["Transaction reference", payment.reference || "N/A", true],
  ];

  return (
    <AdminModal
      open
      title="MakeChurchEazy official receipt"
      description={<span className="adm-hint font-mono">Ref: {payment.reference || "N/A"}</span>}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="adm-btn"
            onClick={() => {
              if (payment.reference) void navigator.clipboard.writeText(payment.reference);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? "Copied" : "Copy reference"}
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => window.print()}>
            <Receipt className="h-3.5 w-3.5" aria-hidden="true" /> Print or save as PDF
          </button>
          <button type="button" className="adm-btn" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <style>{`@media print {
        body > *:not(.adm-overlay) { display: none !important; }
        .adm-overlay { position: static !important; background: none !important; padding: 0 !important; }
        .adm-modal { box-shadow: none !important; border: none !important; max-height: none !important; }
        .adm-modal, .adm-modal * { color: black !important; background: transparent !important; border-color: #ccc !important; }
        .adm-modal__foot, .adm-modal__head button { display: none !important; }
      }`}</style>
      <div id="printable-receipt" style={{ display: "grid", gap: 16 }}>
        <div className="flex items-center justify-between rounded-xl border border-(--mce-admin-border) p-4">
          <div>
            <span className="adm-label">Amount</span>
            <p className="text-2xl font-bold text-(--mce-admin-text)">{formatCurrency(payment.amount, payment.currency)}</p>
          </div>
          <div className="text-right">
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold uppercase border ${paymentStatusBadge(payment.status)}`}>
              {isSuccess(payment.status) ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : isFailed(payment.status) ? <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" /> : null}
              {paymentStatusLabel(payment.status)}
            </span>
            <p className="adm-hint">{formatRelativeTime(payment.paidAt)}</p>
          </div>
        </div>

        {!isSuccess(payment.status) && (
          <div className={`adm-banner ${isFailed(payment.status) ? "adm-banner--danger" : "adm-banner--warning"}`}>
            <div>
              <strong>{isFailed(payment.status) ? "Payment failed" : "Payment not completed"}</strong>
              <p>
                {isFailed(payment.status)
                  ? "This billing transaction was declined or failed by the payment provider."
                  : "This transaction was cancelled or abandoned before payment completion."}
              </p>
            </div>
          </div>
        )}

        <div>
          <h3 className="adm-label">Transaction details</h3>
          <dl className="rounded-xl border border-(--mce-admin-border) divide-y divide-(--mce-admin-border) text-sm" style={{ margin: 0 }}>
            {rows.map(([label, value, mono]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5 px-3.5">
                <dt className="text-(--mce-admin-text-secondary)">{label}</dt>
                <dd className={`text-right text-(--mce-admin-text) break-all ${mono ? "font-mono text-xs" : "font-medium"}`} style={{ margin: 0 }}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </AdminModal>
  );
}
