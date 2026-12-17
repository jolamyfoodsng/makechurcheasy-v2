"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CreditCard, Clock, Monitor, Play, AlertTriangle, CheckCircle2 } from "lucide-react";
import InfoRow from "./InfoRow";
import type { PlanConfig } from "@/lib/planConfigService";
import { formatPlanCredits, getAdminManagedPlanAmount, getAdminManagedPlanCredits } from "@/lib/adminManagedSubscriptionForm";
import { getSubscriptionExpiringInfo } from "../types";
import { deriveUserState, planBadgeClasses, type UserActionProps } from "../derived";
import { formatAdminDate } from "@/components/admin/AdminUi";

export default function PlanBillingCard({ user, planConfig, onPatch }: UserActionProps & { planConfig: PlanConfig | null }) {
  const t = useTranslations();
  const expiringInfo = getSubscriptionExpiringInfo(user);
  const { isAdminManagedSubscriptionActive, subscriptionExpiryDate } = deriveUserState(user);
  const [managedPlan, setManagedPlan] = useState(user.plan === "free" ? "growth" : user.plan);
  const [managedBillingCycle, setManagedBillingCycle] = useState(user.adminManagedSubscription?.billingCycle || user.subscription?.billingCycle || "monthly");
  const [managedAmount, setManagedAmount] = useState("");
  const [managedCurrency, setManagedCurrency] = useState(user.adminManagedSubscription?.currency || "NGN");
  const [managedReference, setManagedReference] = useState("");
  const [managedNote, setManagedNote] = useState("");
  const [managedNotifyUser, setManagedNotifyUser] = useState(true);
  const [managedAction, setManagedAction] = useState(false);
  const [managedMsg, setManagedMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const selectedManagedCredits = getAdminManagedPlanCredits(planConfig, managedPlan);

  // The server may change the plan or billing cycle (a change elsewhere on the page): keep the form on it.
  useEffect(() => {
    setManagedPlan(user.plan === "free" ? "growth" : user.plan);
    setManagedBillingCycle(user.adminManagedSubscription?.billingCycle || user.subscription?.billingCycle || "monthly");
    setManagedCurrency(user.adminManagedSubscription?.currency || "NGN");
  }, [user.plan, user.adminManagedSubscription?.billingCycle, user.adminManagedSubscription?.currency, user.subscription?.billingCycle]);

  useEffect(() => {
    setManagedAmount(getAdminManagedPlanAmount(planConfig, managedPlan, managedBillingCycle, managedCurrency));
  }, [managedBillingCycle, managedCurrency, managedPlan, planConfig]);

  const saveManagedSubscription = async () => {
    setManagedAction(true);
    setManagedMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/plan`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: managedPlan,
          billingCycle: managedBillingCycle,
          amountPaid: managedAmount || undefined,
          currency: managedCurrency || "NGN",
          paymentReference: managedReference || undefined,
          note: managedNote || undefined,
          notifyUser: managedNotifyUser,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onPatch({
        plan: data.plan,
        credits: data.credits ?? user.credits,
        adminManagedSubscription: data.adminManagedSubscription,
        subscriptionExpiresAt: data.subscriptionExpiresAt,
        ...(data.trial !== undefined ? { trial: data.trial } : {}),
        scheduledDowngradeAt: data.scheduledDowngradeAt,
        ...(data.plan !== "free" ? { adminTemporaryPlan: { ...(user.adminTemporaryPlan || {}), active: false } } : {}),
      });
      setManagedMsg({
        type: "success",
        text: data.emailSent ? t("admin.userDetail.managedSubscription.savedEmail") : t("admin.userDetail.managedSubscription.saved"),
      });
      setManagedAmount("");
      setManagedReference("");
      setManagedNote("");
      setTimeout(() => setManagedMsg(null), 4000);
    } catch (err: any) {
      setManagedMsg({ type: "error", text: err?.message || t("admin.userDetail.managedSubscription.failed") });
    } finally {
      setManagedAction(false);
    }
  };

  return (
        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6 flex flex-col justify-between space-y-6">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-(--mce-admin-border)">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-(--mce-admin-warning)/15 flex items-center justify-center">
                  <CreditCard className="w-4 h-4 text-(--mce-admin-warning)" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-(--mce-admin-text)">{t('admin.userDetail.planCard.title')}</h2>
                  <p className="text-xs text-(--mce-admin-text-muted)">Subscription status, credits allowance & billing</p>
                </div>
              </div>
              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${planBadgeClasses(user.plan)}`}>
                {user.plan}
              </span>
            </div>

            {/* Plan Metrics Overview */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-(--mce-admin-bg)/60 border border-(--mce-admin-border)">
                <p className="text-xs text-(--mce-admin-text-secondary) uppercase tracking-wider font-semibold">
                  {t('common.credits')}
                </p>
                <p className="text-lg font-bold text-(--mce-admin-text) mt-0.5">
                  {user.credits.toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-(--mce-admin-bg)/60 border border-(--mce-admin-border)">
                <p className="text-xs text-(--mce-admin-text-secondary) uppercase tracking-wider font-semibold">
                  Billing Cycle
                </p>
                <p className="text-sm font-semibold text-(--mce-admin-text) mt-1 capitalize">
                  {user.adminManagedSubscription?.billingCycle || user.subscription?.billingCycle || (user.plan === "free" ? "Free" : "Monthly")}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-(--mce-admin-bg)/60 border border-(--mce-admin-border) col-span-2 sm:col-span-1">
                <p className="text-xs text-(--mce-admin-text-secondary) uppercase tracking-wider font-semibold">
                  Payment Source
                </p>
                <p className="text-xs font-semibold text-(--mce-admin-text) mt-1 truncate">
                  {user.adminManagedSubscription?.active || user.subscription?.adminManaged ? "Admin Collected" : (user.subscription?.paymentProvider || "System / Free")}
                </p>
              </div>
            </div>

            {/* Subscription Expiring Banner / Callout */}
            <div className="mt-3">
              {expiringInfo ? (
                <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${expiringInfo.badgeClass}`}>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 shrink-0" />
                    <div>
                      <p className="text-xs font-bold leading-tight">
                        {expiringInfo.text}
                      </p>
                      <p className="text-xs opacity-80 mt-0.5">
                        Access period ends on {subscriptionExpiryDate ? formatAdminDate(subscriptionExpiryDate, { time: false }) : "expiry date"}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-(--mce-admin-bg)/40 shrink-0">
                    {expiringInfo.daysLeft < 0 ? "Expired" : expiringInfo.daysLeft === 0 ? "Today" : `${expiringInfo.daysLeft}d left`}
                  </span>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl border border-(--mce-admin-border) bg-(--mce-admin-bg)/40 text-xs text-(--mce-admin-text-secondary) flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-(--mce-admin-success) shrink-0" />
                  <span>{user.plan === "free" ? "Free plan account • No scheduled expiration" : "Subscription active with standard renewal cycle"}</span>
                </div>
              )}
            </div>

            {/* Manage Subscription & Billing form */}
            <details className="mt-4 border-t border-(--mce-admin-border) pt-2">
              <summary className="cursor-pointer py-2 text-xs font-semibold text-(--mce-admin-accent-bright) hover:text-(--mce-admin-accent-bright) flex items-center justify-between">
                <span>Manage Subscription & Billing Details</span>
                <span className="text-xs text-(--mce-admin-text-muted) font-normal">Click to edit plan / currency</span>
              </summary>
              <div className="pt-2 pb-1 space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                  <InfoRow
                    label={t('admin.userDetail.managedSubscription.status')}
                    value={isAdminManagedSubscriptionActive ? t('common.active') : user.plan === "free" ? "Free" : (user.subscription?.status || "Active")}
                  />
                  <InfoRow
                    label={t('admin.userDetail.managedSubscription.billingCycle')}
                    value={user.adminManagedSubscription?.billingCycle || user.subscription?.billingCycle || "—"}
                  />
                  <InfoRow
                    label={t('admin.userDetail.managedSubscription.accessUntil')}
                    value={subscriptionExpiryDate ? formatAdminDate(subscriptionExpiryDate, { time: false }) : "—"}
                  />
                  <InfoRow
                    label={t('admin.userDetail.managedSubscription.source')}
                    value={user.adminManagedSubscription?.active || user.subscription?.adminManaged ? t('admin.userDetail.managedSubscription.adminCollected') : (user.subscription?.paymentProvider || "—")}
                  />
                </div>

                {managedMsg && (
                  <div
                    className={`px-3 py-2 rounded-xl text-xs flex items-center gap-2 ${managedMsg.type === "success"
                      ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50"
                      : "bg-(--mce-admin-danger)/15 text-(--mce-admin-danger) border border-(--mce-admin-danger)/50"
                      }`}
                  >
                    {managedMsg.type === "success" ? <Play className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                    {managedMsg.text}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1">
                      {t('admin.userDetail.managedSubscription.plan')}
                    </label>
                    <select
                      value={managedPlan}
                      onChange={(e) => setManagedPlan(e.target.value)}
                      className="h-9 w-full px-2.5 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) focus:outline-none focus:border-(--mce-admin-accent)"
                    >
                      <option value="free">Free</option>
                      <option value="basic">Basic</option>
                      <option value="growth">Growth</option>
                    </select>
                  </div>
                  {managedPlan !== "free" && (
                    <div>
                      <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1">
                        {t('admin.userDetail.managedSubscription.billingCycle')}
                      </label>
                      <select
                        value={managedBillingCycle}
                        onChange={(e) => setManagedBillingCycle(e.target.value)}
                        className="h-9 w-full px-2.5 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) focus:outline-none focus:border-(--mce-admin-accent)"
                      >
                        <option value="monthly">{t('admin.userDetail.managedSubscription.monthly')}</option>
                        <option value="yearly">{t('admin.userDetail.managedSubscription.yearly')}</option>
                      </select>
                    </div>
                  )}
                  {managedPlan !== "free" && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1">
                          {t('admin.userDetail.managedSubscription.amount')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={managedAmount}
                          onChange={(e) => setManagedAmount(e.target.value)}
                          placeholder={t('admin.userDetail.managedSubscription.amountPlaceholder')}
                          className="h-9 w-full px-2.5 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) placeholder:text-(--mce-admin-text-muted) focus:outline-none focus:border-(--mce-admin-accent)"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1">
                          {t('admin.userDetail.managedSubscription.currency')}
                        </label>
                        <input
                          value={managedCurrency}
                          onChange={(e) => setManagedCurrency(e.target.value.toUpperCase())}
                          className="h-9 w-full px-2.5 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) focus:outline-none focus:border-(--mce-admin-accent)"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1">
                          {t('common.credits')}
                        </label>
                        <input
                          value={formatPlanCredits(selectedManagedCredits)}
                          readOnly
                          className="h-9 w-full px-2.5 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised)/60 text-(--mce-admin-text) focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1">
                          {t('admin.userDetail.managedSubscription.reference')}
                        </label>
                        <input
                          value={managedReference}
                          onChange={(e) => setManagedReference(e.target.value)}
                          placeholder={t('admin.userDetail.managedSubscription.referencePlaceholder')}
                          className="h-9 w-full px-2.5 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) placeholder:text-(--mce-admin-text-muted) focus:outline-none focus:border-(--mce-admin-accent)"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1">
                          {t('admin.userDetail.managedSubscription.note')}
                        </label>
                        <input
                          value={managedNote}
                          onChange={(e) => setManagedNote(e.target.value)}
                          placeholder={t('admin.userDetail.managedSubscription.notePlaceholder')}
                          className="h-9 w-full px-2.5 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) placeholder:text-(--mce-admin-text-muted) focus:outline-none focus:border-(--mce-admin-accent)"
                        />
                      </div>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <label className="flex items-center gap-2 text-xs text-(--mce-admin-text-secondary)">
                    <input
                      type="checkbox"
                      checked={managedNotifyUser}
                      onChange={(e) => setManagedNotifyUser(e.target.checked)}
                      className="h-4 w-4 rounded border-(--mce-admin-border-strong) bg-(--mce-admin-surface-raised) text-(--mce-admin-accent) focus:ring-(--mce-admin-accent)"
                    />
                    {t('admin.userDetail.managedSubscription.notifyUser')}
                  </label>
                  <button
                    disabled={managedAction}
                    onClick={saveManagedSubscription}
                    className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold text-(--mce-admin-text) bg-(--mce-admin-accent) hover:bg-(--mce-admin-accent-hover) rounded-lg disabled:opacity-50 transition-colors"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    {managedAction ? t('admin.userDetail.managedSubscription.saving') : t('admin.userDetail.managedSubscription.button')}
                  </button>
                </div>
              </div>
            </details>
          </div>

          {/* App & Hardware Details Section */}
          <div className="pt-4 border-t border-(--mce-admin-border)">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-(--mce-admin-accent)/15 flex items-center justify-center">
                <Monitor className="w-4 h-4 text-(--mce-admin-accent-bright)" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-(--mce-admin-text) uppercase tracking-wider">App, Hardware & Setup Status</h3>
              </div>
            </div>
            <div className="space-y-1">
              <InfoRow label="App version" value={user.appVersion ? `v${user.appVersion}` : "—"} />
              <InfoRow label="Platform / OS" value={user.appPlatform || "—"} />
              <InfoRow label="Connected devices" value={`${user.devices?.length ?? 0} active device${user.devices?.length === 1 ? "" : "s"}`} />
              <InfoRow label="Hardware paired">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${user.activationMilestones?.devicePaired ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50" : "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)"}`}>
                  {user.activationMilestones?.devicePaired ? "Paired" : "Not paired"}
                </span>
              </InfoRow>
              <InfoRow label="App downloaded">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${user.activationMilestones?.appDownloaded ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50" : "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)"}`}>
                  {user.activationMilestones?.appDownloaded ? "Downloaded" : "Pending"}
                </span>
              </InfoRow>
              <InfoRow label="OBS connected">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${user.activationMilestones?.obsConnected ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50" : "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)"}`}>
                  {user.activationMilestones?.obsConnected ? "Connected" : "Not connected"}
                </span>
              </InfoRow>
              <InfoRow label="First presentation">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${user.activationMilestones?.firstPresentation ? "bg-(--mce-admin-warning)/15 text-(--mce-admin-warning) border border-(--mce-admin-warning)/50" : "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)"}`}>
                  {user.activationMilestones?.firstPresentation ? `Achieved (${user.activationMilestones?.firstPresentationType || "Live"})` : "Pending"}
                </span>
              </InfoRow>
            </div>
          </div>
        </div>

  );
}
