"use client";

import { useCallback, useEffect, useState } from "react";

export interface TabCounts {
  logs: number | null;
  emails: number | null;
  referrals: number | null;
  liveHelp: number | null;
}

/**
 * Small counts for the tab badges (errors, emails, referrals) so they show before a tab is opened.
 * Each tab reports its own total again once it loads, so the badge never goes stale.
 */
export function useTabCounts(userId: string, refreshKey: number) {
  const [counts, setCounts] = useState<TabCounts>({ logs: null, emails: null, referrals: null, liveHelp: null });

  useEffect(() => {
    let cancelled = false;
    const get = (url: string, pick: (data: any) => number, key: keyof TabCounts) =>
      fetch(url, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : Promise.reject(r)))
        .then((data) => {
          if (!cancelled) setCounts((c) => ({ ...c, [key]: pick(data) }));
        })
        .catch(() => {
          /* a missing badge is fine; the tab itself shows an error with retry */
        });
    void get(`/api/admin/users/${userId}/error-logs?limit=1`, (d) => d.total || 0, "logs");
    void get(`/api/admin/users/${userId}/emails?limit=1`, (d) => d.total || 0, "emails");
    void get(`/api/admin/users/${userId}/referrals`, (d) => d?.stats?.totalSignups ?? 0, "referrals");
    void get(`/api/admin/users/${userId}/live-help`, (d) => d.total || 0, "liveHelp");
    return () => {
      cancelled = true;
    };
  }, [userId, refreshKey]);

  const set = useCallback((key: keyof TabCounts, total: number) => setCounts((c) => (c[key] === total ? c : { ...c, [key]: total })), []);
  const reportLogs = useCallback((total: number) => set("logs", total), [set]);
  const reportEmails = useCallback((total: number) => set("emails", total), [set]);
  const reportReferrals = useCallback((total: number) => set("referrals", total), [set]);
  const reportLiveHelp = useCallback((total: number) => set("liveHelp", total), [set]);
  return { counts, reportLogs, reportEmails, reportReferrals, reportLiveHelp };
}
