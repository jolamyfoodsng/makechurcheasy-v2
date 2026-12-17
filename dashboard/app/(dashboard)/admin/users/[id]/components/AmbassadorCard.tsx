"use client";

import { useState } from "react";
import { AdminConfirm, formatAdminDate } from "@/components/admin/AdminUi";
import { statusBadgeClasses, type UserActionProps } from "../derived";
import { useTranslations } from "next-intl";
import { Crown, Trash2 } from "lucide-react";

export default function AmbassadorCard({ user, onPatch, onChanged, notify }: UserActionProps) {
  const t = useTranslations();
  const [ambassadorLoading, setAmbassadorLoading] = useState(false);
  const [ambassadorError, setAmbassadorError] = useState("");
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const handleRevokeAmbassador = async () => {
    setAmbassadorLoading(true);
    setAmbassadorError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/ambassador`, { method: "DELETE", credentials: "include" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to remove ambassador");
      onPatch({ ambassador: undefined, plan: data.revertedPlan || user.plan });
      notify("success", "Ambassador status removed.");
      setConfirmRevoke(false);
      onChanged();
    } catch (err: any) {
      setAmbassadorError(err?.message || "Failed to remove ambassador");
    } finally {
      setAmbassadorLoading(false);
    }
  };

  return (
    <>
        {/* Ambassador Card */}
        {user.ambassador && (
          <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6 md:col-span-2">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-xl bg-(--mce-admin-warning)/15 flex items-center justify-center">
                <Crown className="w-4 h-4 text-(--mce-admin-warning)" />
              </div>
              <h2 className="text-sm font-semibold text-(--mce-admin-text)">{t('admin.userDetail.ambassador.title')}</h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-2">
              <div>
                <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                  {t('common.status')}
                </p>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusBadgeClasses(user.ambassador.active)}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${user.ambassador.active ? "bg-(--mce-admin-success)" : "bg-(--mce-admin-surface-hover)"}`} />
                  {user.ambassador.active ? t('common.active') : t('admin.userDetail.ambassador.expiredRevoked')}
                </span>
              </div>
              {user.ambassador.grantedAt && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.ambassador.granted')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary)">
                    {formatAdminDate(user.ambassador.grantedAt, { time: false })}
                  </p>
                </div>
              )}
              {user.ambassador.expiresAt && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.ambassador.expires')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary)">
                    {formatAdminDate(user.ambassador.expiresAt, { time: false })}
                  </p>
                </div>
              )}
              {user.ambassador.creditsGranted != null && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.ambassador.creditsGranted')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary)">
                    {user.ambassador.creditsGranted.toLocaleString()}
                  </p>
                </div>
              )}
              {user.ambassador.previousPlan && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.ambassador.previousPlan')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary)">
                    {user.ambassador.previousPlan}
                  </p>
                </div>
              )}
              {user.ambassador.notes && (
                <div>
                  <p className="text-xs text-(--mce-admin-text-muted) uppercase tracking-wide mb-1">
                    {t('admin.userDetail.ambassador.notes')}
                  </p>
                  <p className="text-sm font-medium text-(--mce-admin-text-secondary)">
                    {user.ambassador.notes}
                  </p>
                </div>
              )}
            </div>
            <div className="mt-4 pt-3 border-t border-(--mce-admin-border) flex items-center justify-between">
              {ambassadorError ? (
                <span className="text-xs text-(--mce-admin-danger)">{ambassadorError}</span>
              ) : (
                <span className="text-xs text-(--mce-admin-text-muted)">Remove ambassador status and revert to previous plan.</span>
              )}
              <button
                type="button"
                disabled={ambassadorLoading}
                onClick={() => setConfirmRevoke(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-(--mce-admin-danger) border border-(--mce-admin-danger)/30 hover:bg-(--mce-admin-danger)/10 rounded-lg transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {ambassadorLoading ? "Removing..." : "Remove Ambassador"}
              </button>
            </div>
          </div>
        )}
      <AdminConfirm
        open={confirmRevoke}
        title="Remove ambassador status?"
        consequences={["The ambassador badge is removed.", "The account returns to the plan it had before it became an ambassador."]}
        target={user.email}
        confirmLabel="Remove ambassador"
        tone="danger"
        busy={ambassadorLoading}
        error={ambassadorError}
        onConfirm={() => void handleRevokeAmbassador()}
        onCancel={() => setConfirmRevoke(false)}
      />
    </>
  );
}
