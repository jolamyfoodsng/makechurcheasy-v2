"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminLoadError, describeAdminError, useAdminToast } from "@/components/admin/AdminUi";

interface HoursSettings { enabled: boolean; packHours: number; packPriceNGN: number }

/** What churches pay for extra multi-stream hours. */
export function MultistreamHoursPrice() {
  const [saved, setSaved] = useState<HoursSettings | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [hours, setHours] = useState("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { toasts, notify } = useAdminToast();

  const show = (settings: HoursSettings) => {
    setSaved(settings);
    setEnabled(settings.enabled);
    setHours(String(settings.packHours));
    setPrice(String(settings.packPriceNGN));
  };

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/admin/multistream/hours", { credentials: "include", cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(describeAdminError(body.error, response.status, "Could not load the price"));
      show(body.settings);
    } catch (cause) {
      setError(describeAdminError(cause, undefined, "Could not load the price"));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const changed = saved && (enabled !== saved.enabled || Number(hours) !== saved.packHours || Number(price) !== saved.packPriceNGN);

  const save = async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/multistream/hours", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, packHours: Number(hours), packPriceNGN: Number(price) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(describeAdminError(body.error, response.status, "Could not save the price"));
      show(body.settings);
      notify("success", "Saved. Churches see it within a minute.");
    } catch (cause) {
      notify("error", describeAdminError(cause, undefined, "Could not save the price"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="adm-card" style={{ marginBottom: 24 }}>
      <div className="adm-card__head">
        <div>
          <h2 className="adm-card__title">Extra hours price</h2>
          <p className="adm-hint">Churches can also buy 2 or 4 packs at once. Other currencies are converted at the current rate.</p>
        </div>
      </div>
      {error ? <AdminLoadError what="the extra hours price" message={error} onRetry={() => void load()} /> : (
        <form
          onSubmit={(event) => { event.preventDefault(); void save(); }}
          style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 16, padding: 16 }}
        >
          <label className="adm-hint" style={{ display: "grid", gap: 4 }}>
            Hours in a pack
            <input className="adm-input" type="number" min={1} max={500} step={1} required value={hours} onChange={(event) => setHours(event.target.value)} disabled={!saved} style={{ width: 130 }} />
          </label>
          <label className="adm-hint" style={{ display: "grid", gap: 4 }}>
            Price (₦)
            <input className="adm-input" type="number" min={100} max={1000000} step={1} required value={price} onChange={(event) => setPrice(event.target.value)} disabled={!saved} style={{ width: 150 }} />
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40 }}>
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} disabled={!saved} />
            On sale
          </label>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={!changed || busy}>{busy ? "Saving…" : "Save price"}</button>
        </form>
      )}
      {toasts}
    </section>
  );
}
