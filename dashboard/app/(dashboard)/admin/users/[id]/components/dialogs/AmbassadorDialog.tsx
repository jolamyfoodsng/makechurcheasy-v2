"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AdminModal } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../../derived";

/** Make a user an ambassador for a number of months, with optional credits. */
export default function AmbassadorDialog({ user, defaultCredits, onPatch, onChanged, notify, onClose }: UserActionProps & { defaultCredits: number | null; onClose: () => void }) {
  const t = useTranslations();
  const [duration, setDuration] = useState("6");
  const [credits, setCredits] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const parsedCredits = credits ? parseInt(credits) : undefined;
      const res = await fetch(`/api/admin/users/${user.id}/ambassador`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          durationMonths: parseInt(duration),
          ...(parsedCredits && parsedCredits > 0 ? { credits: parsedCredits } : {}),
          notes: notes || undefined,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
      const data = await res.json();
      onPatch({ plan: "growth", credits: data.ambassador?.creditsGranted ?? user.credits, ambassador: data.ambassador });
      notify("success", t("admin.users.flash.ambassadorGranted"));
      onChanged();
      onClose();
    } catch (err: any) {
      setError(err?.message || t("admin.users.errors.ambassadorGrantFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminModal
      open
      title={t("admin.users.ambassador.title")}
      description={<p className="adm-hint">{t("admin.users.ambassador.description")}</p>}
      dirty={!!credits || !!notes}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => void submit()} disabled={busy || (credits !== "" && parseInt(credits) <= 0)}>
            {busy ? t("admin.users.ambassador.granting") : t("admin.users.ambassador.button")}
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 14 }}>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="adm-label">{t("admin.users.ambassador.duration")}</span>
            <select className="adm-input" value={duration} onChange={(e) => setDuration(e.target.value)} data-autofocus>
              <option value="1">{t("admin.users.ambassador.oneMonth")}</option>
              <option value="3">{t("admin.users.ambassador.threeMonths")}</option>
              <option value="6">{t("admin.users.ambassador.sixMonths")}</option>
              <option value="12">{t("admin.users.ambassador.twelveMonths")}</option>
            </select>
          </label>
          <label>
            <span className="adm-label">{t("admin.users.ambassador.credits")}</span>
            <input className="adm-input" type="number" min="1" value={credits} onChange={(e) => setCredits(e.target.value)} placeholder={defaultCredits ? String(defaultCredits) : ""} />
          </label>
        </div>
        <label>
          <span className="adm-label">{t("admin.users.ambassador.notes")}</span>
          <textarea className="adm-input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("admin.users.ambassador.notesPlaceholder")} />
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
