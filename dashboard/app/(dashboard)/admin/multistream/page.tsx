"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, RefreshCw, Search } from "lucide-react";
import { AdminLoadError, AdminPage, AdminSkeleton, AdminTableSkeleton, describeAdminError, formatAdminDate } from "@/components/admin/AdminUi";
import { MultistreamHoursPrice } from "@/components/admin/MultistreamHoursPrice";
import { getCountryDisplayName } from "@/lib/countryDisplay";

type PeriodDays = 7 | 30 | 90;

interface MultiStreamUser {
  userId: string;
  name: string;
  email: string;
  country: string;
  churchName: string;
}

interface MultiStreamSession extends MultiStreamUser {
  id: string;
  profileName: string;
  channels: Array<{ name: string; platform: string }>;
  status: string;
  startedAt: string;
  lastHeartbeat: string;
  endedAt: string | null;
  durationSeconds: number;
  errorCount: number;
  lastErrorCode: string;
}

interface MultiStreamError extends MultiStreamUser {
  id: string;
  profileName: string;
  channels: Array<{ name: string; platform: string }>;
  stage: string;
  code: string;
  message: string;
  createdAt: string;
}

interface MultiStreamChurch extends MultiStreamUser {
  plan: string;
  sessions: number;
  usedSeconds: number;
  monthSeconds: number;
  longestSeconds: number;
  interrupted: number;
  maxDestinations: number;
  platforms: string[];
  profiles: string[];
  errors: number;
  errorCodes: Array<{ code: string; count: number }>;
  firstAt: string | null;
  lastAt: string | null;
  triedOnlyWithErrors: boolean;
}

function csvCell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

