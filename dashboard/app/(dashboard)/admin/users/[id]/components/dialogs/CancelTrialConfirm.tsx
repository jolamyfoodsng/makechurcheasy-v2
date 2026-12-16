"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AdminConfirm } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../../derived";

export default function CancelTrialConfirm({ user, onPatch, onChanged, notify, onClose }: UserActionProps & { onClose: () => void }) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/trial`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
      const data = await res.json();
      onPatch({ plan: "free", ...(data.credits !== undefined ? { credits: data.credits } : {}), trial: { ...(user.trial || {}), active: false } });
      notify("success", t("admin.users.flash.trialCancelled"));
      onChanged();
      onClose();
    } catch (err: any) {
      setError(err?.message || t("admin.users.errors.cancelTrialFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminConfirm
      open
      title={t("admin.users.cancelTrial.title")}
      consequences={[t("admin.users.cancelTrial.description"), t("admin.users.cancelTrial.warning")]}
      target={user.email}
      confirmLabel={t("admin.users.cancelTrial.button")}
      tone="danger"
      busy={busy}
      error={error}
      onConfirm={() => void run()}
      onCancel={onClose}
    />
  );
}
