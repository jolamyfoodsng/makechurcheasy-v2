"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Search, Eye, CalendarPlus, ShieldOff } from "lucide-react";
import {
  AdminConfirm,
  AdminLoadError,
  AdminModal,
  AdminPage,
  AdminSkeleton,
  AdminTableSkeleton,
  describeAdminError,
  formatAdminDate,
  useAdminToast,
} from "@/components/admin/AdminUi";

interface AmbassadorEntry {
  id: string;
  name: string;
  email: string;
  churchName?: string;
  ambassador: {
    active: boolean;
    grantedBy: string;
    grantedAt: string | null;
    expiresAt: string | null;
    creditsGranted: number | null;
    previousPlan: string;
    notes?: string;
  };
  credits: number;
}

function exceedsSixMonths(grantedAt: string | null): boolean {
  if (!grantedAt) return false;
  const SIX_MONTHS_MS = 6 * 30 * 24 * 60 * 60 * 1000;
  return Date.now() - new Date(grantedAt).getTime() > SIX_MONTHS_MS;
}

interface AmbassadorsResponse {
  stats: { total: number; active: number; expired: number };
  ambassadors: AmbassadorEntry[];
}

function isAmbassadorActive(
  ambassador: AmbassadorEntry["ambassador"],
  nowMs: number = Date.now(),
): boolean {
  if (!ambassador.active) return false;
  if (!ambassador.expiresAt) return true;
  const expiresAtMs = new Date(ambassador.expiresAt).getTime();
  return !Number.isFinite(expiresAtMs) || expiresAtMs > nowMs;
}

function countActiveAmbassadors(ambassadors: AmbassadorEntry[]): number {
  const nowMs = Date.now();
  return ambassadors.filter((a) => isAmbassadorActive(a.ambassador, nowMs)).length;
}

