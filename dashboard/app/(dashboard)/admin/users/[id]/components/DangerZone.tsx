"use client";

import { useState } from "react";
import { AdminConfirm } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../derived";

/**
 * Account access. Suspend and Unsuspend live here only, with what each one does spelled out.
 * The API takes `{ action }` only, so there is no reason field; there is no delete endpoint for users.
 */
export default function DangerZone({ user, onPatch, notify }: UserActionProps) {
  const suspended = user.accountStatus === "suspended";
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    const action = suspended ? "unsuspend" : "suspend";
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onPatch({ accountStatus: data.accountStatus });
      notify("success", action === "suspend" ? "User account suspended." : "User account unsuspended.");
      setOpen(false);
    } catch (err: any) {
      setError(err?.message || "Could not update account access. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="danger-zone-title" className="adm-card md:col-span-2" style={{ borderColor: "var(--mce-admin-danger)" }}>
      <div className="adm-card__head">
        <h2 id="danger-zone-title" className="adm-card__title">
          Danger zone
        </h2>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16, padding: 16 }}>
        <div style={{ maxWidth: 560 }}>
          <strong>{suspended ? "Unsuspend this account" : "Suspend this account"}</strong>
          <p className="adm-hint" style={{ marginTop: 4 }}>
            {suspended
              ? "The user can sign in and use MakeChurchEazy again. Their plan, credits and data were not changed while suspended."
              : "The user loses access to MakeChurchEazy until you unsuspend the account. Their plan, credits and data are kept. You can undo this at any time."}
          </p>
        </div>
        <button type="button" className={`adm-btn ${suspended ? "" : "adm-btn--danger"}`} onClick={() => setOpen(true)}>
          {suspended ? "Unsuspend user" : "Suspend user"}
        </button>
      </div>
      <AdminConfirm
        open={open}
        title={suspended ? "Unsuspend this user?" : "Suspend this user?"}
        consequences={
          suspended
            ? ["The user can sign in and use MakeChurchEazy again."]
            : ["The user loses access to MakeChurchEazy until you unsuspend the account.", "Their plan, credits and data are kept."]
        }
        target={user.email}
        confirmLabel={suspended ? "Unsuspend user" : "Suspend user"}
        tone={suspended ? "default" : "danger"}
        busy={busy}
        error={error}
        onConfirm={() => void run()}
        onCancel={() => {
          setOpen(false);
          setError("");
        }}
      />
    </section>
  );
}
