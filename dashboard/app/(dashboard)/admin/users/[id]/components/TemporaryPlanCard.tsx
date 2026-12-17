"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Clock, Play, StopCircle, AlertTriangle } from "lucide-react";
import { deriveUserState, statusBadgeClasses, type UserActionProps } from "../derived";
import { formatAdminDate } from "@/components/admin/AdminUi";

export default function TemporaryPlanCard({ user, onPatch }: UserActionProps) {
  const t = useTranslations();
  const { isTemporaryPlanActive, temporaryPlanExpiresAt } = deriveUserState(user);
  const [tempPlan, setTempPlan] = useState(user.plan === "free" ? "growth" : "free");
  const [tempDurationDays, setTempDurationDays] = useState("30");
  const [tempReason, setTempReason] = useState("");
  const [tempAction, setTempAction] = useState<"save" | "end" | null>(null);
  const [tempMsg, setTempMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const saveTemporaryPlan = async () => {
    const durationDays = parseInt(tempDurationDays, 10);
    if (!durationDays || durationDays <= 0) return;
    setTempAction("save");
    setTempMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/temporary-plan`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: tempPlan, durationDays, reason: tempReason || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onPatch({ plan: data.plan, credits: data.credits ?? user.credits, adminTemporaryPlan: data.adminTemporaryPlan });
      setTempMsg({
        type: "success",
        text: data.emailSent ? t("admin.userDetail.temporaryPlan.savedEmail") : t("admin.userDetail.temporaryPlan.saved"),
      });
      setTempReason("");
      setTimeout(() => setTempMsg(null), 4000);
    } catch (err: any) {
      setTempMsg({ type: "error", text: err?.message || t("admin.userDetail.temporaryPlan.failed") });
    } finally {
      setTempAction(null);
    }
  };

  const endTemporaryPlan = async () => {
    setTempAction("end");
    setTempMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/temporary-plan`, { method: "DELETE", credentials: "include" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onPatch({ plan: "free", credits: data.credits ?? user.credits, adminTemporaryPlan: data.adminTemporaryPlan });
      setTempMsg({ type: "success", text: t("admin.userDetail.temporaryPlan.ended") });
      setTimeout(() => setTempMsg(null), 4000);
    } catch (err: any) {
      setTempMsg({ type: "error", text: err?.message || t("admin.userDetail.temporaryPlan.endFailed") });
    } finally {
      setTempAction(null);
    }
  };

  return (
    <>
        {/* Temporary Plan Card */}
        <details className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6 md:col-span-2">
          <summary className="flex cursor-pointer list-none items-start gap-3 [&::-webkit-details-marker]:hidden">
            <div className="w-8 h-8 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center">
              <Clock className="w-4 h-4 text-(--mce-admin-accent-bright)" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-(--mce-admin-text)">{t('admin.userDetail.temporaryPlan.title')}</h2>
              <p className="mt-1 text-xs text-(--mce-admin-text-muted)">{isTemporaryPlanActive ? `${user.adminTemporaryPlan?.plan || "Temporary"} plan until ${temporaryPlanExpiresAt?.toLocaleDateString() || "—"}` : "Set time-limited access or return the account to Free."}</p>
            </div>
          </summary>
          <div className="pt-4">

          {tempMsg && (
            <div
              className={`mb-4 px-4 py-2.5 rounded-xl text-sm flex items-center gap-2 ${tempMsg.type === "success"
                ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50"
                : "bg-(--mce-admin-danger)/15 text-(--mce-admin-danger) border border-(--mce-admin-danger)/50"
                }`}
            >
              {tempMsg.type === "success" ? (
                <Play className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              {tempMsg.text}
            </div>
          )}

          {user.adminTemporaryPlan && (
            <div className="mb-4 grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                  {t('common.status')}
                </p>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusBadgeClasses(isTemporaryPlanActive, !!user.adminTemporaryPlan.endedAt)}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isTemporaryPlanActive ? "bg-(--mce-admin-success)" : "bg-(--mce-admin-surface-hover)"}`} />
                  {isTemporaryPlanActive ? t('common.active') : t('admin.userDetail.temporaryPlan.inactive')}
                </span>
              </div>
              {user.adminTemporaryPlan.plan && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.temporaryPlan.plan')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary) capitalize">
                    {user.adminTemporaryPlan.plan}
                  </p>
                </div>
              )}
              {temporaryPlanExpiresAt && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.temporaryPlan.expires')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary)">
                    {formatAdminDate(temporaryPlanExpiresAt, { time: false })}
                  </p>
                </div>
              )}
              <div>
                <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                  {t('admin.userDetail.temporaryPlan.returnsTo')}
                </p>
                <p className="text-sm font-medium text-(--mce-admin-text-secondary)">Free</p>
              </div>
            </div>
          )}

          {isTemporaryPlanActive ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-(--mce-admin-border)">
              <p className="text-xs text-(--mce-admin-text-muted)">
                {t('admin.userDetail.temporaryPlan.activeNotice')}
              </p>
              <button
                disabled={tempAction === "end"}
                onClick={endTemporaryPlan}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-(--mce-admin-text) bg-(--mce-admin-danger) hover:bg-(--mce-admin-danger)/85 rounded-lg disabled:opacity-50 transition-colors"
              >
                <StopCircle className="w-3.5 h-3.5" />
                {tempAction === "end" ? t('admin.userDetail.temporaryPlan.ending') : t('admin.userDetail.temporaryPlan.endNow')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-[1fr_120px] gap-3 pt-2 border-t border-(--mce-admin-border)">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1.5">
                    {t('admin.userDetail.temporaryPlan.plan')}
                  </label>
                  <select
                    value={tempPlan}
                    onChange={(e) => setTempPlan(e.target.value)}
                    className="h-10 w-full px-3 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) focus:outline-none focus:ring-2 focus:ring-(--mce-admin-accent)/30 focus:border-(--mce-admin-accent) transition-colors"
                  >
                    <option value="free">Free</option>
                    <option value="basic">Basic</option>
                    <option value="growth">Growth</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1.5">
                    {t('admin.userDetail.temporaryPlan.duration')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={tempDurationDays}
                    onChange={(e) => setTempDurationDays(e.target.value)}
                    className="h-10 w-full px-3 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) focus:outline-none focus:ring-2 focus:ring-(--mce-admin-accent)/30 focus:border-(--mce-admin-accent) transition-colors"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-(--mce-admin-text-secondary) mb-1.5">
                    {t('admin.userDetail.temporaryPlan.reason')}
                  </label>
                  <input
                    type="text"
                    value={tempReason}
                    onChange={(e) => setTempReason(e.target.value)}
                    placeholder={t('admin.userDetail.temporaryPlan.reasonPlaceholder')}
                    className="h-10 w-full px-3 text-xs border border-(--mce-admin-border) rounded-lg bg-(--mce-admin-surface-raised) text-(--mce-admin-text) placeholder:text-(--mce-admin-text-muted) focus:outline-none focus:ring-2 focus:ring-(--mce-admin-accent)/30 focus:border-(--mce-admin-accent) transition-colors"
                  />
                </div>
              </div>
              <div className="flex items-end">
                <button
                  disabled={tempAction === "save" || !tempDurationDays || parseInt(tempDurationDays) <= 0}
                  onClick={saveTemporaryPlan}
                  className="h-10 w-full inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-(--mce-admin-text) bg-(--mce-admin-accent) hover:bg-(--mce-admin-accent-hover) rounded-lg disabled:opacity-50 transition-colors"
                >
                  {tempAction === "save" ? t('admin.userDetail.temporaryPlan.saving') : t('admin.userDetail.temporaryPlan.button')}
                </button>
              </div>
            </div>
          )}
          </div>
        </details>

    </>
  );
}
