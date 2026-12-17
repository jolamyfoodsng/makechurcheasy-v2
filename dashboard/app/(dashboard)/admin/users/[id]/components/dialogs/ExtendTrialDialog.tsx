"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AdminModal } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../../derived";

export default function ExtendTrialDialog({ user, onPatch, onChanged, notify, onClose }: UserActionProps & { onClose: () => void }) {
  const t = useTranslations();
  const [days, setDays] = useState("30");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const n = parseInt(days, 10);
      if (!Number.isInteger(n) || n < 1 || n > 3650) throw new Error("Extension days must be between 1 and 3650.");
      const res = await fetch(`/api/admin/users/${user.id}/trial`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "extend", days: n }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
      const data = await res.json();
      onPatch({ trial: data.trial });
      notify("success", t("admin.users.flash.trialExtended", { days: n }));
      onChanged();
      onClose();
    } catch (err: any) {
      setError(err?.message || t("admin.users.errors.extendTrialFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminModal
      open
      title="Extend trial"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => void submit()} disabled={busy || !days || parseInt(days) <= 0}>
            {busy ? "Extending…" : "Extend trial"}
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 12 }}>
        <label>
          <span className="adm-label">Extend by (days)</span>
          <input className="adm-input" type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} data-autofocus />
        </label>
        <p className="adm-hint">Enter any positive number of days to add to the current trial.</p>
        {error ? (
          <div className="adm-banner adm-banner--danger" role="alert">
            {error}
          </div>
        ) : null}
      </div>
    </AdminModal>
  );
}
