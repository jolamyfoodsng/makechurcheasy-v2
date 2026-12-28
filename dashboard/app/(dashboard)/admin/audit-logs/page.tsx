"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  AdminLoadError,
  AdminPage,
  AdminPagination,
  AdminTableSkeleton,
  describeAdminError,
  formatAdminDate,
  useAdminToast,
  useQueryState,
} from "@/components/admin/AdminUi";

interface AuditLog {
  id: string;
  adminId: string;
  adminName?: string;
  action: string;
  targetUserId: string;
  targetUserName?: string;
  targetLabel?: string;
  targetType?: string;
  details: Record<string, unknown>;
  timestamp: string;
}

/** Plain labels so the log reads as a sentence: "<admin> <label> <target>". */
const ACTION_LABELS: Record<string, string> = {
  plan_change: "Changed plan",
  admin_subscription_start: "Started a subscription",
  admin_subscription_renew: "Renewed a subscription",
  temporary_plan_grant: "Granted a temporary plan",
  temporary_plan_revoke: "Ended a temporary plan",
  temporary_plan_expired: "Temporary plan expired",
  credit_grant: "Granted credits",
  credit_deduct: "Deducted credits",
  credit_adjustment: "Adjusted credits",
  credits_reset: "Reset credits",
  ambassador_grant: "Granted ambassador access",
  ambassador_revoke: "Revoked ambassador access",
  ambassador_expired: "Ambassador access expired",
  account_suspend: "Suspended an account",
  account_unsuspend: "Unsuspended an account",
  account_delete: "Deleted an account",
  role_change: "Changed a role",
  trial_action: "Changed a trial",
  device_remove: "Removed a device",
  device_rename: "Renamed a device",
  force_logout: "Forced a sign-out",
  referral_payout: "Paid a referral",
  settings_update: "Updated settings",
  pricing_update: "Updated pricing",
  broadcast_send: "Sent a broadcast email",
  broadcast_cancel: "Cancelled a broadcast email",
  announcement_publish: "Published an announcement",
  announcement_update: "Updated an announcement",
  discount_create: "Created a discount",
  discount_update: "Edited a discount",
  discount_revoke: "Revoked a discount",
  offer_update: "Updated an offer",
};

type Tone = "success" | "warning" | "info" | "danger" | "";
const DANGER = new Set(["account_suspend", "account_delete", "device_remove", "temporary_plan_revoke", "ambassador_revoke", "discount_revoke", "broadcast_cancel", "force_logout"]);
const SUCCESS = new Set(["credit_grant", "account_unsuspend", "referral_payout", "admin_subscription_start", "discount_create", "announcement_publish", "broadcast_send"]);
const WARNING = new Set(["credits_reset", "credit_deduct", "trial_action", "temporary_plan_expired", "ambassador_expired"]);
function toneFor(action: string): Tone {
  if (DANGER.has(action)) return "danger";
  if (SUCCESS.has(action)) return "success";
  if (WARNING.has(action)) return "warning";
  return "info";
}

const ACTION_OPTIONS = Object.keys(ACTION_LABELS).sort((a, b) => ACTION_LABELS[a].localeCompare(ACTION_LABELS[b]));
const PER_PAGE = 25;