export default function AdminAmbassadorsPage() {
  const t = useTranslations();
  const { toasts, notify } = useAdminToast();
  const [data, setData] = useState<AmbassadorsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "expired">("all");

  const [showExtend, setShowExtend] = useState<string | null>(null);
  const [extendDuration, setExtendDuration] = useState("3");
  const [extendCredits, setExtendCredits] = useState("");
  const [extending, setExtending] = useState(false);

  const [showRevoke, setShowRevoke] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/ambassadors", { credentials: "include" });
      if (!res.ok) throw new Error(describeAdminError((await res.json().catch(() => ({}))).error, res.status));
      setData(await res.json());
    } catch (err) {
      setError(describeAdminError(err, undefined, "Could not load ambassadors"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleExtend(id: string) {
    const creditsNum = extendCredits ? parseInt(extendCredits) : undefined;
    if (creditsNum !== undefined && creditsNum <= 0) return;
    setExtending(true);
    setDialogError(null);
    try {
      const res = await fetch(`/api/admin/users/${id}/ambassador`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          durationMonths: parseInt(extendDuration),
          credits: creditsNum,
        }),
      });
      if (!res.ok) throw new Error(describeAdminError((await res.json().catch(() => ({}))).error, res.status));
      const updated = await res.json();
      setData((prev) => {
        if (!prev) return prev;
        const ambassadors = prev.ambassadors.map((a) =>
          a.id === id
            ? {
              ...a,
              ambassador: {
                ...a.ambassador,
                expiresAt: updated.ambassador.expiresAt,
                creditsGranted: updated.ambassador.creditsGranted,
                active: true,
              },
            }
            : a
        );
        const active = countActiveAmbassadors(ambassadors);
        return {
          stats: { total: ambassadors.length, active, expired: ambassadors.length - active },
          ambassadors,
        };
      });
      notify("success", t("admin.ambassadors.toast.ambassadorExtended"));
      setShowExtend(null);
      setExtendCredits("");
    } catch (err) {
      const message = describeAdminError(err, undefined, t("admin.ambassadors.toast.extendFailed"));
      setDialogError(message);
      notify("error", message);
    } finally {
      setExtending(false);
    }
  }

  async function handleRevoke(id: string) {
    setRevoking(true);
    setDialogError(null);
    try {
      const res = await fetch(`/api/admin/users/${id}/ambassador`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error(describeAdminError((await res.json().catch(() => ({}))).error, res.status));
      setData((prev) => {
        if (!prev) return prev;
        const ambassadors = prev.ambassadors.map((a) =>
          a.id === id ? { ...a, ambassador: { ...a.ambassador, active: false } } : a
        );
        const active = countActiveAmbassadors(ambassadors);
        return {
          stats: { total: ambassadors.length, active, expired: ambassadors.length - active },
          ambassadors,
        };
      });
      notify("success", t("admin.ambassadors.toast.ambassadorRevoked"));
      setShowRevoke(null);
    } catch (err) {
      const message = describeAdminError(err, undefined, t("admin.ambassadors.toast.revokeFailed"));
      setDialogError(message);
      notify("error", message);
    } finally {
      setRevoking(false);
    }
  }

  const now = Date.now();
  const filtered = (data?.ambassadors || []).filter((a) => {
    const isActive = isAmbassadorActive(a.ambassador, now);
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && isActive) ||
      (statusFilter === "expired" && !isActive);
    const matchesSearch =
      !search ||
      a.name?.toLowerCase().includes(search.toLowerCase()) ||
      a.email?.toLowerCase().includes(search.toLowerCase()) ||
      a.churchName?.toLowerCase().includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const extendTarget = data?.ambassadors.find((a) => a.id === showExtend);
  const revokeTarget = data?.ambassadors.find((a) => a.id === showRevoke);
  const stats: Array<[string, number | undefined]> = [
    [t("admin.ambassadors.stats.totalAmbassadors"), data?.stats.total],
    [t("admin.ambassadors.stats.active"), data?.stats.active],
    [t("admin.ambassadors.stats.expired"), data?.stats.expired],
  ];

  return (
    <AdminPage title={t("admin.ambassadors.title")} description={t("admin.ambassadors.description")}>
      {error ? (
        <AdminLoadError what="ambassadors" message={error} onRetry={() => void load()} />
      ) : loading ? (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="adm-card" style={{ padding: 16 }} role="status" aria-label="Loading">
                <AdminSkeleton width="50%" />
                <AdminSkeleton width="30%" height={28} style={{ marginTop: 12 }} />
              </div>
            ))}
          </div>
          <div className="adm-card">
            <AdminTableSkeleton rows={6} columns={6} />
          </div>
        </div>
      ) : !data || data.ambassadors.length === 0 ? (
        <div className="adm-card">
          <div className="adm-empty">
            <p style={{ color: "var(--mce-admin-text-secondary)", fontWeight: 500 }}>{t("admin.ambassadors.noAmbassadors")}</p>
            <p className="adm-hint">{t("admin.ambassadors.noAmbassadorsDescription")}</p>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            {stats.map(([label, value]) => (
              <div key={label} className="adm-card" style={{ padding: 16 }}>
                <div className="adm-stat__label">{label}</div>
                <div className="adm-stat__value">{value ?? "—"}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <div style={{ position: "relative", flex: "1 1 260px" }}>
              <Search className="h-4 w-4" aria-hidden="true" style={{ position: "absolute", left: 12, top: 10, color: "var(--mce-admin-text-muted)" }} />
              <input
                type="search"
                placeholder={t("admin.users.searchPlaceholder")}
                aria-label="Search ambassadors"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="adm-input"
                style={{ paddingLeft: 36 }}
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "expired")} className="adm-input" style={{ width: "auto" }} aria-label="Status">
              <option value="all">{t("admin.users.filters.all")}</option>
              <option value="active">{t("admin.ambassadors.status.active")}</option>
              <option value="expired">{t("admin.ambassadors.status.expired")}</option>
            </select>
          </div>

          <div className="adm-card" style={{ overflow: "hidden" }}>
            <div className="adm-tablewrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th scope="col">{t("admin.ambassadors.table.name")}</th>
                    <th scope="col">{t("admin.ambassadors.table.email")}</th>
                    <th scope="col">{t("admin.ambassadors.table.grantedOn")}</th>
                    <th scope="col">{t("admin.ambassadors.table.expiresOn")}</th>
                    <th scope="col">{t("admin.ambassadors.table.credits")}</th>
                    <th scope="col">{t("admin.ambassadors.table.status")}</th>
                    <th scope="col" style={{ textAlign: "right" }}>
                      {t("admin.ambassadors.table.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((amb) => {
                    const isActive = isAmbassadorActive(amb.ambassador, now);
                    const who = amb.name || amb.email;
                    return (
                      <tr key={amb.id}>
                        <td>
                          <p style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{amb.name || t("common.unnamed")}</p>
                          {amb.churchName ? <p className="adm-hint">{amb.churchName}</p> : null}
                        </td>
                        <td>{amb.email}</td>
                        <td>{formatAdminDate(amb.ambassador.grantedAt, { time: false })}</td>
                        <td style={isActive ? undefined : { color: "var(--mce-admin-danger)" }}>{formatAdminDate(amb.ambassador.expiresAt, { time: false })}</td>
                        <td>
                          <span style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{(amb.credits ?? 0).toLocaleString()}</span>
                          {amb.ambassador.creditsGranted != null ? <span className="adm-hint" style={{ display: "block" }}>of {amb.ambassador.creditsGranted.toLocaleString()} granted</span> : null}
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <span className={`adm-badge ${isActive ? "adm-badge--success" : "adm-badge--danger"}`}>
                              {isActive ? t("admin.ambassadors.status.active") : t("admin.ambassadors.status.expired")}
                            </span>
                            {isActive && exceedsSixMonths(amb.ambassador.grantedAt) ? <span className="adm-badge adm-badge--warning">6+ months</span> : null}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", justifyContent: "flex-end", gap: 4 }}>
                            <Link href={`/admin/users/${amb.id}`} className="adm-icon-btn" aria-label={`${t("admin.ambassadors.actions.view")}: ${who}`} title={t("admin.ambassadors.actions.view")}>
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            </Link>
                            <button
                              type="button"
                              className="adm-icon-btn"
                              aria-label={`${t("admin.ambassadors.actions.extend")}: ${who}`}
                              title={t("admin.ambassadors.actions.extend")}
                              onClick={() => {
                                setShowExtend(amb.id);
                                setExtendDuration("3");
                                setExtendCredits("");
                                setDialogError(null);
                              }}
                            >
                              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="adm-icon-btn"
                              aria-label={`${t("admin.ambassadors.actions.revoke")}: ${who}`}
                              title={t("admin.ambassadors.actions.revoke")}
                              onClick={() => {
                                setShowRevoke(amb.id);
                                setDialogError(null);
                              }}
                            >
                              <ShieldOff className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <p className="adm-empty">No ambassadors match these filters.</p>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <AdminModal
        open={Boolean(showExtend)}
        title={t("admin.ambassadors.extend.title")}
        description={t("admin.ambassadors.extend.description")}
        dirty={Boolean(extendCredits)}
        onClose={() => !extending && setShowExtend(null)}
        footer={
          <>
            <button type="button" className="adm-btn" onClick={() => setShowExtend(null)} disabled={extending}>
              {t("common.cancel")}
            </button>
            <button type="button" className="adm-btn adm-btn--primary" onClick={() => showExtend && handleExtend(showExtend)} disabled={extending}>
              {extending ? t("admin.ambassadors.extend.extending") : t("admin.ambassadors.extend.button")}
            </button>
          </>
        }
      >
        {extendTarget ? <div className="adm-target">{extendTarget.name || extendTarget.email}</div> : null}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12 }}>
          <label>
            <span className="adm-label">{t("admin.ambassadors.extend.duration")}</span>
            <select value={extendDuration} onChange={(e) => setExtendDuration(e.target.value)} className="adm-input" data-autofocus>
              <option value="1">{t("admin.ambassadors.durations.oneMonth")}</option>
              <option value="3">{t("admin.ambassadors.durations.threeMonths")}</option>
              <option value="6">{t("admin.ambassadors.durations.sixMonths")}</option>
              <option value="12">{t("admin.ambassadors.durations.twelveMonths")}</option>
            </select>
          </label>
          <label>
            <span className="adm-label">{t("admin.ambassadors.extend.credits")}</span>
            <input type="number" min="1" value={extendCredits} onChange={(e) => setExtendCredits(e.target.value)} placeholder={t("admin.ambassadors.extend.credits")} className="adm-input" />
          </label>
        </div>
        {dialogError ? (
          <div className="adm-banner adm-banner--danger" role="alert" style={{ marginTop: 12 }}>
            {dialogError}
          </div>
        ) : null}
      </AdminModal>

      <AdminConfirm
        open={Boolean(showRevoke)}
        title={t("admin.ambassadors.revoke.title")}
        consequences={[t("admin.ambassadors.revoke.description"), "The change is recorded in the audit log."]}
        target={revokeTarget ? `${revokeTarget.name || ""} ${revokeTarget.email}`.trim() : undefined}
        confirmLabel={t("admin.ambassadors.revoke.button")}
        tone="danger"
        busy={revoking}
        error={dialogError}
        onConfirm={() => showRevoke && handleRevoke(showRevoke)}
        onCancel={() => setShowRevoke(null)}
      />
      {toasts}
    </AdminPage>
  );
}
