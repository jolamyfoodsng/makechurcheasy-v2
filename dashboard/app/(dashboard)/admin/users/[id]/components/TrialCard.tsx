"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Shield, Clock, Play, StopCircle, RotateCcw, Minus, Plus, AlertTriangle } from "lucide-react";
import { deriveUserState, statusBadgeClasses, type UserActionProps } from "../derived";
import { formatAdminDate } from "@/components/admin/AdminUi";

export default function TrialCard({ user, onPatch, onChanged, defaultTrialDays }: UserActionProps & { defaultTrialDays: number | null }) {
  const t = useTranslations();
  const { trialExpiry, trialExpired, isTrialActive } = deriveUserState(user);
  const [trialDays, setTrialDays] = useState(defaultTrialDays || 14);
  const [trialReason, setTrialReason] = useState("");
  const [trialAction, setTrialAction] = useState<string | null>(null);
  const [trialMsg, setTrialMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (defaultTrialDays) setTrialDays(defaultTrialDays);
  }, [defaultTrialDays]);

  const performTrialAction = async (action: string, days?: number, reason?: string) => {
    setTrialAction(action);
    setTrialMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/trial`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, days, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setTrialMsg({ type: "success", text: t("admin.userDetail.trial.actionSuccess", { action }) });
      if (data.trial) {
        onPatch({
          trial: data.trial,
          plan: data.trial?.active ? "growth" : user.plan === "growth" && action === "stop" ? "free" : user.plan,
        });
      } else {
        onChanged();
      }
      setTimeout(() => setTrialMsg(null), 4000);
      return true;
    } catch (err: any) {
      setTrialMsg({ type: "error", text: err?.message || t("admin.userDetail.trial.actionFailed", { action }) });
      return false;
    } finally {
      setTrialAction(null);
    }
  };

  return (
    <>
        {/* Trial Management Card */}
        <details className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6 md:col-span-2">
          <summary className="flex cursor-pointer list-none items-start gap-3 [&::-webkit-details-marker]:hidden">
            <div className="w-8 h-8 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center">
              <Clock className="w-4 h-4 text-(--mce-admin-accent-bright)" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-(--mce-admin-text)">{t('admin.userDetail.trial.title')}</h2>
              <p className="mt-1 text-xs text-(--mce-admin-text-muted)">
                {isTrialActive
              ? t('admin.userDetail.trial.activeDescription')
              : user.trial
                ? `${t('admin.userDetail.trial.title')} ${user.trial.status || "inactive"}`
                : t('admin.userDetail.trial.noTrialRecord')}
              </p>
            </div>
          </summary>
          <div className="pt-4">

          {trialMsg && (
            <div
              className={`mb-4 px-4 py-2.5 rounded-xl text-sm flex items-center gap-2 ${trialMsg.type === "success"
                ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50"
                : "bg-(--mce-admin-danger)/15 text-(--mce-admin-danger) border border-(--mce-admin-danger)/50"
                }`}
            >
              {trialMsg.type === "success" ? (
                <Play className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              {trialMsg.text}
            </div>
          )}

          {user.trial && (
            <div className="mb-4 grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                  {t('common.status')}
                </p>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusBadgeClasses(!!isTrialActive, !!trialExpired)}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isTrialActive ? "bg-(--mce-admin-success)" : trialExpired ? "bg-(--mce-admin-danger)" : "bg-(--mce-admin-surface-hover)"}`} />
                  {isTrialActive
                    ? t('common.active')
                    : trialExpired
                      ? t('admin.userDetail.trial.expired')
                      : user.trial.status || t('admin.userDetail.trial.inactive')}
                </span>
              </div>
              {user.trial.startedAt && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.trial.started')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary)">
                    {formatAdminDate(user.trial.startedAt, { time: false })}
                  </p>
                </div>
              )}
              {trialExpiry && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.trial.expires')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary)">
                    {formatAdminDate(trialExpiry, { time: false })}
                  </p>
                </div>
              )}
              {user.trial.durationDays != null && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.trial.duration')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary)">
                    {t('admin.userDetail.trial.days', { count: user.trial.durationDays })}
                  </p>
                </div>
              )}
            </div>
          )}

          {user.trial?.extendedDays != null && user.trial.extendedDays !== 0 && (
            <div className="mb-4 text-xs text-(--mce-admin-text-secondary)">
              Extended by <span className="font-semibold text-(--mce-admin-text)">{user.trial.extendedDays}</span> days
              {user.trial.extensionCount
                ? ` (${user.trial.extensionCount}x)`
                : ""}
            </div>
          )}

          {/* Trial Actions */}
          {user.role === "admin" ? (
            <div className="pt-3 border-t border-(--mce-admin-border) flex items-center gap-2 text-xs text-(--mce-admin-text-secondary)">
              <Shield className="w-4 h-4 text-(--mce-admin-accent-bright)" />
              <span>Admin users have full system access and do not require trial management.</span>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-(--mce-admin-border)">
                {/* Extend */}
                {isTrialActive && (
                  <>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={trialDays}
                        onChange={(e) => setTrialDays(Number(e.target.value))}
                        className="h-8 w-16 px-2 text-xs text-center border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) focus:outline-none focus:ring-2 focus:ring-(--mce-admin-accent)/30 focus:border-(--mce-admin-accent) transition-colors"
                      />
                      <button
                        disabled={trialAction === "extend"}
                        onClick={() => performTrialAction("extend", trialDays)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-(--mce-admin-text) bg-(--mce-admin-accent) hover:bg-(--mce-admin-accent-hover) rounded-lg disabled:opacity-50 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t('admin.userDetail.trial.extend')}
                      </button>
                    </div>

                    {/* Reduce */}
                    <button
                      disabled={trialAction === "reduce"}
                      onClick={() => performTrialAction("reduce", trialDays)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-(--mce-admin-text-secondary) border border-(--mce-admin-border) hover:bg-(--mce-admin-surface-hover) rounded-lg disabled:opacity-50 transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" />
                      {t('admin.userDetail.trial.reduce')}
                    </button>

                    {/* Stop */}
                    <button
                      disabled={trialAction === "stop"}
                      onClick={() => performTrialAction("stop", undefined, trialReason || "Stopped by admin")}
                      className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-(--mce-admin-text) bg-(--mce-admin-danger) hover:bg-(--mce-admin-danger)/85 rounded-lg disabled:opacity-50 transition-colors"
                    >
                      <StopCircle className="w-3.5 h-3.5" />
                      {t('admin.userDetail.trial.stopTrial')}
                    </button>

                    {/* Expire immediately for support/testing */}
                    <button
                      disabled={trialAction === "expire"}
                      onClick={() => performTrialAction("expire", undefined, "Expired by admin")}
                      className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-(--mce-admin-danger) border border-(--mce-admin-danger)/50 hover:bg-(--mce-admin-danger)/15 rounded-lg disabled:opacity-50 transition-colors"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {t('admin.userDetail.trial.expire')}
                    </button>
                  </>
                )}

                {/* Restart */}
                <div className="flex items-center gap-2">
                  <label className="text-xs text-(--mce-admin-text-muted)" htmlFor="trial-duration-days">
                    New trial
                  </label>
                  <input
                    id="trial-duration-days"
                    type="number"
                    min={1}
                    max={365}
                    value={trialDays}
                    onChange={(e) => setTrialDays(Number(e.target.value))}
                    className="h-8 w-16 px-2 text-xs text-center border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) focus:outline-none focus:ring-2 focus:ring-(--mce-admin-accent)/30 focus:border-(--mce-admin-accent) transition-colors"
                    aria-label="Duration in days for a manually started or restarted trial"
                  />
                  <span className="text-xs text-(--mce-admin-text-muted)">days</span>
                </div>
                <button
                  disabled={trialAction === "restart" || trialAction === "start"}
                  onClick={() => performTrialAction(isTrialActive ? "restart" : "start", trialDays)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-(--mce-admin-text-secondary) border border-(--mce-admin-border) hover:bg-(--mce-admin-surface-hover) rounded-lg disabled:opacity-50 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {isTrialActive ? t('admin.userDetail.trial.restart') : t('admin.userDetail.trial.startTrial')}
                </button>

                {/* Expire (if trial exists but not active) */}
                {user.trial && !isTrialActive && user.trial.status !== "expired" && (
                  <button
                    disabled={trialAction === "expire"}
                    onClick={() => performTrialAction("expire")}
                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-(--mce-admin-text) bg-(--mce-admin-danger) hover:bg-(--mce-admin-danger)/85 rounded-lg disabled:opacity-50 transition-colors"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t('admin.userDetail.trial.expire')}
                  </button>
                )}
              </div>

              <p className="mt-3 text-xs text-(--mce-admin-text-muted)">
                Starting or restarting here is an explicit admin grant. Account switching and sign-in do not renew a trial.
              </p>

              {/* Stop reason input */}
              {isTrialActive && (
                <div className="mt-3">
                  <input
                    type="text"
                    value={trialReason}
                    onChange={(e) => setTrialReason(e.target.value)}
                    placeholder={t('admin.userDetail.trial.stopReason')}
                    className="h-8 w-full px-3 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) placeholder:text-(--mce-admin-text-muted) focus:outline-none focus:ring-2 focus:ring-(--mce-admin-accent)/30 focus:border-(--mce-admin-accent) transition-colors"
                  />
                </div>
              )}
            </>
          )}
          </div>
        </details>

    </>
  );
}
