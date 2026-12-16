"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import {
  CheckCircle2,
  Gift,
  Loader2,
  Plus,
  Search,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  AdminPage,
  AdminModal,
  AdminConfirm,
  AdminBanner,
  AdminLoadError,
  AdminSkeleton,
  useAdminToast,
  describeAdminError,
  formatAdminDate,
} from "@/components/admin/AdminUi";
import {
  getAdminReferrals,
  setAdminReferralPayoutSent,
  type AdminReferralOverview,
  type ReferralListItem,
} from "@/lib/api";

type StatusFilter = "all" | "signed_up" | "paid" | "payout_owed";

function isPayoutOwed(row: ReferralListItem): boolean {
  return row.status === "paid" && !row.payoutPaidAt;
}

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  all: "All",
  signed_up: "Signed Up",
  paid: "Paid",
  payout_owed: "Payout Owed",
};

function formatDate(value: string | null): string {
  if (!value) return "Not yet";
  return formatAdminDate(value, { time: false });
}

function userLabel(user: ReferralListItem["referredUser"]): string {
  return user?.name || user?.email || "Unknown user";
}

export default function AdminReferralsPage() {
  const [data, setData] = useState<AdminReferralOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const { toasts, notify } = useAdminToast();
  const [payoutTarget, setPayoutTarget] = useState<{ row: ReferralListItem; markSent: boolean } | null>(null);
  const [searchError, setSearchError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // Assign Referral Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [referrerQuery, setReferrerQuery] = useState("");
  const [referrerResults, setReferrerResults] = useState<any[]>([]);
  const [searchingReferrer, setSearchingReferrer] = useState(false);
  const [selectedReferrer, setSelectedReferrer] = useState<any | null>(null);

  const [referredQuery, setReferredQuery] = useState("");
  const [referredResults, setReferredResults] = useState<any[]>([]);
  const [searchingReferred, setSearchingReferred] = useState(false);
  const [selectedReferred, setSelectedReferred] = useState<any | null>(null);

  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState("");
  const [assignSuccess, setAssignSuccess] = useState("");
  const [payoutSavingId, setPayoutSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoadError("");
      const result = await getAdminReferrals();
      setData(result);
    } catch (err) {
      setLoadError(describeAdminError(err, undefined, "Failed to load referrals"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const searchUsers = async (query: string, type: "referrer" | "referred") => {
    if (type === "referrer") {
      setReferrerQuery(query);
      if (!query.trim()) {
        setReferrerResults([]);
        return;
      }
      setSearchingReferrer(true);
    } else {
      setReferredQuery(query);
      if (!query.trim()) {
        setReferredResults([]);
        return;
      }
      setSearchingReferred(true);
    }

    try {
      setSearchError("");
      const res = await fetch(`/api/admin/users/search?q=${encodeURIComponent(query.trim())}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error(`User search failed (HTTP ${res.status})`);
      const json = await res.json();
      const users = json.users || [];
      if (type === "referrer") {
        setReferrerResults(users.filter((u: any) => u.id !== selectedReferred?.id));
      } else {
        setReferredResults(users.filter((u: any) => u.id !== selectedReferrer?.id));
      }
    } catch (err) {
      setSearchError(describeAdminError(err, undefined, "User search failed"));
    } finally {
      if (type === "referrer") setSearchingReferrer(false);
      else setSearchingReferred(false);
    }
  };

  const handleAssignSubmit = async () => {
    if (!selectedReferrer || !selectedReferred) return;
    setAssigning(true);
    setAssignError("");
    setAssignSuccess("");

    try {
      const res = await fetch("/api/admin/referrals", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referrerUserId: selectedReferrer.id,
          referredUserId: selectedReferred.id,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to assign referral");
      }

      setAssignSuccess("Referral linked in the database. No email was sent.");
      setTimeout(() => {
        setShowAssignModal(false);
        setSelectedReferrer(null);
        setSelectedReferred(null);
        setReferrerQuery("");
        setReferredQuery("");
        setReferrerResults([]);
        setReferredResults([]);
        setAssignSuccess("");
      }, 1500);

      await load();
    } catch (err: any) {
      setAssignError(describeAdminError(err, undefined, "Failed to assign referral"));
    } finally {
      setAssigning(false);
    }
  };

  const askPayout = (row: ReferralListItem) => {
    setError("");
    setPayoutTarget({ row, markSent: isPayoutOwed(row) });
  };

  const confirmPayout = async () => {
    if (!payoutTarget) return;
    const { row, markSent } = payoutTarget;
    setPayoutSavingId(row.id);
    setError("");
    try {
      const result = await setAdminReferralPayoutSent(row.id, markSent);
      setData((current) => {
        if (!current) return current;
        const referrals = current.referrals.map((item) =>
          item.id === row.id ? { ...item, payoutPaidAt: result.payoutPaidAt } : item,
        );
        return {
          ...current,
          stats: { ...current.stats, payoutsOwed: referrals.filter(isPayoutOwed).length },
          referrals,
        };
      });
      notify("success", markSent ? `Payout to ${userLabel(row.referrerUser || null)} marked as sent.` : "Payout marked as not sent. It shows as owed again.");
      setPayoutTarget(null);
    } catch (err) {
      setError(describeAdminError(err, undefined, "Could not update the payout"));
    } finally {
      setPayoutSavingId(null);
    }
  };

  const filtered = useMemo(() => {
    const rows = data?.referrals || [];
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "payout_owed" ? isPayoutOwed(row) : row.status === statusFilter);
      const referrer = row.referrerUser;
      const referred = row.referredUser;
      const matchesSearch =
        !q ||
        row.code.toLowerCase().includes(q) ||
        referrer?.name.toLowerCase().includes(q) ||
        referrer?.email.toLowerCase().includes(q) ||
        referrer?.churchName.toLowerCase().includes(q) ||
        referred?.name.toLowerCase().includes(q) ||
        referred?.email.toLowerCase().includes(q) ||
        referred?.churchName.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [data?.referrals, search, statusFilter]);

  const pageTitle = "Referrals";
  const pageDescription = "Track referral signups, which became paid subscriptions, and which referrers you still owe.";

  if (loading) {
    return (
      <AdminPage title={pageTitle} description={pageDescription}>
        <div role="status" aria-label="Loading referrals" style={{ display: "grid", gap: 12 }}>
          <AdminSkeleton height={96} />
          <AdminSkeleton height={420} />
        </div>
      </AdminPage>
    );
  }

  if (loadError) {
    return (
      <AdminPage title={pageTitle} description={pageDescription}>
        <AdminLoadError what="referrals" message={loadError} onRetry={() => { setLoading(true); void load(); }} />
      </AdminPage>
    );
  }

  return (
    <AdminPage
      title={pageTitle}
      description={pageDescription}
      actions={
        <button
          type="button"
          onClick={() => {
              setShowAssignModal(true);
              setReferrerQuery("");
              setReferredQuery("");
              setReferrerResults([]);
              setReferredResults([]);
              setSelectedReferrer(null);
              setSelectedReferred(null);
              setAssignError("");
              setAssignSuccess("");
            }}
          className="adm-btn adm-btn--primary"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Assign or link referral
        </button>
      }
    >
      {toasts}
      {error ? <div style={{ marginBottom: 16 }}><AdminBanner tone="danger">{error}</AdminBanner></div> : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
        <div className="rounded-2xl border border-slate-700 bg-gray-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Signups
            </span>
            <Users className="h-5 w-5 text-blue-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-50">
            {data?.stats.totalSignups ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-700 bg-gray-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Paid
            </span>
            <CheckCircle2 className="h-5 w-5 text-green-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-50">
            {data?.stats.paidSignups ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-700 bg-gray-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Pending
            </span>
            <Gift className="h-5 w-5 text-amber-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-50">
            {data?.stats.pendingSignups ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-700 bg-gray-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Conversion
            </span>
            <TrendingUp className="h-5 w-5 text-slate-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-50">
            {data?.stats.conversionRate ?? 0}%
          </p>
        </div>
        <div className="rounded-2xl border border-slate-700 bg-gray-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Payouts Owed
            </span>
            <Wallet className="h-5 w-5 text-rose-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-50">
            {data?.stats.payoutsOwed ?? (data?.referrals || []).filter(isPayoutOwed).length}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-700 bg-gray-900">
        <div className="flex flex-col gap-3 border-b border-slate-700 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search referrer, referred user, church, or code..."
              aria-label="Search referrals"
              className="h-[44px] w-full rounded-xl border border-slate-700 bg-slate-950 pl-10 pr-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
            />
          </div>

          <div className="flex rounded-xl border border-slate-700 bg-slate-950 p-1">
            {(["all", "signed_up", "paid", "payout_owed"] as StatusFilter[]).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                aria-pressed={statusFilter === status}
                className={`h-9 rounded-lg px-3 text-xs font-semibold transition ${
                  statusFilter === status
                    ? "bg-violet-500 text-white"
                    : "text-slate-400 hover:bg-gray-800 hover:text-slate-100"
                }`}
              >
                {STATUS_FILTER_LABELS[status]}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="border-b border-slate-700 text-xs font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-3">Referrer</th>
                <th scope="col" className="px-5 py-3">Referred User</th>
                <th scope="col" className="px-5 py-3">Code</th>
                <th scope="col" className="px-5 py-3">Status</th>
                <th scope="col" className="px-5 py-3">Signed Up</th>
                <th scope="col" className="px-5 py-3">Paid</th>
                <th scope="col" className="px-5 py-3">Plan</th>
                <th scope="col" className="px-5 py-3 text-right">Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filtered.map((row) => (
                <tr key={row.id} className="h-14">
                  <td className="px-5 py-3">
                    <div className="font-semibold text-slate-100">
                      {userLabel(row.referrerUser || null)}
                    </div>
                    <div className="text-xs text-slate-500">
                      {row.referrerUser?.churchName || row.referrerUser?.email || "No profile"}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <div className="font-semibold text-slate-100">
                      {userLabel(row.referredUser)}
                    </div>
                    <div className="text-xs text-slate-500">
                      {row.referredUser?.churchName || row.referredUser?.email || "No profile"}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <span className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs font-bold tracking-wider text-slate-200">
                      {row.code}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-1 text-xs font-semibold ${
                        row.status === "paid"
                          ? "border-green-500/30 bg-green-500/10 text-green-300"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {row.status === "paid" ? "Paid" : "Signed up"}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-slate-300">{formatDate(row.createdAt)}</td>
                  <td className="px-5 py-3 text-slate-300">{formatDate(row.paidAt)}</td>
                  <td className="px-5 py-3 font-semibold capitalize text-slate-100">
                    {row.paidPlan || row.referredUser?.plan || "Free"}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {row.status !== "paid" ? (
                      <span className="text-xs text-slate-500">Not due</span>
                    ) : (
                      <div className="flex items-center justify-end gap-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-1 text-xs font-semibold ${
                            row.payoutPaidAt
                              ? "border-green-500/30 bg-green-500/10 text-green-300"
                              : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                          }`}
                        >
                          {row.payoutPaidAt ? `Sent ${formatDate(row.payoutPaidAt)}` : "Owed"}
                        </span>
                        <button
                          type="button"
                          onClick={() => askPayout(row)}
                          aria-label={`${row.payoutPaidAt ? "Undo payout for" : "Mark payout sent to"} ${userLabel(row.referrerUser || null)}`}
                          disabled={payoutSavingId === row.id}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                            row.payoutPaidAt
                              ? "border border-slate-700 text-slate-300 hover:bg-slate-800"
                              : "bg-violet-600 text-white hover:bg-violet-500"
                          }`}
                        >
                          {payoutSavingId === row.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          {row.payoutPaidAt ? "Undo" : "Mark payout sent"}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Gift className="mb-4 h-10 w-10 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-100">No referrals found</h2>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Referral signups will appear here after users create accounts with a referral code.
            </p>
          </div>
        ) : null}
      </div>


      <AdminModal
        open={showAssignModal}
        title="Assign or link referral"
        description="Search the database to link a referrer and the referred user."
        size="wide"
        dirty={Boolean(selectedReferrer || selectedReferred)}
        onClose={() => setShowAssignModal(false)}
        footer={
          <>
            <button type="button" className="adm-btn" onClick={() => setShowAssignModal(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              onClick={handleAssignSubmit}
              disabled={!selectedReferrer || !selectedReferred || assigning}
            >
              {assigning ? "Linking…" : "Confirm link (no email)"}
            </button>
          </>
        }
      >
        <div className="space-y-6">
              <AdminBanner tone="info">
                <strong>Database-only assignment.</strong> This records the referral attribution and updates both users&apos; dashboards immediately. No emails are sent.
              </AdminBanner>
              {searchError ? <AdminBanner tone="danger">{searchError}</AdminBanner> : null}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* 1. Referrer Selection */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    1. Referrer (Who invited)
                  </label>
                  {selectedReferrer ? (
                    <div className="p-3.5 rounded-xl border border-violet-500/40 bg-violet-950/30 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-100 truncate">
                          {selectedReferrer.name || "Unnamed user"}
                        </p>
                        <p className="text-xs text-slate-300 truncate">
                          {selectedReferrer.email}
                        </p>
                        {selectedReferrer.churchName && (
                          <p className="text-xs text-slate-400 truncate">
                            {selectedReferrer.churchName}
                          </p>
                        )}
                        <span className="mt-1 inline-block text-xs font-mono uppercase font-bold text-violet-300 bg-violet-900/60 px-1.5 py-0.5 rounded">
                          Plan: {selectedReferrer.plan}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedReferrer(null)}
                        className="text-xs text-red-400 hover:text-red-300 hover:underline shrink-0"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <input
                          type="text"
                          value={referrerQuery}
                          onChange={(e) => searchUsers(e.target.value, "referrer")}
                          placeholder="Search name, email, church..."
                          aria-label="Search users"
                          className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 text-xs text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
                        />
                        {searchingReferrer && (
                          <div className="absolute right-3 top-1/2 -translate-y-1/2">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />
                          </div>
                        )}
                      </div>

                      {referrerResults.length > 0 && (
                        <div className="mt-1.5 max-h-40 overflow-y-auto divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950 p-1">
                          {referrerResults.map((u) => (
                            <button
                              type="button"
                              key={u.id}
                              onClick={() => {
                                setSelectedReferrer(u);
                                setReferrerResults([]);
                              }}
                              className="p-2 rounded-lg hover:bg-slate-800/60 flex w-full items-center justify-between gap-2 cursor-pointer text-left transition"
                              >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-200 truncate">
                                  {u.name || "Unnamed user"}
                                </p>
                                <p className="text-xs text-slate-400 truncate">{u.email}</p>
                              </div>
                              <span className="text-xs uppercase font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                                {u.plan}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Referred User Selection */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    2. Referred User (New account)
                  </label>
                  {selectedReferred ? (
                    <div className="p-3.5 rounded-xl border border-green-500/40 bg-green-950/30 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-100 truncate">
                          {selectedReferred.name || "Unnamed user"}
                        </p>
                        <p className="text-xs text-slate-300 truncate">
                          {selectedReferred.email}
                        </p>
                        {selectedReferred.churchName && (
                          <p className="text-xs text-slate-400 truncate">
                            {selectedReferred.churchName}
                          </p>
                        )}
                        <span className="mt-1 inline-block text-xs font-mono uppercase font-bold text-green-300 bg-green-900/60 px-1.5 py-0.5 rounded">
                          Plan: {selectedReferred.plan}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedReferred(null)}
                        className="text-xs text-red-400 hover:text-red-300 hover:underline shrink-0"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <input
                          type="text"
                          value={referredQuery}
                          onChange={(e) => searchUsers(e.target.value, "referred")}
                          placeholder="Search name, email, church..."
                          aria-label="Search users"
                          className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 text-xs text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-green-500 focus:ring-2 focus:ring-green-500/20"
                        />
                        {searchingReferred && (
                          <div className="absolute right-3 top-1/2 -translate-y-1/2">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-green-400" />
                          </div>
                        )}
                      </div>

                      {referredResults.length > 0 && (
                        <div className="mt-1.5 max-h-40 overflow-y-auto divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950 p-1">
                          {referredResults.map((u) => (
                            <button
                              type="button"
                              key={u.id}
                              onClick={() => {
                                setSelectedReferred(u);
                                setReferredResults([]);
                              }}
                              className="p-2 rounded-lg hover:bg-slate-800/60 flex w-full items-center justify-between gap-2 cursor-pointer text-left transition"
                              >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-200 truncate">
                                  {u.name || "Unnamed user"}
                                </p>
                                <p className="text-xs text-slate-400 truncate">{u.email}</p>
                              </div>
                              <span className="text-xs uppercase font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                                {u.plan}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {assignError && (
                <AdminBanner tone="danger">{assignError}</AdminBanner>
              )}

              {assignSuccess && (
                <AdminBanner tone="success">{assignSuccess}</AdminBanner>
              )}
        </div>
      </AdminModal>

      <AdminConfirm
        open={Boolean(payoutTarget)}
        title={payoutTarget?.markSent ? "Mark payout as sent" : "Mark payout as not sent"}
        consequences={
          payoutTarget?.markSent
            ? [
                `Records that the referral reward was paid to ${userLabel(payoutTarget.row.referrerUser || null)}${payoutTarget.row.referrerUser?.email ? ` (${payoutTarget.row.referrerUser.email})` : ""}.`,
                payoutTarget.row.paidAmount != null
                  ? `The referred user paid ${payoutTarget.row.paidCurrency || ""} ${payoutTarget.row.paidAmount.toLocaleString()} for the ${payoutTarget.row.paidPlan || "paid"} plan.`.replace("  ", " ")
                  : "The amount the referred user paid was not recorded.",
                "This page only records the date it was sent. It does not move money. Keep the transfer reference in your payment provider.",
              ]
            : ["The payout shows as owed again for this referrer."]
        }
        target={payoutTarget ? `${userLabel(payoutTarget.row.referrerUser || null)} - code ${payoutTarget.row.code}` : undefined}
        confirmLabel={payoutTarget?.markSent ? "Mark as sent" : "Mark as not sent"}
        tone={payoutTarget?.markSent ? "default" : "danger"}
        busy={Boolean(payoutSavingId)}
        error={payoutTarget ? error || null : null}
        onConfirm={confirmPayout}
        onCancel={() => {
          setPayoutTarget(null);
          setError("");
        }}
      />
    </AdminPage>
  );
}
