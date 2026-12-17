"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { AdminLoadError, AdminPage, AdminSkeleton, AdminTableSkeleton, formatAdminDate } from "@/components/admin/AdminUi";

type EventType = "license_tamper" | "device_limit" | "license_unsigned";

interface SecurityEvent {
  _id: string;
  type: EventType | string;
  userId: string | null;
  deviceId: string | null;
  reason: string | null;
  appVersion: string;
  ip: string;
  details?: Record<string, unknown>;
  createdAt: string | null;
}

interface TopUser {
  userId: string;
  count: number;
  lastAt: string | null;
  types: string[];
}

const TYPE_META: Record<string, { label: string; hint: string; badge: string }> = {
  license_tamper: {
    label: "License tamper",
    hint: "The desktop app rejected a license signature or found it altered.",
    badge: "adm-badge--danger",
  },
  license_unsigned: {
    label: "Unsigned license",
    hint: "The server could not sign a license response (signing key missing).",
    badge: "adm-badge--warning",
  },
  device_limit: {
    label: "Device limit",
    hint: "An account tried to use more devices than its plan allows.",
    badge: "adm-badge--info",
  },
};

const DAY_OPTIONS = [1, 7, 30, 90];

function typeMeta(type: string) {
  return TYPE_META[type] ?? { label: type, hint: "", badge: "" };
}

export default function AdminSecurityEventsPage() {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [topUsers, setTopUsers] = useState<TopUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [type, setType] = useState("");
  const [days, setDays] = useState(7);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ days: String(days), limit: "200" });
      if (type) qs.set("type", type);
      const res = await fetch(`/api/admin/security-events?${qs.toString()}`, { credentials: "include" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const data = await res.json();
      setEvents(Array.isArray(data.events) ? data.events : []);
      setTopUsers(Array.isArray(data.topUsers) ? data.topUsers : []);
      setUpdatedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request failed.");
      setEvents([]);
      setTopUsers([]);
    } finally {
      setLoading(false);
    }
  }, [type, days]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const updatedLabel = (() => {
    if (!updatedAt) return "Not loaded yet";
    const secs = Math.max(0, Math.round((now - updatedAt) / 1000));
    return secs < 5 ? "Updated just now" : secs < 60 ? `Updated ${secs}s ago` : `Updated ${Math.floor(secs / 60)}m ago`;
  })();

  return (
    <AdminPage
      title="Security events"
      description="Licence tampering, unsigned responses, and device-limit hits reported by the apps. Repeats from the same device are collapsed to one entry per hour."
      actions={
        <>
          <span className="adm-hint" aria-live="polite">
            {updatedLabel}
          </span>
          <button type="button" className="adm-btn" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </>
      }
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
        <select value={type} onChange={(e) => setType(e.target.value)} className="adm-input" style={{ width: "auto" }} aria-label="Event type">
          <option value="">All types</option>
          {Object.entries(TYPE_META).map(([value, meta]) => (
            <option key={value} value={value}>
              {meta.label}
            </option>
          ))}
        </select>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="adm-input" style={{ width: "auto" }} aria-label="Time range">
          {DAY_OPTIONS.map((d) => (
            <option key={d} value={d}>
              {d === 1 ? "Last 24 hours" : `Last ${d} days`}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <AdminLoadError what="security events" message={error} onRetry={() => void load()} />
      ) : (
        <div style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", alignItems: "start" }}>
          <div className="adm-card" style={{ overflow: "hidden" }}>
            <div className="adm-card__head" style={{ display: "block" }}>
              <h2 className="adm-card__title">Most flagged accounts</h2>
              <p className="adm-hint">Highest event counts in this range</p>
            </div>
            {loading ? (
              <div style={{ padding: 16, display: "grid", gap: 10 }} role="status" aria-label="Loading">
                <AdminSkeleton height={40} />
                <AdminSkeleton height={40} />
                <AdminSkeleton height={40} />
              </div>
            ) : topUsers.length === 0 ? (
              <p className="adm-empty">No flagged accounts.</p>
            ) : (
              <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                {topUsers.map((u) => (
                  <li key={u.userId} style={{ padding: "12px 16px", borderBottom: "1px solid var(--mce-admin-border)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                      <Link href={`/admin/users/${u.userId}`} style={{ color: "var(--mce-admin-accent-bright)", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis" }}>
                        {u.userId}
                      </Link>
                      <span style={{ fontWeight: 600, color: "var(--mce-admin-text)" }}>{u.count}</span>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                      {u.types.map((t) => (
                        <span key={t} className={`adm-badge ${typeMeta(t).badge}`}>
                          {typeMeta(t).label}
                        </span>
                      ))}
                    </div>
                    <p className="adm-hint">Last: {formatAdminDate(u.lastAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="adm-card" style={{ overflow: "hidden", gridColumn: "span 2" }}>
            {loading ? (
              <AdminTableSkeleton rows={6} columns={5} />
            ) : events.length === 0 ? (
              <p className="adm-empty">No security events in this range.</p>
            ) : (
              <div className="adm-tablewrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">When</th>
                      <th scope="col">Type</th>
                      <th scope="col">User / Device</th>
                      <th scope="col">Version</th>
                      <th scope="col">IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((e) => {
                      const meta = typeMeta(e.type);
                      return (
                        <tr key={e._id} style={{ verticalAlign: "top" }}>
                          <td style={{ whiteSpace: "nowrap" }}>{formatAdminDate(e.createdAt)}</td>
                          <td>
                            <span title={meta.hint} className={`adm-badge ${meta.badge}`}>
                              {meta.label}
                            </span>
                            {e.reason ? <p className="adm-hint" style={{ wordBreak: "break-all" }}>{e.reason}</p> : null}
                          </td>
                          <td>
                            {e.userId ? (
                              <Link href={`/admin/users/${e.userId}`} style={{ color: "var(--mce-admin-accent-bright)", wordBreak: "break-all" }}>
                                {e.userId}
                              </Link>
                            ) : (
                              <span>No user</span>
                            )}
                            {e.deviceId ? <p className="adm-hint" style={{ wordBreak: "break-all" }}>{e.deviceId}</p> : null}
                          </td>
                          <td>{e.appVersion || "—"}</td>
                          <td>{e.ip || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminPage>
  );
}
