"use client";

import { useState } from "react";
import { AdminModal, describeAdminError } from "@/components/admin/AdminUi";
import { AUDIENCES, type DiscountItem } from "./discountTypes";

/** "2027-01-10" in the admin's own time zone, as a date field needs it. */
function toDateField(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** One value, or "both" when the discount covers both (an empty list means it covers everything). */
function choiceOf(values: string[] | undefined): string {
  return values?.length === 1 ? values[0] : "both";
}

export default function EditDiscountModal({ discount, onClose, onSaved }: { discount: DiscountItem; onClose: () => void; onSaved: () => void }) {
  const [start] = useState(() => ({
    percent: String(discount.offerDiscountPercent),
    months: String(discount.offerDurationMonths || 1),
    plan: choiceOf(discount.offerApplicablePlans),
    cycle: choiceOf(discount.offerApplicableBillingCycles),
    expires: toDateField(discount.expiresAt),
    limit: discount.offerMaxRedemptions ? String(discount.offerMaxRedemptions) : "",
    audience: discount.audience || "all_users",
    emails: (discount.targetEmails || []).join(", "),
  }));
  const [form, setForm] = useState(start);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof typeof start) => (e: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: e.target.value }));
  const dirty = (Object.keys(start) as Array<keyof typeof start>).some((key) => form[key] !== start[key]);
  const knownAudience = AUDIENCES.some(([id]) => id === start.audience);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      // An untouched date keeps its exact time; a new one runs to the end of that day.
      const expiresAt = form.expires === start.expires ? discount.expiresAt || null : form.expires ? new Date(`${form.expires}T23:59:59`).toISOString() : null;
      const res = await fetch("/api/admin/discounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          id: discount._id,
          action: "update",
          discountPercent: Number(form.percent),
          durationMonths: Number(form.months),
          applicablePlans: form.plan === "both" ? ["growth", "basic"] : [form.plan],
          applicableBillingCycles: form.cycle === "both" ? ["monthly", "yearly"] : [form.cycle],
          expiresAt,
          maxRedemptions: form.limit ? Number(form.limit) : null,
          audience: form.audience,
          targetEmails: form.emails.split(/[,\n]/).map((email) => email.trim()).filter(Boolean),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), { status: res.status });
      onSaved();
    } catch (err) {
      setError(describeAdminError(err, (err as { status?: number }).status, "Could not save the discount"));
      setSaving(false);
    }
  };

  return (
    <AdminModal
      open
      title={`Edit ${discount.offerCode}`}
      size="wide"
      dirty={dirty}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="edit-discount-form" className="adm-btn adm-btn--primary" disabled={saving || !dirty}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </>
      }
    >
      <form id="edit-discount-form" onSubmit={submit} style={{ display: "grid", gap: 14 }}>
        <p className="adm-stat__label" style={{ margin: 0 }}>
          The code and links you already shared keep working with the new details. Discounts people have already used do not change.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          <label>
            <span className="adm-label">Applicable plan</span>
            <select value={form.plan} onChange={set("plan")} className="adm-input">
              <option value="growth">Growth plan</option>
              <option value="basic">Basic plan</option>
              <option value="both">Growth and Basic</option>
            </select>
          </label>
          <label>
            <span className="adm-label">Billing cycle</span>
            <select value={form.cycle} onChange={set("cycle")} className="adm-input">
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly (annual)</option>
              <option value="both">Monthly and yearly</option>
            </select>
          </label>
          <label>
            <span className="adm-label">Discount %</span>
            <input type="number" min={1} max={95} required value={form.percent} onChange={set("percent")} className="adm-input" />
          </label>
          <label>
            <span className="adm-label">Duration (months)</span>
            <input type="number" min={1} max={60} required value={form.months} onChange={set("months")} className="adm-input" />
          </label>
          <label>
            <span className="adm-label">Expires on (empty for never)</span>
            <input type="date" value={form.expires} onChange={set("expires")} className="adm-input" />
          </label>
          <label>
            <span className="adm-label">Redemption limit (empty for none)</span>
            <input type="number" min={1} value={form.limit} onChange={set("limit")} className="adm-input" />
          </label>
        </div>
        <label>
          <span className="adm-label">Target audience</span>
          <select value={form.audience} onChange={set("audience")} className="adm-input">
            {!knownAudience ? <option value={start.audience}>{start.audience.replace(/_/g, " ")}</option> : null}
            {AUDIENCES.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="adm-label">Target emails (comma-separated)</span>
          <textarea rows={3} value={form.emails} onChange={set("emails")} placeholder="pastor@church.org, media@church.org" className="adm-input" />
          <span className="adm-stat__label" style={{ display: "block", marginTop: 4 }}>
            With emails here, only those people can use the code, and they must also be in the audience above. Leave it empty to include the whole audience.
          </span>
        </label>
        {error ? (
          <div className="adm-banner adm-banner--danger" role="alert">
            {error}
          </div>
        ) : null}
      </form>
    </AdminModal>
  );
}
