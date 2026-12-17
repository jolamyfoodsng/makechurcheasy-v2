"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminLoadError } from "@/components/admin/AdminUi";
import { Clock, RefreshCw, Repeat, Video } from "lucide-react";
import { formatRelativeTime } from "../types";

interface LiveHelpBooking {
  id: string;
  slotLabel: string;
  startsAt: string;
  topic: string;
  note: string;
  weekly: boolean;
  createdAt: string;
  upcoming: boolean;
}

const TOPIC_LABEL: Record<string, string> = {
  setup: "New, needs setup help",
  problem: "Something isn't working",
  question: "Has a question",
  other: "Other",
};

function whenText(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export default function LiveHelpTab({ userId, onTotal }: { userId: string; onTotal?: (total: number) => void }) {
  const [bookings, setBookings] = useState<LiveHelpBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch(`/api/admin/users/${userId}/live-help`, { credentials: "include" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const data = await res.json();
      setBookings(data.registrations || []);
      onTotal?.(data.total || 0);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "The request failed.");
    } finally {
      setLoading(false);
    }
  }, [userId, onTotal]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-label="Live help bookings" className="space-y-4">
      <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-(--mce-admin-border)">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-(--mce-admin-accent)/15 border border-(--mce-admin-accent)/30 flex items-center justify-center text-(--mce-admin-accent-bright)">
              <Video className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-(--mce-admin-text) flex items-center gap-2">
                Live help
                <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                  {bookings.length} booked
                </span>
              </h2>
              <p className="text-xs text-(--mce-admin-text-secondary)">
                Every live help session this person has booked, with what they said they needed
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-(--mce-admin-text) bg-(--mce-admin-surface-raised) hover:bg-(--mce-admin-surface-hover) border border-(--mce-admin-border) rounded-lg transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        </div>

        <div className="mt-4">
          {loadError ? (
            <AdminLoadError what="live help bookings" message={loadError} onRetry={() => void load()} />
          ) : loading && bookings.length === 0 ? (
            <div className="py-12 text-center text-(--mce-admin-text-secondary)">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-(--mce-admin-accent-bright) mb-2" />
              <p className="text-xs">Loading bookings...</p>
            </div>
          ) : bookings.length === 0 ? (
            <div className="py-12 text-center text-(--mce-admin-text-secondary)">
              <Video className="w-8 h-8 mx-auto text-(--mce-admin-text-muted) mb-2" />
              <p className="text-sm font-semibold text-(--mce-admin-text)">No live help booked</p>
              <p className="text-xs text-(--mce-admin-text-secondary) mt-1">This person has not booked a live help session yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-(--mce-admin-border) border border-(--mce-admin-border) rounded-xl overflow-hidden">
              {bookings.map((b) => (
                <div key={b.id} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-(--mce-admin-text)">{whenText(b.startsAt)}</span>
                    <span className="text-xs text-(--mce-admin-text-secondary)">{b.slotLabel}</span>
                    <span
                      className={`inline-flex items-center text-xs px-2 py-0.5 rounded-full font-semibold border ${
                        b.upcoming
                          ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border-(--mce-admin-success)/50"
                          : "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border-(--mce-admin-border)"
                      }`}
                    >
                      {b.upcoming ? "Upcoming" : "Done"}
                    </span>
                    {b.weekly && (
                      <span className="inline-flex items-center gap-1 text-xs text-(--mce-admin-text-secondary)">
                        <Repeat className="w-3 h-3" aria-hidden="true" /> Repeats weekly
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-(--mce-admin-text-secondary)">
                    <span className="inline-flex items-center text-xs font-semibold text-(--mce-admin-text) bg-(--mce-admin-surface-raised) border border-(--mce-admin-border) px-2 py-0.5 rounded">
                      {TOPIC_LABEL[b.topic] || b.topic}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3 text-(--mce-admin-text-muted)" aria-hidden="true" />
                      Booked {formatRelativeTime(b.createdAt)}
                    </span>
                  </div>
                  {b.note && (
                    <p className="whitespace-pre-wrap break-words text-sm text-(--mce-admin-text) bg-(--mce-admin-surface-raised) border border-(--mce-admin-border) rounded-lg px-3 py-2">
                      {b.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
