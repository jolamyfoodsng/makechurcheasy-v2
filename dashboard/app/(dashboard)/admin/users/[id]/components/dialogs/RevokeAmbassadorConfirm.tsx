"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AdminConfirm } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../../derived";

export default function RevokeAmbassadorConfirm({ user, onPatch, onChanged, notify, onClose }: UserActionProps & { onClose: () => void }) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/ambassador`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
      const data = await res.json();
      onPatch({
        plan: data.revertedPlan,
        ...(data.credits !== undefined ? { credits: data.credits } : {}),
        ambassador: { ...(user.ambassador || {}), active: false },
      });
      notify("success", t("admin.users.flash.ambassadorRevoked", { plan: data.revertedPlan }));
      onChanged();
      onClose();
    } catch (err: any) {
      setError(err?.message || t("admin.users.errors.ambassadorRevokeFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminConfirm
      open
      title={t("admin.users.actions.revokeAmbassador")}
      consequences={[
        "The ambassador badge is removed.",
        "The account returns to the plan the server selects as its previous plan.",
        "Credits update to the result of the revoke.",
      ]}
      target={`${user.name || t("common.unnamed")} · ${user.email}`}
      confirmLabel={t("admin.users.actions.revokeAmbassador")}
      tone="danger"
      busy={busy}
      error={error}
      onConfirm={() => void run()}
      onCancel={onClose}
    />
  );
}
