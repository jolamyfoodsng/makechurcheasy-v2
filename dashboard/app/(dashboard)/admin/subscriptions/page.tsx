"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Eye, Search } from "lucide-react";
import { AdminLoadError, AdminPage, AdminSkeleton, AdminTableSkeleton, describeAdminError, formatAdminDate } from "@/components/admin/AdminUi";

interface SubscriptionEntry {
  id: string;
  userId: string;
  user: {
    name: string;
    email: string;
    churchName?: string;
  };
  plan: string;
  status: string;
  billingCycle: string;
  source: string;
  adminManaged: boolean;
  amount: number;
  currency: string;
  paymentReference?: string;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  nextBillingDate?: string | null;
  autoRenew: boolean;
  startedAt?: string | null;
  renewedAt?: string | null;
  endedAt?: string | null;
  note?: string;
  emailSentAt?: string | null;
  managedBy?: {
    name: string;
    email: string;
  } | null;
}

interface SubscriptionsResponse {
  stats: {
    total: number;
    active: number;
    cancelled: number;
    adminManaged: number;
  };
  subscriptions: SubscriptionEntry[];
}

const formatDate = (value?: string | null) => formatAdminDate(value, { time: false });

function formatMoney(amount: number, currency: string): string {
  if (!amount) return "-";
  // Extract valid 3-letter currency code (handles "NGN3500" → "NGN")
  const raw = (currency || "NGN").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
  const code = raw.length === 3 ? raw : "NGN";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${code} ${amount.toLocaleString("en-US")}`;
  }
}

function titleCase(value: string): string {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function statusTone(status: string): string {
  if (status === "active" || status === "trialing") return "adm-badge--success";
  if (status === "expired" || status === "past_due") return "adm-badge--warning";
  return "";
}

export default function AdminSubscriptionsPage() {
  const t = useTranslations();
  const [data, setData] = useState<SubscriptionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (sourceFilter !== "all") params.set("provider", sourceFilter);

      const suffix = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/admin/subscriptions${suffix}`, { credentials: "include" });
      if (!res.ok) throw new Error(describeAdminError((await res.json().catch(() => ({}))).error, res.status));
      setData(await res.json());
    } catch (err) {
      setError(describeAdminError(err, undefined, "Could not load subscriptions"));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, sourceFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const rows = data?.subscriptions || [];
    if (!search.trim()) return rows;
    const query = search.toLowerCase();
    return rows.filter((row) =>
      row.user.name.toLowerCase().includes(query) ||
      row.user.email.toLowerCase().includes(query) ||
      (row.user.churchName || "").toLowerCase().includes(query) ||
      row.plan.toLowerCase().includes(query) ||
      row.status.toLowerCase().includes(query) ||
      (row.paymentReference || "").toLowerCase().includes(query),
    );
  }, [data?.subscriptions, search]);

  const stats: Array<[string, number | undefined]> = [
    ["Total subscriptions", data?.stats.total],
    ["Active", data?.stats.active],
    ["Admin-managed", data?.stats.adminManaged],
    ["Cancelled or expired", data?.stats.cancelled],
  ];

  return (
    <AdminPage title={t("admin.subscriptions.title")} description={t("admin.subscriptions.description")}>
      <div style={{ display: "grid", gap: 16 }}>
        {error ? <AdminLoadError what="subscriptions" message={error} onRetry={() => void load()} /> : null}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          {stats.map(([label, value]) => (
            <div key={label} className="adm-card" style={{ padding: 16 }}>
              <div className="adm-stat__label">{label}</div>
              <div className="adm-stat__value">{loading && !data ? <AdminSkeleton width={48} height={24} /> : value === undefined ? "—" : value}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <div style={{ position: "relative", flex: "1 1 260px" }}>
            <Search className="h-4 w-4" aria-hidden="true" style={{ position: "absolute", left: 12, top: 10, color: "var(--mce-admin-text-muted)" }} />
            <input
              type="search"
              placeholder="Search name, email, church, plan, or reference"
              aria-label="Search subscriptions"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="adm-input"
              style={{ paddingLeft: 36 }}
            />
          </div>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="adm-input" style={{ width: "auto" }} aria-label="Status">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="trialing">Trialing</option>
            <option value="past_due">Past due</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
          <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)} className="adm-input" style={{ width: "auto" }} aria-label="Source">
            <option value="all">All sources</option>
            <option value="admin_collected">Admin collected</option>
            <option value="paystack">Paystack</option>
          </select>
        </div>

        {!error || data ? (
          <div className="adm-card" style={{ overflow: "hidden" }}>
            {loading ? (
              <AdminTableSkeleton rows={8} columns={6} />
            ) : (
              <div className="adm-tablewrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">User</th>
                      <th scope="col">Plan</th>
                      <th scope="col">Status</th>
                      <th scope="col">Source</th>
                      <th scope="col">Amount</th>
                      <th scope="col">Period end</th>
                      <th scope="col">Reference</th>
                      <th scope="col" style={{ textAlign: "right" }}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((subscription) => (
                      <tr key={subscription.id}>
                        <td>
                          <p style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{subscription.user.name || "Unnamed user"}</p>
                          <p className="adm-hint">{subscription.user.email}</p>
                        </td>
                        <td>
                          <span style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{titleCase(subscription.plan)}</span>
                          <p className="adm-hint">{titleCase(subscription.billingCycle)}</p>
                        </td>
                        <td>
                          <span className={`adm-badge ${statusTone(subscription.status)}`}>{titleCase(subscription.status)}</span>
                        </td>
                        <td>
                          {subscription.adminManaged ? "Admin collected" : titleCase(subscription.source)}
                          {subscription.managedBy ? <p className="adm-hint">by {subscription.managedBy.name}</p> : null}
                        </td>
                        <td>{formatMoney(subscription.amount, subscription.currency)}</td>
                        <td>{formatDate(subscription.currentPeriodEnd)}</td>
                        <td>
                          <span title={subscription.paymentReference || undefined} style={{ display: "block", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {subscription.paymentReference || "-"}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", justifyContent: "flex-end" }}>
                            <Link href={`/admin/users/${subscription.userId}`} className="adm-icon-btn" aria-label={`View user ${subscription.user.name || subscription.user.email}`} title="View user">
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan={8}>
                          <div className="adm-empty">
                            <p style={{ color: "var(--mce-admin-text-secondary)", fontWeight: 500 }}>
                              {data?.subscriptions.length ? "No subscriptions match your filters." : t("admin.subscriptions.noData")}
                            </p>
                            <p className="adm-hint">Admin-started subscriptions and Paystack subscriptions will appear here.</p>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </AdminPage>
  );
}
