"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { AdminModal } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../../derived";

/** Add or remove credits and transcription hours. Sends the same body as before: amount, unit, action, target, reason. */
export default function CreditsDialog({ user, onPatch, onChanged, notify, onClose }: UserActionProps & { onClose: () => void }) {
  const [amount, setAmount] = useState("5");
  const [action, setAction] = useState<"increase" | "decrease">("increase");
  const [unit, setUnit] = useState<"hours" | "credits">("hours");
  const [target, setTarget] = useState<"purchased" | "included" | "auto">("purchased");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const parsed = parseFloat(amount);
  const valid = !!parsed && parsed > 0;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/credits`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: action === "decrease" ? -parsed : parsed,
          unit,
          action,
          target,
          reason: reason || undefined,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
      const data = await res.json();
      onPatch({ credits: data.credits });
      notify("success", data.message || "Balance adjusted.");
      onChanged();
      onClose();
    } catch (err: any) {
      setError(err?.message || "Could not adjust credits. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminModal
      open
      title="Adjust credits and transcription hours"
      description={<p className="adm-hint">{user.email} has {user.credits.toLocaleString()} credits now.</p>}
      dirty={reason !== "" || amount !== "5"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={`adm-btn ${action === "decrease" ? "adm-btn--danger-solid" : "adm-btn--primary"}`} onClick={() => void submit()} disabled={!valid || busy}>
            {busy ? "Applying…" : `${action === "decrease" ? "Deduct" : "Add"} ${amount || "0"} ${unit}`}
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 14 }}>
        <div>
          <span className="adm-label">Action</span>
          <div className="adm-seg" role="group" aria-label="Action">
            <button type="button" aria-pressed={action === "increase"} className={`adm-seg__item ${action === "increase" ? "adm-seg__item--active" : ""}`} onClick={() => setAction("increase")}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Increase
            </button>
            <button type="button" aria-pressed={action === "decrease"} className={`adm-seg__item ${action === "decrease" ? "adm-seg__item--active" : ""}`} onClick={() => setAction("decrease")}>
              <Minus className="h-3.5 w-3.5" aria-hidden="true" /> Decrease
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="adm-label">Unit</span>
            <div className="adm-seg" role="group" aria-label="Unit">
              {(["hours", "credits"] as const).map((u) => (
                <button key={u} type="button" aria-pressed={unit === u} className={`adm-seg__item ${unit === u ? "adm-seg__item--active" : ""}`} onClick={() => setUnit(u)}>
                  {u === "hours" ? "Hours" : "Credits"}
                </button>
              ))}
            </div>
          </div>
          <label>
            <span className="adm-label">Amount ({unit})</span>
            <input className="adm-input" type="number" min="0.5" step={unit === "hours" ? "0.5" : "1"} value={amount} onChange={(e) => setAmount(e.target.value)} data-autofocus />
          </label>
        </div>
        <label>
          <span className="adm-label">Destination balance</span>
          <select className="adm-input" value={target} onChange={(e) => setTarget(e.target.value as typeof target)}>
            <option value="purchased">Purchased top-up (never expires, recommended)</option>
            <option value="included">Included plan allowance (resets monthly)</option>
            <option value="auto">Auto (deduct from the available balance)</option>
          </select>
        </label>
        <label>
          <span className="adm-label">Audit note (kept in the audit log)</span>
          <input className="adm-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Courtesy bonus, session adjustment" />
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
