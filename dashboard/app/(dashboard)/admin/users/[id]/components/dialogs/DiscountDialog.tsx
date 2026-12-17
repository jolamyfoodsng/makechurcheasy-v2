"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { AdminModal } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../../derived";

const PRESETS: Array<[string, string, string]> = [
  ["half_off_2m", "50% off for 2 months", "Half-price offer"],
  ["half_off_1m", "50% off for 1 month", "50% off the first month"],
  ["trial_extension_7d", "7-day trial extension", "Extend the free trial by 7 days"],
  ["intro_90_off_15d", "10% of price for 15 days", "90% off the introductory price"],
  ["annual_20_off", "20% off annual plan", "Yearly billing incentive"],
  ["custom", "Custom discount", "Set the percentage and duration"],
];

interface DiscountResult {
  code?: string;
  claimUrl?: string;
  emailSent?: boolean;
}

/** Create a promo code for a user and optionally email it to them. */
export default function DiscountDialog({ user, onChanged, onClose }: Pick<UserActionProps, "user" | "onChanged"> & { onClose: () => void }) {
  const suffix = String(user.id || "").slice(-4).toUpperCase();
  const [preset, setPreset] = useState("half_off_2m");
  const [code, setCode] = useState(`SAVE50-2M-${suffix}`);
  const [percent, setPercent] = useState(50);
  const [months, setMonths] = useState(2);
  const [trialDays, setTrialDays] = useState(7);
  const [plan, setPlan] = useState("growth");
  const [cycle, setCycle] = useState("monthly");
  const [expiresInDays, setExpiresInDays] = useState(14);
  const [note, setNote] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DiscountResult | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const choosePreset = (id: string) => {
    setPreset(id);
    if (id === "half_off_1m") {
      setCode(`SAVE50-${suffix}`);
      setPercent(50);
      setMonths(1);
      setCycle("monthly");
    } else if (id === "half_off_2m") {
      setCode(`SAVE50-2M-${suffix}`);
      setPercent(50);
      setMonths(2);
      setCycle("monthly");
    } else if (id === "trial_extension_7d") {
      setTrialDays(7);
    } else if (id === "intro_90_off_15d") {
      setCode(`INTRO90-${suffix}`);
      setPercent(90);
      setMonths(1);
      setCycle("monthly");
      setExpiresInDays(15);
    } else if (id === "annual_20_off") {
      setCode(`ANNUAL20-${suffix}`);
      setPercent(20);
      setMonths(12);
      setCycle("yearly");
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/discount`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          preset,
          code,
          discountPercent: Number(percent),
          durationMonths: Number(months),
          trialExtensionDays: Number(trialDays),
          plan,
          billingCycle: cycle,
          expiresInDays: Number(expiresInDays),
          customNote: note,
          sendEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `The server answered ${res.status}.`);
      setResult(data);
      if (preset === "trial_extension_7d") onChanged();
    } catch (err: any) {
      setError(err?.message || "Could not send the discount. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminModal
      open
      title="Send discount offer"
      description={<p className="adm-hint">{user.email}</p>}
      dirty={!result && (!!note || preset !== "half_off_2m")}
      onClose={onClose}
      footer={
        result ? (
          <button type="button" className="adm-btn adm-btn--primary" onClick={onClose}>
            Done
          </button>
        ) : (
          <>
            <button type="button" className="adm-btn" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" form="discount-form" className="adm-btn adm-btn--primary" disabled={busy}>
              {busy ? "Sending…" : "Send discount"}
            </button>
          </>
        )
      }
    >
      {result ? (
        <div style={{ display: "grid", gap: 14 }}>
          <div className="adm-banner adm-banner--success" role="status">
            <div>
              <strong>Discount created.</strong>
              <p>{result.emailSent ? `A discount email was sent to ${user.email}.` : "The discount is active. No email was sent."}</p>
            </div>
          </div>
          {result.code ? (
            <div>
              <span className="adm-label">Promo code</span>
              <code className="adm-code">{result.code}</code>
            </div>
          ) : null}
          {result.claimUrl ? (
            <div>
              <span className="adm-label">Direct claim link</span>
              <div className="flex items-center gap-2">
                <input readOnly className="adm-input font-mono" aria-label="Claim link" value={result.claimUrl} />
                <button
                  type="button"
                  className="adm-btn"
                  onClick={() => {
                    void navigator.clipboard.writeText(result.claimUrl || "");
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <form id="discount-form" onSubmit={submit} style={{ display: "grid", gap: 14 }}>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="adm-label">Discount preset</legend>
            <div className="grid grid-cols-2 gap-2">
              {PRESETS.map(([id, title, desc]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={preset === id}
                  onClick={() => choosePreset(id)}
                  className={`p-2.5 rounded-xl border text-left ${preset === id ? "border-(--mce-admin-accent) bg-(--mce-admin-accent)/15" : "border-(--mce-admin-border) hover:bg-(--mce-admin-surface-hover)"}`}
                >
                  <span className="block text-sm font-semibold text-(--mce-admin-text)">{title}</span>
                  <span className="block text-xs text-(--mce-admin-text-secondary)">{desc}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {preset === "trial_extension_7d" ? (
            <label>
              <span className="adm-label">Extension days</span>
              <input className="adm-input" type="number" min={1} max={90} value={trialDays} onChange={(e) => setTrialDays(Number(e.target.value))} />
            </label>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className="adm-label">Promo code</span>
                  <input className="adm-input font-mono uppercase" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} />
                </label>
                <label>
                  <span className="adm-label">Discount %</span>
                  <input className="adm-input" type="number" min={1} max={95} required value={percent} onChange={(e) => setPercent(Number(e.target.value))} />
                </label>
                <label>
                  <span className="adm-label">Duration (months)</span>
                  <input className="adm-input" type="number" min={1} max={60} required value={months} onChange={(e) => setMonths(Number(e.target.value))} />
                </label>
                <label>
                  <span className="adm-label">Expires in (days)</span>
                  <input className="adm-input" type="number" min={1} max={365} value={expiresInDays} onChange={(e) => setExpiresInDays(Number(e.target.value))} />
                </label>
                <label>
                  <span className="adm-label">Applicable plan</span>
                  <select className="adm-input" value={plan} onChange={(e) => setPlan(e.target.value)}>
                    <option value="growth">Growth plan</option>
                    <option value="basic">Basic plan</option>
                  </select>
                </label>
                <label>
                  <span className="adm-label">Billing cycle</span>
                  <select className="adm-input" value={cycle} onChange={(e) => setCycle(e.target.value)}>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly (annual)</option>
                  </select>
                </label>
              </div>
            </>
          )}

          <label>
            <span className="adm-label">Custom note (included in the email)</span>
            <textarea className="adm-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="We would love to help your ministry take worship to the next level." />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
            <span>
              Send the discount email to <strong>{user.email}</strong>
            </span>
          </label>
          {error ? (
            <div className="adm-banner adm-banner--danger" role="alert">
              {error}
            </div>
          ) : null}
        </form>
      )}
    </AdminModal>
  );
}
