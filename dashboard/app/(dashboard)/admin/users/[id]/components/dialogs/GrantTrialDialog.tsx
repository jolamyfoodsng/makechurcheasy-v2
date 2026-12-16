"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AdminModal } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../../derived";

/** Start a trial for an explicit number of days. */
export default function GrantTrialDialog({ user, defaultDays, onPatch, onChanged, notify, onClose }: UserActionProps & { defaultDays: number | null; onClose: () => void }) {
  const t = useTranslations();
  const [days, setDays] = useState(String(defaultDays || 14));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const n = parseInt(days, 10);
      if (!Number.isInteger(n) || n < 1 || n > 365) throw new Error("Trial duration must be between 1 and 365 days.");
      const res = await fetch(`/api/admin/users/${user.id}/trial`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", days: n }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
      const data = await res.json();
      onPatch({ plan: "growth", trial: data.trial });
      notify("success", `Trial granted for ${n} days.`);
      onChanged();
      onClose();
    } catch (err: any) {
      setError(err?.message || "Could not grant the trial. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminModal
      open
      title="Grant trial"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => void submit()} disabled={busy}>
            {busy ? "Granting…" : "Grant trial"}
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 12 }}>
        <label>
          <span className="adm-label">Duration (days)</span>
          <input className="adm-input" type="number" min={1} max={365} step={1} value={days} onChange={(e) => setDays(e.target.value)} data-autofocus />
        </label>
        <div className="flex flex-wrap gap-2">
          {[7, 14, 20, 30].map((d) => (
            <button key={d} type="button" aria-pressed={days === String(d)} className={`adm-btn adm-btn--sm ${days === String(d) ? "adm-btn--primary" : ""}`} onClick={() => setDays(String(d))}>
              {d} days
            </button>
          ))}
        </div>
        <p className="adm-hint">This is an explicit admin grant. Signing in again will not restart the trial automatically.</p>
        {error ? (
          <div className="adm-banner adm-banner--danger" role="alert">
            {error}
          </div>
        ) : null}
      </div>
    </AdminModal>
  );
}
