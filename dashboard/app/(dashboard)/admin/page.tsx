"use client";

import { Activity, AlertTriangle, BarChart3, CreditCard, Globe, Landmark, Users, Zap } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { AdminPwaInstallButton } from "@/components/AdminPwaInstallButton";
import { AdminLoadError, AdminPage, AdminSkeleton, describeAdminError, formatAdminDate } from "@/components/admin/AdminUi";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

/* ── Types ─────────────────────────────────────────────────────────────── */

interface OverviewData {
  totalUsers: number;
  activeUsers: number;
  activeToday: number;
  activeThisWeek: number;
  activeThisMonth: number;
  churches: number;
  paidSubscribers: number;
  adminGrantedUsers: number;
  trialUsers: number;
  freeUsers: number;
  countries: number;
  devices: number;
  paymentAnalytics: {
    providers: Record<string, { status: string; successfulTransactions: number }>;
    currencies: Array<{ currency: string; transactionCount: number; amount: number }>;
  } | null;
  ambassadorCount: number;
  signupChart: Array<{ date: string; signups: number }>;
  recentActivity: Array<{ description: string; detail: string; problem: boolean; timestamp: string; userId?: string }>;
}

interface CountryItem {
  country: string;
  count: number;
}

interface AttentionItem {
  key: string;
  label: string;
  href: string;
  /** null means the count could not be loaded. */
  count: number | null;
  detail: string;
}

/* ── Helpers ───────────────────────────────────────────────────────────── */

