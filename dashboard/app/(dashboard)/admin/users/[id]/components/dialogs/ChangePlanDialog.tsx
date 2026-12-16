"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanConfig } from "@/lib/planConfigService";
import { AdminModal } from "@/components/admin/AdminUi";
import { formatPlanCredits, getAdminManagedPlanAmount, getAdminManagedPlanCredits } from "@/lib/adminManagedSubscriptionForm";
import type { UserActionProps } from "../../derived";

/** Move a user to another plan, record what they paid and optionally email them. */
export default function ChangePlanDialog({ user, planConfig, onPatch, onChanged, notify, onClose }: UserActionProps & { planConfig: PlanConfig | null; onClose: () => void }) {
  const t = useTranslations();
  const [newPlan, setNewPlan] = useState(user.plan === "free" ? "growth" : user.plan);
  const [billingCycle, setBillingCycle] = useState(user.adminManagedSubscription?.billingCycle || "monthly");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(user.adminManagedSubscription?.currency || "NGN");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [notifyUser, setNotifyUser] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setAmount(getAdminManagedPlanAmount(planConfig, newPlan, billingCycle, currency));
  }, [newPlan, planConfig, billingCycle, currency]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/plan`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: newPlan,
          billingCycle,
          amountPaid: amount || undefined,
          currency: currency || "NGN",
          paymentReference: reference || undefined,
          note: note || undefined,
          notifyUser,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
      const data = await res.json();
      onPatch({
        plan: data.plan || newPlan,
        ...(data.credits !== undefined ? { credits: data.credits } : {}),
        adminManagedSubscription: data.adminManagedSubscription,
        subscriptionExpiresAt: data.subscriptionExpiresAt,
        scheduledDowngradeAt: data.scheduledDowngradeAt,
        ...(data.trial !== undefined ? { trial: data.trial } : {}),
        ...(data.plan !== "free" ? { adminTemporaryPlan: { ...(user.adminTemporaryPlan || {}), active: false } } : {}),
      });
      notify("success", data.emailSent ? t("admin.users.flash.planChangedEmail", { plan: data.plan || newPlan }) : t("admin.users.flash.planChanged", { plan: data.plan || newPlan }));
      onChanged();
      onClose();
    } catch (err: any) {
      setError(err?.message || t("admin.users.errors.changePlanFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminModal
      open
      title={t("admin.users.changePlan.title")}
      description={<p className="adm-hint">{t("admin.users.changePlan.description")}</p>}
      dirty={!!reference || !!note}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => void submit()} disabled={busy}>
            {busy ? t("admin.users.changePlan.changing") : t("admin.users.changePlan.button")}
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 14 }}>
        <label>
          <span className="adm-label">{t("admin.users.changePlan.newPlan")}</span>
          <select className="adm-input" value={newPlan} onChange={(e) => setNewPlan(e.target.value)} data-autofocus>
            <option value="free">Free</option>
            <option value="basic">Basic</option>
            <option value="growth">Growth</option>
          </select>
        </label>
        {newPlan !== "free" && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className="adm-label">{t("admin.users.changePlan.billingCycle")}</span>
                <select className="adm-input" value={billingCycle} onChange={(e) => setBillingCycle(e.target.value)}>
                  <option value="monthly">{t("admin.users.changePlan.monthly")}</option>
                  <option value="yearly">{t("admin.users.changePlan.yearly")}</option>
                  <optgroup label="Gift">
                    <option value="gift_3m">Gift: 3 months</option>
                    <option value="gift_6m">Gift: 6 months</option>
                    <option value="gift_12m">Gift: 12 months</option>
                  </optgroup>
                </select>
              </label>
              <label>
                <span className="adm-label">{t("admin.users.changePlan.currency")}</span>
                <input className="adm-input" value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className="adm-label">{t("admin.users.changePlan.amount")}</span>
                <input className="adm-input" type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t("admin.users.changePlan.amountPlaceholder")} />
              </label>
              <label>
                <span className="adm-label">{t("common.credits")}</span>
                <input className="adm-input" value={formatPlanCredits(getAdminManagedPlanCredits(planConfig, newPlan))} readOnly />
              </label>
            </div>
            <label>
              <span className="adm-label">{t("admin.users.changePlan.reference")}</span>
              <input className="adm-input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={t("admin.users.changePlan.referencePlaceholder")} />
            </label>
            <label>
              <span className="adm-label">{t("admin.users.changePlan.note")}</span>
              <input className="adm-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("admin.users.changePlan.notePlaceholder")} />
            </label>
          </>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={notifyUser} onChange={(e) => setNotifyUser(e.target.checked)} />
          {t("admin.users.changePlan.notifyUser")}
        </label>
        {error ? (
          <div className="adm-banner adm-banner--danger" role="alert">
            {error}
          </div>
        ) : null}
      </div>
    </AdminModal>
  );
}
