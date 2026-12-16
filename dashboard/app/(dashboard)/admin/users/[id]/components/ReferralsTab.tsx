"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminLoadError } from "@/components/admin/AdminUi";
import AssignReferralDialog, { type AssignReferralMode } from "./AssignReferralDialog";
import Link from "next/link";
import { Loader2, Plus, AlertTriangle, Copy, Check, ExternalLink, Users, Share2, CheckCircle2, RefreshCw, Gift } from "lucide-react";
import { formatDateTime } from "../types";

export default function ReferralsTab({
  user,
  onTotal,
}: {
  user: { id: string; name: string; email: string };
  onTotal?: (total: number) => void;
}) {
  const [userReferralsData, setUserReferralsData] = useState<any | null>(null);
  const [userReferralsLoading, setUserReferralsLoading] = useState(true);
  const [userReferralsError, setUserReferralsError] = useState("");
  const [userReferralCopied, setUserReferralCopied] = useState(false);
  const [assignMode, setAssignMode] = useState<AssignReferralMode | null>(null);

  const fetchUserReferrals = useCallback(async () => {
    setUserReferralsLoading(true);
    setUserReferralsError("");
    try {
      const res = await fetch(`/api/admin/users/${user.id}/referrals`, { credentials: "include" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `The server answered ${res.status}.`);
      }
      const data = await res.json();
      setUserReferralsData(data);
      onTotal?.(data?.stats?.totalSignups ?? 0);
    } catch (e: any) {
      setUserReferralsError(e?.message || "Failed to load referrals");
    } finally {
      setUserReferralsLoading(false);
    }
  }, [user.id, onTotal]);

  useEffect(() => {
    void fetchUserReferrals();
  }, [fetchUserReferrals]);

  return (
    <>
      <section aria-label="User referrals" className="space-y-4">
        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-6 border-b border-(--mce-admin-border)">
            <div>
              <h2 className="text-base font-semibold text-(--mce-admin-text) flex items-center gap-2">
                <Gift className="w-5 h-5 text-(--mce-admin-accent-bright)" />
                Referral Attribution & Network
              </h2>
              <p className="text-xs text-(--mce-admin-text-secondary) mt-1">
                Attribution origin, unique referral code, and accounts invited by this user.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fetchUserReferrals()}
              disabled={userReferralsLoading}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-(--mce-admin-text-secondary) bg-(--mce-admin-surface-raised) hover:bg-(--mce-admin-surface-hover) border border-(--mce-admin-border) transition disabled:opacity-50 self-start sm:self-auto cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${userReferralsLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {userReferralsLoading && !userReferralsData ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-(--mce-admin-accent-bright)" />
            </div>
            ) : userReferralsError ? (
            <AdminLoadError what="referrals" message={userReferralsError} onRetry={() => void fetchUserReferrals()} />
          ) : (
            <div className="space-y-6">
              {/* Attribution & User Link Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Referrer Attribution */}
                <div className="p-4 rounded-xl bg-(--mce-admin-surface-raised)/50 border border-(--mce-admin-border)">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-(--mce-admin-text-secondary) flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-(--mce-admin-accent-bright)" />
                      Attributed Referrer (Invited By)
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAssignMode("set_referrer");
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-(--mce-admin-accent-bright) bg-(--mce-admin-accent)/15 hover:bg-(--mce-admin-accent)/15 border border-(--mce-admin-accent)/50 rounded-lg transition cursor-pointer"
                    >
                      {userReferralsData?.referredBy ? "Change Referrer" : "+ Assign Referrer"}
                    </button>
                  </div>
                  {userReferralsData?.referredBy ? (
                    <div className="space-y-2 mt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-(--mce-admin-text)">
                          {userReferralsData.referredByDetails?.name || `User ${String(userReferralsData.referredBy.referrerUserId).slice(-6)}`}
                        </span>
                        <span className="text-xs font-mono uppercase bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50 px-2 py-0.5 rounded-md font-semibold">
                          Code: {userReferralsData.referredBy.code}
                        </span>
                      </div>
                      <div className="text-xs text-(--mce-admin-text-secondary)">
                        {userReferralsData.referredByDetails?.email || "No email available"}
                        {userReferralsData.referredByDetails?.churchName ? ` • ${userReferralsData.referredByDetails.churchName}` : ""}
                      </div>
                      <div className="text-xs text-(--mce-admin-text-muted) pt-1">
                        Applied: {formatDateTime(userReferralsData.referredBy.appliedAt)}
                      </div>
                      <div className="pt-2">
                        <Link
                          href={`/admin/users/${userReferralsData.referredBy.referrerUserId}`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-(--mce-admin-accent-bright) hover:text-(--mce-admin-accent-bright) hover:underline"
                        >
                          View Referrer Account <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <div className="py-3">
                      <p className="text-xs text-(--mce-admin-text-secondary) font-medium">Direct / Organic Signup</p>
                      <p className="text-xs text-(--mce-admin-text-muted) mt-0.5">This user signed up directly without a referral code.</p>
                    </div>
                  )}
                </div>

                {/* This User's Code */}
                <div className="p-4 rounded-xl bg-(--mce-admin-surface-raised)/50 border border-(--mce-admin-border)">
                  <div className="text-xs font-semibold uppercase tracking-wider text-(--mce-admin-text-secondary) mb-2 flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5 text-(--mce-admin-success)" />
                    This User&apos;s Referral Code & Link
                  </div>
                  <div className="space-y-2 mt-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-mono font-bold tracking-wider text-(--mce-admin-text) bg-(--mce-admin-surface) border border-(--mce-admin-border) px-3 py-1 rounded-lg">
                        {userReferralsData?.code || "—"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (userReferralsData?.code) {
                            navigator.clipboard.writeText(userReferralsData.code);
                            setUserReferralCopied(true);
                            setTimeout(() => setUserReferralCopied(false), 2000);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-(--mce-admin-text-secondary) bg-(--mce-admin-surface-raised) hover:bg-(--mce-admin-surface-hover) border border-(--mce-admin-border) transition cursor-pointer"
                      >
                        {userReferralCopied ? <Check className="w-3.5 h-3.5 text-(--mce-admin-success)" /> : <Copy className="w-3.5 h-3.5" />}
                        {userReferralCopied ? "Copied" : "Copy Code"}
                      </button>
                    </div>
                    <div className="text-xs text-(--mce-admin-text-secondary) pt-1 flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs text-(--mce-admin-text-secondary)">
                        {`https://makechurcheazy.com/signup?ref=${userReferralsData?.code || ""}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (userReferralsData?.code) {
                            navigator.clipboard.writeText(`https://makechurcheazy.com/signup?ref=${userReferralsData.code}`);
                            setUserReferralCopied(true);
                            setTimeout(() => setUserReferralCopied(false), 2000);
                          }
                        }}
                        className="text-xs font-semibold text-(--mce-admin-accent-bright) hover:text-(--mce-admin-accent-bright) hover:underline shrink-0 cursor-pointer"
                      >
                        Copy Link
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Stats Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-(--mce-admin-bg)/60 border border-(--mce-admin-border)">
                  <div className="text-xs font-medium text-(--mce-admin-text-secondary) uppercase tracking-wider">Total Referred</div>
                  <div className="text-xl font-bold text-(--mce-admin-text) mt-1">
                    {userReferralsData?.stats?.totalSignups ?? 0}
                  </div>
                  <div className="text-xs text-(--mce-admin-text-muted) mt-0.5">Accounts created</div>
                </div>
                <div className="p-3.5 rounded-xl bg-(--mce-admin-bg)/60 border border-(--mce-admin-border)">
                  <div className="text-xs font-medium text-(--mce-admin-text-secondary) uppercase tracking-wider">Paid Conversions</div>
                  <div className="text-xl font-bold text-(--mce-admin-success) mt-1">
                    {userReferralsData?.stats?.paidSignups ?? 0}
                  </div>
                  <div className="text-xs text-(--mce-admin-text-muted) mt-0.5">Upgraded to paid</div>
                </div>
                <div className="p-3.5 rounded-xl bg-(--mce-admin-bg)/60 border border-(--mce-admin-border)">
                  <div className="text-xs font-medium text-(--mce-admin-text-secondary) uppercase tracking-wider">Pending (Free)</div>
                  <div className="text-xl font-bold text-(--mce-admin-warning) mt-1">
                    {userReferralsData?.stats?.pendingSignups ?? 0}
                  </div>
                  <div className="text-xs text-(--mce-admin-text-muted) mt-0.5">Active or on trial</div>
                </div>
                <div className="p-3.5 rounded-xl bg-(--mce-admin-bg)/60 border border-(--mce-admin-border)">
                  <div className="text-xs font-medium text-(--mce-admin-text-secondary) uppercase tracking-wider">Conversion Rate</div>
                  <div className="text-xl font-bold text-(--mce-admin-accent-bright) mt-1">
                    {userReferralsData?.stats?.conversionRate ?? 0}%
                  </div>
                  <div className="text-xs text-(--mce-admin-text-muted) mt-0.5">Paid conversion ratio</div>
                </div>
              </div>

              {/* Referred Accounts Table */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-(--mce-admin-text-secondary)">
                    Accounts Referred By This User ({userReferralsData?.referrals?.length || 0})
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setAssignMode("add_referee");
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-(--mce-admin-success) bg-(--mce-admin-success)/15 hover:bg-(--mce-admin-success)/15 border border-(--mce-admin-success)/50 rounded-lg transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    + Add Referred Account
                  </button>
                </div>

                {!userReferralsData?.referrals || userReferralsData.referrals.length === 0 ? (
                  <div className="text-center py-10 bg-(--mce-admin-bg)/40 rounded-xl border border-(--mce-admin-border) text-xs text-(--mce-admin-text-secondary)">
                    No users have signed up with this referral code yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-(--mce-admin-border)">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-(--mce-admin-bg)/80 text-(--mce-admin-text-secondary) uppercase tracking-wider text-xs border-b border-(--mce-admin-border)">
                        <tr>
                          <th scope="col" className="py-3 px-4">Referred Account</th>
                          <th scope="col" className="py-3 px-3">Status</th>
                          <th scope="col" className="py-3 px-3">Plan / Value</th>
                          <th scope="col" className="py-3 px-3">Signed Up</th>
                          <th scope="col" className="py-3 px-3">Converted At</th>
                          <th scope="col" className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-(--mce-admin-border) text-(--mce-admin-text-secondary)">
                        {userReferralsData.referrals.map((item: any) => (
                          <tr key={item.id} className="hover:bg-(--mce-admin-surface-hover)/40 transition-colors">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-(--mce-admin-text)">
                                {item.referredUser?.name || "Unknown"}
                              </div>
                              <div className="text-xs text-(--mce-admin-text-secondary)">
                                {item.referredUser?.email || "No email"}
                                {item.referredUser?.churchName ? ` • ${item.referredUser.churchName}` : ""}
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              {item.status === "paid" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50">
                                  <CheckCircle2 className="w-3 h-3 text-(--mce-admin-success)" />
                                  Paid
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-(--mce-admin-warning)/15 text-(--mce-admin-warning) border border-(--mce-admin-warning)/50">
                                  Free / Trial
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="font-medium text-(--mce-admin-text) uppercase text-xs">
                                {item.paidPlan || item.referredUser?.plan || "free"}
                              </span>
                              {item.paidAmount != null && item.paidAmount > 0 && (
                                <span className="text-xs text-(--mce-admin-success) block font-semibold">
                                  {item.paidCurrency || "$"}{item.paidAmount}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-(--mce-admin-text-secondary) text-xs">
                              {formatDateTime(item.createdAt)}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-(--mce-admin-text-secondary) text-xs">
                              {item.paidAt ? formatDateTime(item.paidAt) : "—"}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {item.referredUser?.id ? (
                                <Link
                                  href={`/admin/users/${item.referredUser.id}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-(--mce-admin-accent-bright) bg-(--mce-admin-accent)/15 hover:bg-(--mce-admin-accent)/15 border border-(--mce-admin-accent)/50 transition"
                                >
                                  View User
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              ) : (
                                <span className="text-(--mce-admin-text-muted)">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
      {assignMode && <AssignReferralDialog user={user} mode={assignMode} onClose={() => setAssignMode(null)} onLinked={() => void fetchUserReferrals()} />}
    </>
  );
}
