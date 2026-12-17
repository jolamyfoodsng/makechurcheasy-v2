"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AdminConfirm } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../../derived";

export default function EndTemporaryPlanConfirm({ user, onPatch, onChanged, notify, onClose }: UserActionProps & { onClose: () => void }) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/temporary-plan`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
      const data = await res.json();
      onPatch({ plan: "free", ...(data.credits !== undefined ? { credits: data.credits } : {}), adminTemporaryPlan: data.adminTemporaryPlan });
      notify("success", t("admin.users.flash.temporaryPlanEnded"));
      onChanged();
      onClose();
    } catch (err: any) {
      setError(err?.message || t("admin.users.errors.temporaryPlanEndFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminConfirm
      open
      title={t("admin.users.temporaryPlan.endTitle")}
      consequences={[t("admin.users.temporaryPlan.endDescription"), t("admin.users.temporaryPlan.endWarning")]}
      target={user.email}
      confirmLabel={t("admin.users.temporaryPlan.endButton")}
      tone="danger"
      busy={busy}
      error={error}
      onConfirm={() => void run()}
      onCancel={onClose}
    />
  );
}