function KPICard({
  label,
  value,
  icon: Icon,
  loading,
  hint,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  loading?: boolean;
  /** One short line under the number, for the detail that used to be its own card. */
  hint?: string;
}) {
  if (loading) {
    return (
      <div className="adm-card" style={{ padding: 16, minHeight: 112 }} role="status" aria-label="Loading">
        <AdminSkeleton width="50%" height={14} />
        <AdminSkeleton width="40%" height={28} style={{ marginTop: 16 }} />
      </div>
    );
  }
  return (
    <div className="adm-card" style={{ padding: 16, minHeight: 112, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span className="adm-stat__label">{label}</span>
        <Icon className="h-4 w-4" style={{ color: "var(--mce-admin-text-muted)" }} aria-hidden="true" />
      </div>
      <div>
        <p className="adm-stat__value" style={{ wordBreak: "break-word" }}>
          {value}
        </p>
        {hint ? <p className="adm-hint">{hint}</p> : null}
      </div>
    </div>
  );
}

/* ── Page ──────────────────────────────────────────────────────────────── */

export default function AdminDashboardPage() {
  const t = useTranslations();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [countries, setCountries] = useState<CountryItem[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(true);
  const [countriesError, setCountriesError] = useState<string | null>(null);
  const [attention, setAttention] = useState<AttentionItem[] | null>(null);

  const loadOverview = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    fetch("/api/admin/overview", { credentials: "include" })
      .then(async (r) => {
        if (!r.ok) throw new Error(describeAdminError((await r.json().catch(() => ({})))?.error, r.status));
        return r.json();
      })
      .then((json) => {
        setData({
          totalUsers: json.kpis?.totalUsers ?? 0,
          activeUsers: json.kpis?.activeUsers ?? 0,
          activeToday: json.kpis?.activeToday ?? 0,
          activeThisWeek: json.kpis?.activeThisWeek ?? 0,
          activeThisMonth: json.kpis?.activeThisMonth ?? json.kpis?.activeUsers ?? 0,
          churches: json.kpis?.churches ?? 0,
          paidSubscribers: json.kpis?.payingCustomers ?? json.kpis?.paidSubscribers ?? 0,
          adminGrantedUsers: json.kpis?.adminGrantedUsers ?? 0,
          trialUsers: json.kpis?.trialUsers ?? 0,
          freeUsers: json.kpis?.freeUsers ?? 0,
          countries: json.kpis?.countries ?? 0,
          devices: json.kpis?.devices ?? 0,
          paymentAnalytics: json.kpis?.paymentAnalytics ?? null,
          ambassadorCount: json.kpis?.ambassadorCount ?? 0,
          signupChart: json.signupChart ?? [],
          // The API sends each event as `message`; the list below reads `description`.
          recentActivity: (json.activity ?? []).map((item: { message?: string; description?: string; detail?: string; tone?: string; timestamp: string; userId?: string }) => ({
            description: item.message ?? item.description ?? "",
            detail: item.detail ?? "",
            problem: item.tone === "problem",
            timestamp: item.timestamp,
            userId: item.userId,
          })),
        });
      })
      .catch((err) => {
        console.error("[admin] Failed to load overview:", err);
        setLoadError(describeAdminError(err));
      })
      .finally(() => setLoading(false));
  }, []);

  const loadCountries = useCallback(() => {
    setCountriesLoading(true);
    setCountriesError(null);
    fetch("/api/admin/analytics", { credentials: "include" })
      .then(async (r) => {
        if (!r.ok) throw new Error(describeAdminError((await r.json().catch(() => ({})))?.error, r.status));
        return r.json();
      })
      .then((json) => setCountries(json.business?.countryDistribution ?? []))
      .catch((err) => {
        console.error("[admin] Failed to load analytics:", err);
        setCountriesError(describeAdminError(err));
      })
      .finally(() => setCountriesLoading(false));
  }, []);

  /** Counts come from endpoints other admin pages already use. A failed count stays "could not load", never 0. */
  const loadAttention = useCallback(() => {
    const getJson = async (url: string) => {
      const r = await fetch(url, { credentials: "include" });
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    };
    Promise.allSettled([getJson("/api/admin/error-logs?page=1&limit=1"), getJson("/api/admin/security-events?days=7&limit=500"), getJson("/api/admin/friction?period=7")]).then(([errors, security, friction]) => {
      setAttention([
        {
          key: "problems",
          label: "Problems people hit, 7 days",
          href: "/admin/problems",
          count: friction.status === "fulfilled" ? (friction.value.problems ?? []).length : null,
          detail: "Setup, sign-in, OBS, vMix, Studio and payment problems",
        },
        {
          key: "errors",
          label: "Errors today",
          href: "/admin/error-logs",
          count: errors.status === "fulfilled" ? Number(errors.value.todayCount ?? 0) : null,
          detail: "App crashes and unhandled errors since midnight",
        },
        {
          key: "security",
          label: "Security events, 7 days",
          href: "/admin/security-events",
          count: security.status === "fulfilled" ? (security.value.events ?? []).length : null,
          detail: "Licence tampering and device limit hits",
        },
      ]);
    });
  }, []);

  useEffect(() => {
    loadOverview();
    loadCountries();
    loadAttention();
  }, [loadOverview, loadCountries, loadAttention]);

  const formatNumber = (value: number) => new Intl.NumberFormat("en-US").format(value);

  const paymentSummary = (() => {
    const paymentAnalytics = data?.paymentAnalytics;
    if (!paymentAnalytics) return "Unavailable";
    const totals = paymentAnalytics.currencies
      .filter((item) => item.transactionCount > 0)
      .map((item) => `${item.currency} ${new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(item.amount)}`);
    if (totals.length) {
      const hasUnavailableProvider = Object.values(paymentAnalytics.providers).some((provider) => provider.status !== "connected");
      return `${totals.join(" · ")}${hasUnavailableProvider ? " · Partial sources" : ""}`;
    }
    return Object.values(paymentAnalytics.providers).some((provider) => ["connected", "partial"].includes(provider.status))
      ? "No successful receipts"
      : "Gateway unavailable";
  })();

  const chartData = (data?.signupChart ?? []).map((d) => ({
    date: d.date.slice(5),
    signups: d.signups,
  }));

  const paymentLines = (data?.paymentAnalytics?.currencies ?? [])
    .filter((item) => item.transactionCount > 0)
    .map((item) => `${item.currency} ${new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(item.amount)}`);

  return (
    <AdminPage title={t("admin.dashboard.title")} description={t("admin.dashboard.description")} actions={<AdminPwaInstallButton />}>
      <div style={{ display: "grid", gap: 24 }}>
        {/* Needs attention */}
        <section aria-labelledby="needs-attention-title">
          <h2 id="needs-attention-title" className="adm-card__title" style={{ marginBottom: 8 }}>
            Needs attention
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            {attention === null
              ? [0, 1, 2].map((i) => (
                  <div key={i} className="adm-card" style={{ padding: 12 }} role="status" aria-label="Loading">
                    <AdminSkeleton width="60%" height={14} />
                  </div>
                ))
              : attention.map((item) => (
                  <Link key={item.key} href={item.href} className="adm-card" style={{ padding: 12, display: "flex", alignItems: "center", gap: 12, color: "inherit", textDecoration: "none" }}>
                    <span className="adm-stat__value" style={{ margin: 0, minWidth: 36 }}>
                      {item.count === null ? "?" : formatNumber(item.count)}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: "var(--mce-admin-text)", fontSize: 13, fontWeight: 500 }}>{item.label}</span>
                      <span className="adm-hint">{item.count === null ? "Could not be loaded. Open the page to check." : item.detail}</span>
                    </span>
                  </Link>
                ))}
          </div>
        </section>

        {loadError ? <AdminLoadError what="the overview numbers" message={loadError} onRetry={loadOverview} /> : null}

        {/* Headline numbers: Paying + Admin-granted + Trial + Free always add up to Total users. */}
        {!loadError ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
            <KPICard
              label={t("admin.dashboard.totalUsers")}
              value={data ? formatNumber(data.totalUsers) : "—"}
              hint={data ? `${formatNumber(data.activeToday)} signed in today · ${formatNumber(data.activeThisWeek)} this week · ${formatNumber(data.activeThisMonth)} this month` : undefined}
              icon={Users}
              loading={loading}
            />
            <KPICard
              label="Paying customers"
              value={data ? formatNumber(data.paidSubscribers) : "—"}
              hint={data && data.adminGrantedUsers > 0 ? `+ ${formatNumber(data.adminGrantedUsers)} on a plan we gave them` : "Real payments only"}
              icon={CreditCard}
              loading={loading}
            />
            <KPICard label="On a free trial" value={data ? formatNumber(data.trialUsers) : "—"} hint="Trial still running" icon={Zap} loading={loading} />
            <KPICard label="Free users" value={data ? formatNumber(data.freeUsers) : "—"} hint="Not paying, not on a trial" icon={Users} loading={loading} />
            <KPICard
              label="Received · last 30 days"
              value={data ? (paymentLines.length ? paymentLines[0] : paymentSummary) : "—"}
              hint={paymentLines.length > 1 ? paymentLines.slice(1).join(" · ") : paymentSummary.includes("Partial sources") ? "Some payment sources unavailable" : undefined}
              icon={BarChart3}
              loading={loading}
            />
            <KPICard
              label={t("admin.dashboard.churches")}
              value={data ? formatNumber(data.churches) : "—"}
              hint={data ? `${formatNumber(data.countries)} countries · ${formatNumber(data.devices)} devices · ${formatNumber(data.ambassadorCount)} ambassadors` : undefined}
              icon={Landmark}
              loading={loading}
            />
          </div>
        ) : null}

        {/* Growth Chart: signups over the last 30 days */}
        <div className="adm-card" style={{ padding: 20 }}>
          <h2 className="adm-card__title" style={{ marginBottom: 16 }}>
            {t("admin.dashboard.growthChart.title")}
          </h2>
          {loading ? (
            <AdminSkeleton height={280} />
          ) : loadError ? (
            <p className="adm-hint">The chart needs the overview numbers, which could not be loaded.</p>
          ) : chartData.length === 0 ? (
            <div className="adm-empty" style={{ height: 280 }}>
              {t("admin.dashboard.growthChart.noData")}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="signupGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--mce-admin-accent-bright)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--mce-admin-accent-bright)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--mce-admin-border)" />
                <XAxis dataKey="date" stroke="var(--mce-admin-text-muted)" fontSize={12} tickLine={false} />
                <YAxis stroke="var(--mce-admin-text-muted)" fontSize={12} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--mce-admin-surface-raised)",
                    border: "1px solid var(--mce-admin-border-strong)",
                    borderRadius: 8,
                    color: "var(--mce-admin-text)",
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="signups" stroke="var(--mce-admin-accent-bright)" strokeWidth={2} fill="url(#signupGradient)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Recent activity and country distribution */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 24 }}>
          <div className="adm-card" style={{ padding: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
              <h2 className="adm-card__title">Recent activity</h2>
              <Link href="/admin/problems" className="adm-btn adm-btn--sm">See all problems</Link>
            </div>
            {loading ? (
              <AdminSkeleton height={280} />
            ) : loadError ? (
              <p className="adm-hint">Recent activity could not be loaded.</p>
            ) : !data?.recentActivity?.length ? (
              <p className="adm-empty">No recent activity</p>
            ) : (
              <ul style={{ display: "grid", gap: 8, maxHeight: 280, overflowY: "auto", margin: 0, padding: 0, listStyle: "none" }}>
                {data.recentActivity.map((item, i) => {
                  const body = (
                    <>
                      {item.problem
                        ? <AlertTriangle className="h-4 w-4" style={{ flex: "none", marginTop: 2, color: "var(--mce-admin-danger)" }} aria-hidden="true" />
                        : <Activity className="h-4 w-4" style={{ flex: "none", marginTop: 2, color: "var(--mce-admin-text-muted)" }} aria-hidden="true" />}
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ display: "block", fontSize: 13, color: "var(--mce-admin-text)" }}>{item.description}</span>
                        {item.detail ? <span style={{ display: "block", fontSize: 12, color: "var(--mce-admin-text-secondary)", overflowWrap: "anywhere" }}>{item.detail}</span> : null}
                        <span className="adm-hint">{formatAdminDate(item.timestamp)}</span>
                      </span>
                    </>
                  );
                  const rowStyle = { display: "flex", gap: 10, padding: "8px 12px", borderRadius: 8, background: "var(--mce-admin-surface-raised)", color: "inherit", textDecoration: "none" } as const;
                  return (
                    <li key={i}>
                      {item.userId ? (
                        <Link href={`/admin/users/${item.userId}`} style={rowStyle}>
                          {body}
                        </Link>
                      ) : (
                        <div style={rowStyle}>{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="adm-card" style={{ padding: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <Globe className="h-4 w-4" style={{ color: "var(--mce-admin-text-muted)" }} aria-hidden="true" />
              <h2 className="adm-card__title">{t("admin.dashboard.countryAnalytics.title")}</h2>
            </div>
            {countriesLoading ? (
              <AdminSkeleton height={280} />
            ) : countriesError ? (
              <AdminLoadError what="country numbers" message={countriesError} onRetry={loadCountries} />
            ) : countries.length === 0 ? (
              <p className="adm-empty">{t("admin.dashboard.countryAnalytics.noData")}</p>
            ) : (
              <ul style={{ display: "grid", gap: 10, maxHeight: 280, overflowY: "auto", margin: 0, padding: 0, listStyle: "none" }}>
                {countries.slice(0, 10).map((c) => {
                  const maxCount = countries[0]?.count || 1;
                  const pct = (c.count / maxCount) * 100;
                  return (
                    <li key={c.country} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ width: 112, flex: "none", fontSize: 12, color: "var(--mce-admin-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.country}</span>
                      <span style={{ flex: 1, height: 8, borderRadius: 999, background: "var(--mce-admin-surface-raised)", overflow: "hidden" }}>
                        <span style={{ display: "block", height: "100%", width: `${pct}%`, background: "var(--mce-admin-accent)", borderRadius: 999 }} />
                      </span>
                      <span style={{ width: 40, textAlign: "right", fontSize: 12, fontWeight: 600, color: "var(--mce-admin-text)" }}>{c.count}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </AdminPage>
  );
}
