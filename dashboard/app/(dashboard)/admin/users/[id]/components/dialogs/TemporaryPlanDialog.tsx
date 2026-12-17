"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AdminModal } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../../derived";

/** Give a plan for a set number of days; the account returns to Free afterwards. */
export default function TemporaryPlanDialog({ user, onPatch, onChanged, notify, onClose }: UserActionProps & { onClose: () => void }) {
  const t = useTranslations();
  const [plan, setPlan] = useState(user.plan === "free" ? "growth" : "free");
  const [days, setDays] = useState("30");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const durationDays = parseInt(days, 10);

  const submit = async () => {
    if (!plan || !durationDays || durationDays <= 0) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/temporary-plan`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, durationDays, reason: reason || undefined }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
      const data = await res.json();
      onPatch({ plan: data.plan, ...(data.credits !== undefined ? { credits: data.credits } : {}), adminTemporaryPlan: data.adminTemporaryPlan });
      notify("success", data.emailSent ? t("admin.users.flash.temporaryPlanSavedEmail") : t("admin.users.flash.temporaryPlanSaved"));
      onChanged();
      onClose();
    } catch (err: any) {
      setError(err?.message || t("admin.users.errors.temporaryPlanFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminModal
      open
      title={t("admin.users.temporaryPlan.title")}
      description={<p className="adm-hint">{t("admin.users.temporaryPlan.description")}</p>}
      dirty={!!reason}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => void submit()} disabled={busy || !durationDays || durationDays <= 0}>
            {busy ? t("admin.users.temporaryPlan.saving") : t("admin.users.temporaryPlan.button")}
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 14 }}>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="adm-label">{t("admin.users.temporaryPlan.plan")}</span>
            <select className="adm-input" value={plan} onChange={(e) => setPlan(e.target.value)} data-autofocus>
              <option value="free">Free</option>
              <option value="basic">Basic</option>
              <option value="growth">Growth</option>
            </select>
          </label>
          <label>
            <span className="adm-label">{t("admin.users.temporaryPlan.duration")}</span>
            <input className="adm-input" type="number" min="1" max="3650" value={days} onChange={(e) => setDays(e.target.value)} />
          </label>
        </div>
        <label>
          <span className="adm-label">{t("admin.users.temporaryPlan.reason")}</span>
          <textarea className="adm-input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("admin.users.temporaryPlan.reasonPlaceholder")} />
        </label>
        <p className="adm-hint">{t("admin.users.temporaryPlan.returnNotice")}</p>
        {error ? (
          <div className="adm-banner adm-banner--danger" role="alert">
            {error}
          </div>
        ) : null}
      </div>
    </AdminModal>
  );
}
