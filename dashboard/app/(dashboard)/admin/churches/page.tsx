"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Landmark, Search, Download, ChevronRight } from "lucide-react";
import { getCountryDisplayName } from "@/lib/countryDisplay";
import { AdminLoadError, AdminPage, AdminSkeleton, describeAdminError, formatAdminDate } from "@/components/admin/AdminUi";

interface Church {
  id: string;
  name: string;
  country: string;
  pastor: string;
  members: number;
  plan: string;
  status: "active" | "inactive";
  createdAt: string;
  lastActivity: string;
}

export default function AdminChurchesPage() {
  const t = useTranslations();
  const [churches, setChurches] = useState<Church[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    fetch("/api/admin/churches", { credentials: "include" })
      .then(async (r) => {
        if (!r.ok) throw new Error(describeAdminError((await r.json().catch(() => ({})))?.error, r.status));
        return r.json();
      })
      .then((data) => {
        const churchList: Church[] = (data.churches || []).map((c: Record<string, unknown>) => ({
          id: c.id as string,
          name: c.name as string,
          country: getCountryDisplayName(c.country as string),
          pastor: (c.pastor as string) || "Unknown",
          members: Number(c.userCount) || 0,
          plan: (c.plan as string) || "free",
          status: c.isActive ? "active" : "inactive",
          createdAt: c.createdAt as string,
          lastActivity: (c.lastUsed as string) || (c.lastActive as string) || (c.createdAt as string),
        }));
        setChurches(churchList);
      })
      .catch((err) => setLoadError(describeAdminError(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => load(), [load]);

  const filtered = useMemo(() => {
    return churches.filter((c) => {
      const matchSearch =
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        c.pastor.toLowerCase().includes(search.toLowerCase()) ||
        c.country.toLowerCase().includes(search.toLowerCase());
      const matchFilter = filter === "all" || c.status === filter;
      return matchSearch && matchFilter;
    });
  }, [churches, search, filter]);

  const stats = useMemo(() => {
    const active = churches.filter((c) => c.status === "active").length;
    const countries = new Set(churches.map((c) => c.country)).size;
    return { total: churches.length, active, countries };
  }, [churches]);

  const exportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = filtered.map((c) => [c.name, c.pastor, c.country, c.members, c.plan, c.status === "active" ? "Used in last 30 days" : "Inactive", c.createdAt].map(esc).join(","));
    const blob = new Blob([["name,pastor,country,members,plan,status,created", ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "churches.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const planTone = (plan: string) => (plan === "free" ? "" : plan === "ambassador" ? "adm-badge--info" : "adm-badge--success");
  const showStats = !loading && !loadError;

  return (
    <AdminPage
      title={t("admin.churches.title")}
      description={t("admin.churches.description")}
      actions={
        <button type="button" className="adm-btn" onClick={exportCsv} disabled={loading || filtered.length === 0}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t("admin.churches.export")}
        </button>
      }
    >
      {loadError ? (
        <AdminLoadError what="churches" message={loadError} onRetry={load} />
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            {loading
              ? [0, 1, 2].map((i) => (
                  <div key={i} className="adm-card" style={{ padding: 16 }} role="status" aria-label="Loading">
                    <AdminSkeleton width="50%" />
                    <AdminSkeleton width="30%" height={28} style={{ marginTop: 12 }} />
                  </div>
                ))
              : [
                  [t("admin.churches.totalChurches"), stats.total],
                  ["Used in last 30 days", stats.active],
                  [t("admin.churches.countries"), stats.countries],
                ].map(([label, value]) => (
                  <div key={String(label)} className="adm-card" style={{ padding: 16 }}>
                    <div className="adm-stat__label">{label}</div>
                    <div className="adm-stat__value">{value}</div>
                  </div>
                ))}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <div style={{ position: "relative", flex: "1 1 260px" }}>
              <Search className="h-4 w-4" aria-hidden="true" style={{ position: "absolute", left: 12, top: 10, color: "var(--mce-admin-text-muted)" }} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("admin.churches.searchPlaceholder")}
                aria-label="Search churches"
                className="adm-input"
                style={{ paddingLeft: 36 }}
              />
            </div>
            <div className="adm-seg" role="group" aria-label="Filter churches">
              {(["all", "active", "inactive"] as const).map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`adm-seg__item ${filter === f ? "adm-seg__item--active" : ""}`}>
                  {f === "active" ? "Used in last 30 days" : t(`admin.churches.filter.${f}`)}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="adm-card" style={{ padding: 16 }} role="status" aria-label="Loading">
                  <AdminSkeleton width="60%" height={18} />
                  <AdminSkeleton width="40%" style={{ marginTop: 10 }} />
                  <AdminSkeleton width="80%" style={{ marginTop: 24 }} />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="adm-card">
              <p className="adm-empty">{t("admin.churches.noResults")}</p>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
              {filtered.map((church) => (
                <Link key={church.id} href={`/admin/churches/${church.id}`} className="adm-card" style={{ padding: 16, display: "block", color: "inherit", textDecoration: "none" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <h2 className="adm-card__title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Landmark className="h-4 w-4" aria-hidden="true" style={{ color: "var(--mce-admin-text-muted)", flex: "none" }} />
                        {church.name}
                      </h2>
                      <p className="adm-hint">{church.pastor}</p>
                    </div>
                    <span className={`adm-badge ${church.status === "active" ? "adm-badge--success" : "adm-badge--danger"}`}>{church.status === "active" ? "Used in last 30 days" : "Inactive"}</span>
                  </div>
                  <dl style={{ margin: "12px 0", display: "grid", gap: 4, fontSize: 12, color: "var(--mce-admin-text-secondary)" }}>
                    <div>Country: {church.country}</div>
                    <div>
                      {church.members} {t("admin.churches.members")}
                    </div>
                    <div>Created: {formatAdminDate(church.createdAt, { time: false })}</div>
                  </dl>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 12, borderTop: "1px solid var(--mce-admin-border)" }}>
                    <span className={`adm-badge ${planTone(church.plan)}`} style={{ textTransform: "capitalize" }}>
                      {church.plan}
                    </span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" style={{ color: "var(--mce-admin-text-muted)" }} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </AdminPage>
  );
}