function dayStartIso(day: string): string | undefined {
  if (!day) return undefined;
  const date = new Date(`${day}T00:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}
function dayEndIso(day: string): string | undefined {
  if (!day) return undefined;
  const date = new Date(`${day}T23:59:59.999`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export default function AdminAuditLogsPage() {
  const t = useTranslations();
  const { toasts, notify } = useAdminToast();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [pageValue, setPageValue] = useQueryState("page", "1");
  const [actionFilter, setActionFilter] = useQueryState("action", "all");
  const [q, setQ] = useQueryState("q", "");
  const [from, setFrom] = useQueryState("from", "");
  const [to, setTo] = useQueryState("to", "");
  const [qInput, setQInput] = useState("");
  const page = Math.max(1, parseInt(pageValue, 10) || 1);

  // Keep the search box in step with the URL (first load, Back button).
  useEffect(() => setQInput(q), [q]);
  useEffect(() => {
    if (qInput === q) return;
    const timer = window.setTimeout(() => {
      setQ(qInput.trim());
      setPageValue("1");
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qInput]);

  const buildParams = useCallback(
    (extra: Record<string, string>) => {
      const params = new URLSearchParams(extra);
      if (actionFilter !== "all") params.set("action", actionFilter);
      if (q) params.set("q", q);
      const fromIso = dayStartIso(from);
      const toIso = dayEndIso(to);
      if (fromIso) params.set("from", fromIso);
      if (toIso) params.set("to", toIso);
      return params;
    },
    [actionFilter, q, from, to],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    fetch(`/api/admin/audit-logs?${buildParams({ page: String(page), limit: String(PER_PAGE) })}`, { credentials: "include" })
      .then(async (r) => {
        if (!r.ok) {
          const body = await r.json().catch(() => ({}));
          throw new Error(describeAdminError(body?.error, r.status));
        }
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        setLogs(data.logs || []);
        setTotal(data.total || 0);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(describeAdminError(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, buildParams, reloadKey]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const response = await fetch(`/api/admin/audit-logs?${buildParams({ page: String(page), limit: "100", format: "csv" })}`, { credentials: "include" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(describeAdminError(body?.error, response.status));
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "audit-log.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      notify("success", "Exported this page of the filtered audit log (up to 100 rows).");
    } catch (err) {
      notify("error", describeAdminError(err, undefined, "Could not export the audit log"));
    } finally {
      setExporting(false);
    }
  };

  const hasFilters = actionFilter !== "all" || Boolean(q) || Boolean(from) || Boolean(to);
  const clearFilters = () => {
    setActionFilter("all");
    setQ("");
    setQInput("");
    setFrom("");
    setTo("");
    setPageValue("1");
  };

  function getActionLabel(action: string): string {
    return ACTION_LABELS[action] || action.replace(/_/g, " ");
  }

  function detailSummary(log: AuditLog): string {
    const d = log.details || {};
    switch (log.action) {
      case "plan_change":
        return `${d.previousPlan} → ${d.newPlan}`;
      case "admin_subscription_start":
        return `${d.previousPlan} → ${d.newPlan}, ${d.billingCycle}, expires ${d.expiresAt ? formatAdminDate(String(d.expiresAt), { time: false }) : "?"
          }`;
      case "admin_subscription_renew":
        return `${d.newPlan} renewed, ${d.billingCycle}, expires ${d.expiresAt ? formatAdminDate(String(d.expiresAt), { time: false }) : "?"
          }`;
      case "temporary_plan_grant":
        return `${d.previousPlan} → ${d.newPlan}, returns to ${d.returnPlan}, expires ${d.expiresAt ? formatAdminDate(String(d.expiresAt), { time: false }) : "?"
          }`;
      case "temporary_plan_revoke":
        return `${d.temporaryPlan} ended, restored to ${d.restoredPlan}`;
      case "temporary_plan_expired":
        return `${d.temporaryPlan} expired, restored to ${d.restoredPlan}`;
      case "credit_grant":
        return `+${d.amount} credits (balance: ${d.newCredits})`;
      case "ambassador_grant":
        return `${d.durationMonths}mo, ${d.credits} credits, expires ${d.expiresAt ? formatAdminDate(String(d.expiresAt), { time: false }) : "?"
          }`;
      case "ambassador_revoke":
        return `Reverted to ${d.revertedPlan}`;
      case "ambassador_expired":
        return `Auto-expired, reverted to ${d.previousPlan}`;
      case "role_change":
        return `${d.previousRole} → ${d.newRole}`;
      case "trial_action":
        return `${d.action || "unknown"}${d.duration ? ` (${d.duration}d)` : ""
          }`;
      case "settings_update":
        return `Section: ${d.section || "unknown"}`;
      case "device_remove":
      case "device_rename":
      case "force_logout":
        return `${d.deviceName || d.deviceId || d.scope || "account"}`;
      case "credits_reset":
        return `${d.previousCredits} -> ${d.newCredits}`;
      default:
        return Object.entries(d)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ");
    }
  }

  function renderTarget(log: AuditLog) {
    if (log.targetUserId && (log.targetUserName || !log.targetLabel)) {
      return (
        <Link href={`/admin/users/${log.targetUserId}`} style={{ color: "var(--mce-admin-accent-bright)" }}>
          {log.targetUserName || log.targetUserId.slice(0, 8)}
        </Link>
      );
    }
    if (log.targetLabel) return <span>{log.targetLabel}</span>;
    return <span>—</span>;
  }

  return (
    <AdminPage
      title={t("admin.auditLogs.title")}
      description={t("admin.auditLogs.description")}
      actions={
        <button type="button" className="adm-btn" onClick={exportCsv} disabled={exporting || loading || Boolean(loadError) || logs.length === 0}>
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      }
    >
      <div className="adm-card" style={{ padding: 12, marginBottom: 16, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
        <label style={{ flex: "1 1 220px" }}>
          <span className="adm-label">Search</span>
          <input
            type="search"
            className="adm-input"
            placeholder="Admin or target name"
            value={qInput}
            onChange={(event) => setQInput(event.target.value)}
          />
        </label>
        <label style={{ flex: "0 1 220px" }}>
          <span className="adm-label">Action</span>
          <select
            className="adm-input"
            value={actionFilter}
            onChange={(event) => {
              setActionFilter(event.target.value);
              setPageValue("1");
            }}
          >
            <option value="all">{t("admin.auditLogs.all")}</option>
            {ACTION_OPTIONS.map((action) => (
              <option key={action} value={action}>
                {getActionLabel(action)}
              </option>
            ))}
          </select>
        </label>
        <label style={{ flex: "0 1 150px" }}>
          <span className="adm-label">From</span>
          <input
            type="date"
            className="adm-input"
            value={from}
            max={to || undefined}
            onChange={(event) => {
              setFrom(event.target.value);
              setPageValue("1");
            }}
          />
        </label>
        <label style={{ flex: "0 1 150px" }}>
          <span className="adm-label">To</span>
          <input
            type="date"
            className="adm-input"
            value={to}
            min={from || undefined}
            onChange={(event) => {
              setTo(event.target.value);
              setPageValue("1");
            }}
          />
        </label>
        {hasFilters ? (
          <button type="button" className="adm-btn adm-btn--ghost" onClick={clearFilters}>
            Clear filters
          </button>
        ) : null}
      </div>

      {loadError ? (
        <AdminLoadError what="the audit log" message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : (
        <div className="adm-card" style={{ overflow: "hidden" }}>
          {loading ? (
            <AdminTableSkeleton rows={8} columns={5} />
          ) : logs.length === 0 ? (
            <div className="adm-empty">{hasFilters ? "No audit entries match these filters." : t("admin.auditLogs.noLogsFound")}</div>
          ) : (
            <div className="adm-tablewrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th scope="col">{t("admin.auditLogs.columns.action")}</th>
                    <th scope="col">{t("admin.auditLogs.columns.admin")}</th>
                    <th scope="col">Target</th>
                    <th scope="col">{t("admin.auditLogs.columns.details")}</th>
                    <th scope="col">{t("admin.auditLogs.columns.time")}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td>
                        <span className={`adm-badge ${toneFor(log.action) ? `adm-badge--${toneFor(log.action)}` : ""}`}>{getActionLabel(log.action)}</span>
                      </td>
                      <td>{log.adminName || (log.adminId === "system" ? t("admin.auditLogs.system") : log.adminId.slice(0, 8))}</td>
                      <td>{renderTarget(log)}</td>
                      <td>
                        <span title={detailSummary(log)} style={{ display: "block", maxWidth: 360, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {detailSummary(log)}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>{formatAdminDate(log.timestamp)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!loading && total > PER_PAGE ? <AdminPagination page={page} pageSize={PER_PAGE} total={total} onPage={(p) => setPageValue(String(p))} noun="entries" /> : null}
        </div>
      )}
      {toasts}
    </AdminPage>
  );
}
