"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, RefreshCw, Search, X } from "lucide-react";
import {
  AdminLoadError,
  AdminModal,
  AdminPage,
  AdminPagination,
  AdminSkeleton,
  AdminTableSkeleton,
  formatAdminDate,
  useQueryState,
} from "@/components/admin/AdminUi";

interface BreadcrumbItem {
  type: string;
  target?: string;
  text?: string;
  url?: string;
  timestamp: string;
}

interface ErrorLogItem {
  id: string;
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  churchName?: string | null;
  message: string;
  name?: string;
  stack?: string;
  componentStack?: string;
  url: string;
  pathname?: string;
  action?: string;
  breadcrumbs?: BreadcrumbItem[];
  userAgent?: string;
  source?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

const REFRESH_MS = 30_000;
const PAGE_SIZE = 25;

function formatRelativeTime(dateString?: string | null): string {
  if (!dateString) return "—";
  const date = new Date(dateString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return formatAdminDate(dateString, { time: false });
}

function platformOf(log: ErrorLogItem): string {
  const meta = log.metadata || {};
  const fromMeta = typeof meta.platform === "string" ? meta.platform : typeof meta.os === "string" ? meta.os : "";
  if (fromMeta) return fromMeta;
  const ua = log.userAgent || "";
  if (!ua) return "";
  if (/android/i.test(ua)) return "Android";
  if (/iphone|ipad|ios/i.test(ua)) return "iOS";
  if (/windows/i.test(ua)) return "Windows";
  if (/mac os|macintosh/i.test(ua)) return "macOS";
  if (/linux/i.test(ua)) return "Linux";
  return "";
}

function versionOf(log: ErrorLogItem): string {
  const meta = log.metadata || {};
  const value = meta.appVersion ?? meta.version ?? meta.release;
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

/** Identical errors share a fingerprint: same message on the same route or screen. */
function fingerprint(log: ErrorLogItem): string {
  return `${log.message.trim().slice(0, 300)}::${log.pathname || log.url || ""}`;
}

interface ErrorGroup {
  key: string;
  latest: ErrorLogItem;
  count: number;
  firstSeen: string;
  lastSeen: string;
  users: number;
}

export default function AdminErrorLogsPage() {
  const [logs, setLogs] = useState<ErrorLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [todayCount, setTodayCount] = useState(0);
  const [uniqueUsersCount, setUniqueUsersCount] = useState(0);
  const [pageValue, setPageValue] = useQueryState("page", "1");
  const [search, setSearch] = useQueryState("q", "");
  const [view, setView] = useQueryState("view", "grouped");
  const [versionFilter, setVersionFilter] = useQueryState("version", "all");
  const [platformFilter, setPlatformFilter] = useQueryState("platform", "all");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedError, setSelectedError] = useState<ErrorLogItem | null>(null);
  const [copied, setCopied] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [reloadKey, setReloadKey] = useState(0);
  const page = Math.max(1, parseInt(pageValue, 10) || 1);

  useEffect(() => setSearchInput(search), [search]);
  useEffect(() => {
    if (searchInput === search) return;
    const handler = setTimeout(() => {
      setSearch(searchInput.trim());
      setPageValue("1");
    }, 400);
    return () => clearTimeout(handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/admin/error-logs?${params.toString()}`, { credentials: "include" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const data = await res.json();
      setLoadError(null);
      setLogs(data.logs || []);
      setTotal(data.total || 0);
      setTodayCount(data.todayCount || 0);
      setUniqueUsersCount(data.uniqueUsersCount || 0);
      setUpdatedAt(Date.now());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "The request failed.");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    setLoading(true);
    void fetchLogs();
  }, [fetchLogs, reloadKey]);

  // Refresh every 30s, but only while the tab is visible.
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchLogs();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void fetchLogs();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchLogs]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const versions = useMemo(() => Array.from(new Set(logs.map(versionOf).filter(Boolean))).sort(), [logs]);
  const platforms = useMemo(() => Array.from(new Set(logs.map(platformOf).filter(Boolean))).sort(), [logs]);

  const filtered = useMemo(
    () =>
      logs.filter(
        (log) => (versionFilter === "all" || versionOf(log) === versionFilter) && (platformFilter === "all" || platformOf(log) === platformFilter),
      ),
    [logs, versionFilter, platformFilter],
  );

  const groups = useMemo<ErrorGroup[]>(() => {
    const map = new Map<string, { items: ErrorLogItem[]; users: Set<string> }>();
    for (const log of filtered) {
      const key = fingerprint(log);
      const entry = map.get(key) || { items: [], users: new Set<string>() };
      entry.items.push(log);
      if (log.userId) entry.users.add(log.userId);
      map.set(key, entry);
    }
    return Array.from(map.entries())
      .map(([key, { items, users }]) => {
        const sorted = [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return { key, latest: sorted[0], count: items.length, firstSeen: sorted[sorted.length - 1].createdAt, lastSeen: sorted[0].createdAt, users: users.size };
      })
      .sort((a, b) => new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime());
  }, [filtered]);

  const handleCopyStack = async (text?: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const updatedLabel = (() => {
    if (!updatedAt) return "Not loaded yet";
    const secs = Math.max(0, Math.round((now - updatedAt) / 1000));
    return secs < 5 ? "Updated just now" : secs < 60 ? `Updated ${secs}s ago` : `Updated ${Math.floor(secs / 60)}m ago`;
  })();

  const hasData = logs.length > 0 || updatedAt !== null;
  const stats = [
    { label: "Total errors", value: total, hint: "Across all users and visitors" },
    { label: "Errors today", value: todayCount, hint: "Recorded since midnight" },
    { label: "Affected users", value: uniqueUsersCount, hint: "Unique registered accounts" },
  ];

  return (
    <AdminPage
      title="Error logs"
      description="User crashes and unhandled errors with click breadcrumbs. The list refreshes every 30 seconds while this tab is open."
      actions={
        <>
          <span className="adm-hint" aria-live="polite">
            {updatedLabel}
          </span>
          <button type="button" className="adm-btn" onClick={() => setReloadKey((k) => k + 1)} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </>
      }
    >
      {loadError ? (
        <div style={{ marginBottom: 16 }}>
          <AdminLoadError
            what="error logs"
            message={hasData ? `${loadError} The list below may be out of date.` : loadError}
            onRetry={() => setReloadKey((k) => k + 1)}
          />
        </div>
      ) : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 16 }}>
        {stats.map((stat) => (
          <div key={stat.label} className="adm-card" style={{ padding: 16 }}>
            <div className="adm-stat__label">{stat.label}</div>
            <div className="adm-stat__value">{loading && !updatedAt ? <AdminSkeleton width={60} height={24} /> : updatedAt ? stat.value : "—"}</div>
            <div className="adm-hint">{stat.hint}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", marginBottom: 16 }}>
        <div style={{ position: "relative", flex: "1 1 280px" }}>
          <Search className="h-4 w-4" aria-hidden="true" style={{ position: "absolute", left: 12, top: 10, color: "var(--mce-admin-text-muted)" }} />
          <input
            type="search"
            className="adm-input"
            style={{ paddingLeft: 36, paddingRight: 36 }}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search message, email, name, URL or action"
            aria-label="Search error logs"
          />
          {searchInput ? (
            <button
              type="button"
              className="adm-icon-btn"
              aria-label="Clear search"
              onClick={() => {
                setSearchInput("");
                setSearch("");
                setPageValue("1");
              }}
              style={{ position: "absolute", right: 4, top: 4 }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {versions.length > 0 ? (
          <label>
            <span className="adm-label">App version</span>
            <select className="adm-input" value={versionFilter} onChange={(e) => setVersionFilter(e.target.value)}>
              <option value="all">All versions</option>
              {versions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {platforms.length > 0 ? (
          <label>
            <span className="adm-label">Platform</span>
            <select className="adm-input" value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)}>
              <option value="all">All platforms</option>
              {platforms.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="adm-seg" role="group" aria-label="View">
          <button type="button" className={`adm-seg__item ${view !== "list" ? "adm-seg__item--active" : ""}`} aria-pressed={view !== "list"} onClick={() => setView("grouped")}>
            Grouped
          </button>
          <button type="button" className={`adm-seg__item ${view === "list" ? "adm-seg__item--active" : ""}`} aria-pressed={view === "list"} onClick={() => setView("list")}>
            List
          </button>
        </div>
      </div>

      {loading && !updatedAt ? (
        <div className="adm-card">
          <AdminTableSkeleton rows={6} columns={4} />
        </div>
      ) : loadError && !hasData ? null : (
        <div className="adm-card" style={{ overflow: "hidden" }}>
          {filtered.length === 0 ? (
            <div className="adm-empty">
              {search || versionFilter !== "all" || platformFilter !== "all" ? "No errors match these filters." : "No errors have been recorded."}
            </div>
          ) : view === "list" ? (
            <div className="adm-tablewrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Error</th>
                    <th scope="col">User</th>
                    <th scope="col">Route</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((log) => (
                    <tr key={log.id}>
                      <td style={{ whiteSpace: "nowrap" }} title={formatAdminDate(log.createdAt)}>
                        {formatRelativeTime(log.createdAt)}
                      </td>
                      <td style={{ maxWidth: 420, wordBreak: "break-word", color: "var(--mce-admin-text)" }}>
                        {log.message}
                        {log.action ? <div className="adm-hint">Action: {log.action}</div> : null}
                      </td>
                      <td>
                        {log.userEmail ? (
                          log.userId ? (
                            <Link href={`/admin/users/${log.userId}`} style={{ color: "var(--mce-admin-accent-bright)" }}>
                              {log.userName || log.userEmail}
                            </Link>
                          ) : (
                            log.userName || log.userEmail
                          )
                        ) : (
                          "Guest"
                        )}
                      </td>
                      <td className="adm-code">{log.pathname || "—"}</td>
                      <td>
                        <button type="button" className="adm-btn adm-btn--sm" onClick={() => setSelectedError(log)}>
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="adm-tablewrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th scope="col">Error</th>
                    <th scope="col" className="adm-num">
                      Count
                    </th>
                    <th scope="col">Users</th>
                    <th scope="col">First seen</th>
                    <th scope="col">Last seen</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group) => (
                    <tr key={group.key}>
                      <td style={{ maxWidth: 440, wordBreak: "break-word", color: "var(--mce-admin-text)" }}>
                        {group.latest.message}
                        <div className="adm-hint adm-code">{group.latest.pathname || group.latest.url || "—"}</div>
                      </td>
                      <td className="adm-num">
                        <span className={`adm-badge ${group.count > 1 ? "adm-badge--warning" : ""}`}>{group.count}x</span>
                      </td>
                      <td>{group.users || "Guest"}</td>
                      <td style={{ whiteSpace: "nowrap" }} title={formatAdminDate(group.firstSeen)}>
                        {formatRelativeTime(group.firstSeen)}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }} title={formatAdminDate(group.lastSeen)}>
                        {formatRelativeTime(group.lastSeen)}
                      </td>
                      <td>
                        <button type="button" className="adm-btn adm-btn--sm" onClick={() => setSelectedError(group.latest)}>
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {total > PAGE_SIZE ? <AdminPagination page={page} pageSize={PAGE_SIZE} total={total} onPage={(p) => setPageValue(String(p))} noun="errors" /> : null}
          {view !== "list" && filtered.length > 0 ? (
            <div className="adm-pager">Errors are grouped within the page shown, by message and route. Switch to List to see every occurrence.</div>
          ) : null}
        </div>
      )}

      <AdminModal
        open={Boolean(selectedError)}
        title={`Error: ${selectedError?.name || "Runtime error"}`}
        description={selectedError ? `Recorded ${formatAdminDate(selectedError.createdAt)} (${formatRelativeTime(selectedError.createdAt)})` : undefined}
        size="wide"
        onClose={() => setSelectedError(null)}
        footer={
          <button type="button" className="adm-btn" onClick={() => setSelectedError(null)}>
            Close
          </button>
        }
      >
        {selectedError ? (
          <div style={{ display: "grid", gap: 16 }}>
            <div className="adm-banner adm-banner--danger">
              <div>
                <div className="adm-label">Error message</div>
                <div style={{ wordBreak: "break-word", color: "var(--mce-admin-text)" }}>{selectedError.message}</div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
              <div className="adm-card" style={{ padding: 12 }}>
                <div className="adm-label">User</div>
                <div style={{ color: "var(--mce-admin-text)" }}>{selectedError.userName || "Unknown"}</div>
                <div className="adm-hint">{selectedError.userEmail || "Not signed in"}</div>
                {selectedError.userId ? (
                  <Link href={`/admin/users/${selectedError.userId}`} target="_blank" style={{ color: "var(--mce-admin-accent-bright)", fontSize: 12 }}>
                    View user profile
                  </Link>
                ) : null}
              </div>
              <div className="adm-card" style={{ padding: 12 }}>
                <div className="adm-label">Location</div>
                <div className="adm-code" style={{ color: "var(--mce-admin-text)", wordBreak: "break-all" }}>
                  {selectedError.pathname || "/"}
                </div>
                <div className="adm-hint" style={{ wordBreak: "break-all" }}>
                  {selectedError.url}
                </div>
                {selectedError.churchName ? <div className="adm-hint">Church: {selectedError.churchName}</div> : null}
                {versionOf(selectedError) ? <div className="adm-hint">App version: {versionOf(selectedError)}</div> : null}
                {platformOf(selectedError) ? <div className="adm-hint">Platform: {platformOf(selectedError)}</div> : null}
              </div>
            </div>
            {selectedError.action ? (
              <div>
                <div className="adm-label">Immediate user action</div>
                <div className="adm-code">{selectedError.action}</div>
              </div>
            ) : null}
            {selectedError.breadcrumbs && selectedError.breadcrumbs.length > 0 ? (
              <div>
                <div className="adm-label">Breadcrumb history</div>
                <ol className="adm-card" style={{ padding: 12, margin: 0, listStyle: "none", maxHeight: 180, overflowY: "auto", display: "grid", gap: 6 }}>
                  {selectedError.breadcrumbs.map((b, idx) => (
                    <li key={idx} style={{ display: "flex", gap: 10, fontSize: 12, alignItems: "baseline" }}>
                      <span style={{ color: "var(--mce-admin-text-muted)" }}>#{idx + 1}</span>
                      <span className="adm-badge">{b.type}</span>
                      <span className="adm-code" style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {b.target || b.url || "Action"}
                        {b.text ? ` — "${b.text}"` : ""}
                      </span>
                      <span style={{ color: "var(--mce-admin-text-muted)" }}>{formatRelativeTime(b.timestamp)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            {selectedError.stack ? (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span className="adm-label" style={{ margin: 0 }}>
                    Stack trace
                  </span>
                  <button type="button" className="adm-btn adm-btn--sm" onClick={() => handleCopyStack(selectedError.stack)}>
                    {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                    {copied ? "Copied" : "Copy stack"}
                  </button>
                </div>
                <pre className="adm-card adm-code" style={{ padding: 12, margin: 0, overflow: "auto", maxHeight: 240, whiteSpace: "pre" }}>
                  {selectedError.stack}
                </pre>
              </div>
            ) : null}
            {selectedError.userAgent ? (
              <div>
                <div className="adm-label">Client user agent</div>
                <div className="adm-code" style={{ wordBreak: "break-word", color: "var(--mce-admin-text-secondary)" }}>
                  {selectedError.userAgent}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </AdminModal>
    </AdminPage>
  );
}
