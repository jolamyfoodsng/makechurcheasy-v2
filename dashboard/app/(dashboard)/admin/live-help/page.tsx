"use client";

import { useEffect, useState } from "react";
import { AdminPage, AdminBanner, useAdminToast } from "@/components/admin/AdminUi";

interface Slot { id: string; label: string; link: string }
interface Booking { slotId: string; topic: string; count: number }

const TOPIC_LABEL: Record<string, string> = {
  setup: "new, need setup help",
  problem: "something isn't working",
  question: "have a question",
  other: "something else (see their page)",
};

export default function LiveHelpAdminPage() {
  const toast = useAdminToast();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/live-sessions", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Could not load live help settings");
        setSlots(data.slots);
        setBookings(data.bookings);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load"))
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true);
    try {
      const links = Object.fromEntries(slots.map((s) => [s.id, s.link.trim()]));
      const res = await fetch("/api/admin/live-sessions", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ links }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save");
      toast.notify("success", "Google Meet links saved.");
    } catch (err) {
      toast.notify("error", err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  const missing = slots.filter((s) => !s.link.trim());

  return (
    <AdminPage
      title="Live help"
      description="The weekly Google Meet sessions shown on every dashboard. Paste one Meet link per session; people who book get it by email, and a reminder an hour before."
      actions={<button className="adm-btn adm-btn--primary" onClick={save} disabled={saving || loading}>{saving ? "Saving…" : "Save links"}</button>}
    >
      {toast.toasts}
      {error ? <AdminBanner tone="danger">{error}</AdminBanner> : null}
      {!loading && missing.length > 0 ? (
        <AdminBanner tone="warning">
          {missing.length} session{missing.length === 1 ? " has" : "s have"} no Meet link yet. People can still book, but reminders are held until the link is added.
        </AdminBanner>
      ) : null}

      <section className="adm-card" style={{ marginTop: 16 }}>
        <div className="adm-card__head"><div className="adm-card__title">Google Meet links</div></div>
        <div style={{ padding: 20, display: "grid", gap: 16 }}>
          {slots.map((slot) => {
            const count = bookings.filter((b) => b.slotId === slot.id).reduce((sum, b) => sum + b.count, 0);
            return (
              <div key={slot.id} style={{ display: "grid", gap: 6 }}>
                <label className="adm-label" htmlFor={`link-${slot.id}`}>
                  {slot.label}{count > 0 ? ` · ${count} booked this week` : ""}
                </label>
                <input
                  id={`link-${slot.id}`}
                  className="adm-input"
                  placeholder="https://meet.google.com/abc-defg-hij"
                  value={slot.link}
                  onChange={(e) => setSlots((current) => current.map((s) => (s.id === slot.id ? { ...s, link: e.target.value } : s)))}
                />
              </div>
            );
          })}
        </div>
      </section>

      {bookings.length > 0 ? (
        <section className="adm-card" style={{ marginTop: 16 }}>
          <div className="adm-card__head"><div className="adm-card__title">Who needs what (upcoming)</div></div>
          <div style={{ padding: 20, display: "grid", gap: 6 }}>
            {bookings.map((b, i) => {
              const slot = slots.find((s) => s.id === b.slotId);
              return <div key={i}>{slot?.label || b.slotId}: {b.count} {TOPIC_LABEL[b.topic] || b.topic}</div>;
            })}
          </div>
        </section>
      ) : null}
    </AdminPage>
  );
}