interface MonitorData {
  updatedAt: string;
  churches?: MultiStreamChurch[];
  sessionListLimit?: number;
  sessionListCapped?: boolean;
  summary: { sessions: number; users: number; live: number; errors: number; usedSeconds: number };
  sessions: MultiStreamSession[];
  errors: MultiStreamError[];
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m`;
  return `${safe}s`;
}

const formatDate = (value?: string | null) => formatAdminDate(value);

function StatCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="adm-card" style={{ padding: 16 }}>
      <p className="adm-stat__label">{label}</p>
      <p className="adm-stat__value">{value}</p>
      <p className="adm-hint">{detail}</p>
    </div>
  );
}

export default function AdminMultiStreamPage() {
  const [days, setDays] = useState<PeriodDays>(30);
  const [data, setData] = useState<MonitorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/multistream?days=${days}`, { credentials: "include", cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(describeAdminError(body.error, response.status, "Could not load multi-stream activity"));
      setData(body as MonitorData);
    } catch (cause) {
      setError(describeAdminError(cause, undefined, "Could not load multi-stream activity"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [days]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh(true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const summary = data?.summary;
  const [query, setQuery] = useState("");
  const churches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data?.churches || [];
    return q ? list.filter((c) => [c.name, c.email, c.churchName, c.country, ...c.platforms].some((v) => String(v || "").toLowerCase().includes(q))) : list;
  }, [data, query]);

  const exportCsv = () => {
    const header = ["Name", "Email", "Church", "Country", "Plan", "Sessions", "Total minutes", "Minutes this calendar month", "Longest session (min)", "Platforms", "Max destinations", "Errors", "Top error codes", "Interrupted", "First used", "Last used"];
    const rows = churches.map((c) => [c.name, c.email, c.churchName, c.country, c.plan, c.sessions, Math.round(c.usedSeconds / 60), Math.round(c.monthSeconds / 60), Math.round(c.longestSeconds / 60), c.platforms.join(" / "), c.maxDestinations, c.errors, c.errorCodes.map((e) => `${e.code}×${e.count}`).join(" / "), c.interrupted, c.firstAt || "", c.lastAt || ""]);
    const csv = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `multistream-churches-${days}d.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const th = (label: string, right = false) => (
    <th scope="col" style={right ? { textAlign: "right" } : undefined}>
      {label}
    </th>
  );
  const chip = (text: string, key: string) => (
    <span key={key} className="adm-badge" style={{ textTransform: "capitalize" }}>
      {text}
    </span>
  );

  return (
    <AdminPage
      wide
      title="Multi-Stream usage"
      description="See who used Multi-Stream, how long their sessions lasted, which destination labels they used, and where setup errors occurred."
      actions={
        <>
          <span className="adm-hint" aria-live="polite">
            {data ? `Updated ${formatDate(data.updatedAt)}` : ""}
          </span>
          <label className="sr-only" htmlFor="multistream-period">
            Activity period
          </label>
          <select id="multistream-period" value={days} onChange={(event) => setDays(Number(event.target.value) as PeriodDays)} className="adm-input" style={{ width: "auto" }}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <button type="button" onClick={() => void refresh(true)} disabled={refreshing || loading} className="adm-btn">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </>
      }
    >
      <p className="adm-banner" style={{ marginBottom: 16 }}>
        Tracking starts when this version is deployed and users run the updated desktop app. Channel stream keys and ingest addresses are not collected. The page refreshes every 30 seconds while this tab is open.
      </p>

      <MultistreamHoursPrice />

      {error ? (
        <div style={{ marginBottom: 16 }}>
          <AdminLoadError what="multi-stream activity" message={data ? `${error} The numbers below may be out of date.` : error} onRetry={() => void refresh()} />
        </div>
      ) : null}

      {loading && !data ? (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="adm-card" style={{ padding: 16 }} role="status" aria-label="Loading">
                <AdminSkeleton width="50%" />
                <AdminSkeleton width="30%" height={28} style={{ marginTop: 12 }} />
              </div>
            ))}
          </div>
          <div className="adm-card">
            <AdminTableSkeleton rows={5} columns={6} />
          </div>
        </div>
      ) : !data ? null : (
        <div style={{ display: "grid", gap: 24 }}>
          <section aria-label="Multi-Stream summary" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
            <StatCard label="Live now" value={String(summary?.live || 0)} detail="Recent active sessions" />
            <StatCard label="Hours used" value={`${((summary?.usedSeconds || 0) / 3600).toFixed(1)}h`} detail={`Across ${summary?.sessions || 0} sessions`} />
            <StatCard label="Users" value={String(summary?.users || 0)} detail="Unique users in this period" />
            <StatCard label="Errors" value={String(summary?.errors || 0)} detail="Setup and OBS stream errors" />
          </section>

          <section className="adm-card" style={{ overflow: "hidden" }}>
            <div className="adm-card__head" style={{ flexWrap: "wrap" }}>
              <div>
                <h2 className="adm-card__title">Churches</h2>
                <p className="adm-hint">Everyone who used or tried multi-stream in this period: total time, platforms, errors. Click a name for the full user page.</p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ position: "relative" }}>
                  <Search className="h-4 w-4" aria-hidden="true" style={{ position: "absolute", left: 10, top: 10, color: "var(--mce-admin-text-muted)" }} />
                  <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email, platform" aria-label="Search churches" className="adm-input" style={{ paddingLeft: 32, width: 220 }} />
                </div>
                <button type="button" onClick={exportCsv} disabled={!churches.length} className="adm-btn">
                  <Download className="h-4 w-4" aria-hidden="true" /> CSV
                </button>
              </div>
            </div>
            {churches.length ? (
              <div className="adm-tablewrap">
                <table className="adm-table" style={{ minWidth: 1000 }}>
                  <thead>
                    <tr>
                      {th("Church / user")}
                      {th("Plan")}
                      {th("Sessions", true)}
                      {th("Total time", true)}
                      {th("This calendar month", true)}
                      {th("Platforms tried")}
                      {th("Errors")}
                      {th("Last used")}
                    </tr>
                  </thead>
                  <tbody>
                    {churches.map((c) => (
                      <tr key={c.userId} style={{ verticalAlign: "top" }}>
                        <td>
                          <Link href={`/admin/users/${c.userId}`} style={{ color: "var(--mce-admin-accent-bright)", fontWeight: 500 }}>
                            {c.churchName || c.name}
                          </Link>
                          <div className="adm-hint">
                            {c.churchName ? `${c.name} · ` : ""}
                            {c.email || "No email on account"}
                          </div>
                          <div className="adm-hint">{getCountryDisplayName(c.country)}</div>
                        </td>
                        <td style={{ textTransform: "capitalize" }}>{c.plan}</td>
                        <td className="adm-num">
                          {c.sessions}
                          {c.interrupted ? <div className="adm-hint">{c.interrupted} dropped</div> : null}
                        </td>
                        <td className="adm-num" style={{ color: "var(--mce-admin-text)", fontWeight: 600 }}>
                          {formatDuration(c.usedSeconds)}
                          {c.longestSeconds ? <div className="adm-hint" style={{ fontWeight: 400 }}>longest {formatDuration(c.longestSeconds)}</div> : null}
                        </td>
                        <td className="adm-num">{formatDuration(c.monthSeconds)}</td>
                        <td>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{c.platforms.length ? c.platforms.map((p) => chip(p, p)) : <span>—</span>}</div>
                          {c.maxDestinations ? <div className="adm-hint">up to {c.maxDestinations} at once</div> : null}
                        </td>
                        <td>
                          {c.errors ? (
                            <>
                              <span className="adm-badge adm-badge--danger">{c.errors} errors</span>
                              <div className="adm-hint">{c.errorCodes.map((e) => `${e.code} ×${e.count}`).join(", ")}</div>
                              {c.triedOnlyWithErrors ? <div className="adm-hint">Tried, never went live</div> : null}
                            </>
                          ) : (
                            <span>None</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDate(c.lastAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="adm-empty">{query ? "No churches match this search." : "No church used multi-stream in this period."}</p>
            )}
          </section>

          <section className="adm-card" style={{ overflow: "hidden" }}>
            <div className="adm-card__head">
              <div>
                <h2 className="adm-card__title">Recent sessions</h2>
                <p className="adm-hint">
                  Account name, email, country, profile, destinations, duration, and session state.
                  {data.sessionListCapped ? ` Showing the latest ${data.sessionListLimit ?? 250} sessions in this period.` : ""}
                </p>
              </div>
            </div>
            {data.sessions.length ? (
              <div className="adm-tablewrap">
                <table className="adm-table" style={{ minWidth: 960 }}>
                  <thead>
                    <tr>
                      {th("User")}
                      {th("Country")}
                      {th("Profile / destinations")}
                      {th("Duration")}
                      {th("Started")}
                      {th("State / errors")}
                    </tr>
                  </thead>
                  <tbody>
                    {data.sessions.map((session) => (
                      <tr key={session.id} style={{ verticalAlign: "top" }}>
                        <td>
                          {session.userId ? (
                            <Link href={`/admin/users/${session.userId}`} style={{ color: "var(--mce-admin-accent-bright)", fontWeight: 500 }}>
                              {session.name}
                            </Link>
                          ) : (
                            <span style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{session.name}</span>
                          )}
                          <div className="adm-hint">{session.email || "No email on account"}</div>
                          {session.churchName ? <div className="adm-hint">{session.churchName}</div> : null}
                        </td>
                        <td>{getCountryDisplayName(session.country)}</td>
                        <td style={{ maxWidth: 380 }}>
                          <div style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{session.profileName || "Untitled profile"}</div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                            {session.channels.map((channel, index) => chip(channel.name || channel.platform, `${channel.platform}-${channel.name}-${index}`))}
                          </div>
                        </td>
                        <td style={{ whiteSpace: "nowrap", color: "var(--mce-admin-text)", fontWeight: 500 }}>{formatDuration(session.durationSeconds)}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDate(session.startedAt)}</td>
                        <td>
                          <span className={`adm-badge ${session.status === "live" ? "adm-badge--success" : session.status === "interrupted" ? "adm-badge--warning" : ""}`}>
                            {session.status === "live" ? "Live" : session.status === "interrupted" ? "Interrupted" : "Ended"}
                          </span>
                          <div className="adm-hint">
                            {session.errorCount} errors{session.lastErrorCode ? ` · ${session.lastErrorCode}` : ""}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="adm-empty">
                <p style={{ color: "var(--mce-admin-text-secondary)", fontWeight: 500 }}>No sessions recorded in this period</p>
                <p className="adm-hint">Sessions will appear here after an updated desktop app starts multi-streaming.</p>
              </div>
            )}
          </section>

          <section className="adm-card" style={{ overflow: "hidden" }}>
            <div className="adm-card__head">
              <div>
                <h2 className="adm-card__title">Recent errors</h2>
                <p className="adm-hint">Only the error summary is stored; stream keys and ingest addresses are excluded.</p>
              </div>
            </div>
            {data.errors.length ? (
              <div className="adm-tablewrap">
                <table className="adm-table" style={{ minWidth: 800 }}>
                  <thead>
                    <tr>
                      {th("User")}
                      {th("Error")}
                      {th("When")}
                    </tr>
                  </thead>
                  <tbody>
                    {data.errors.map((item) => (
                      <tr key={item.id} style={{ verticalAlign: "top" }}>
                        <td>
                          <div style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{item.name}</div>
                          <div className="adm-hint">
                            {item.email} · {getCountryDisplayName(item.country)}
                          </div>
                        </td>
                        <td>
                          <div style={{ color: "var(--mce-admin-warning)", fontWeight: 600, fontSize: 12 }}>
                            {item.code} <span style={{ fontWeight: 400, color: "var(--mce-admin-text-muted)" }}>· {item.stage}</span>
                          </div>
                          <p>{item.message}</p>
                          {item.profileName || item.channels.length > 0 ? (
                            <p className="adm-hint">{[item.profileName, ...item.channels.map((channel) => channel.name || channel.platform)].filter(Boolean).join(" · ")}</p>
                          ) : null}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDate(item.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="adm-empty">No multi-stream errors recorded in this period.</p>
            )}
          </section>
        </div>
      )}
    </AdminPage>
  );
}
