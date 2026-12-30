"use client";

import { useCallback, useState } from "react";
import { Activity, AlertTriangle, RefreshCw } from "lucide-react";
import { AdminPagination } from "@/components/admin/AdminUi";
import type { UserActionProps } from "../derived";
import { formatDateTime } from "../types";
import { toActivityRows, type ActivityRow } from "./activityRows";
import { versionWithoutProblemReports } from "./problemReports";

const PAGE_SIZES = [10, 50, 100];
const DEFAULT_PAGE_SIZE = 50;

const DOT: Record<ActivityRow["tone"], string> = {
  problem: "border-(--mce-admin-danger) bg-(--mce-admin-danger)",
  setup: "border-(--mce-admin-success) bg-(--mce-admin-success)",
  use: "border-(--mce-admin-accent) bg-(--mce-admin-accent)",
  account: "border-(--mce-admin-accent) bg-(--mce-admin-surface)",
  money: "border-(--mce-admin-warning) bg-(--mce-admin-warning)",
  info: "border-(--mce-admin-border-strong) bg-(--mce-admin-surface)",
};

const TAG: Partial<Record<ActivityRow["tone"], { label: string; className: string }>> = {
  problem: { label: "Problem", className: "adm-badge adm-badge--danger" },
  setup: { label: "Setup", className: "adm-badge adm-badge--success" },
  money: { label: "Billing", className: "adm-badge adm-badge--warning" },
};

/** What this person did, newest first, in plain words. "Problems" shows only what went wrong for them. */
export default function RecentActivity({
  user,
  onPatch,
  onPreview,
}: Pick<UserActionProps, "user" | "onPatch"> & { onPreview: (url: string) => void }) {
  // What the server last sent, so the controls always match the rows below them.
  const filter = user.activityFilter ?? "all";
  const page = user.activityPage || 1;
  const pageSize = user.activityPageSize || DEFAULT_PAGE_SIZE;
  const total = user.activityCount ?? 0;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const rows = toActivityRows(user.activity ?? []);
  const oldVersion = filter === "problems" ? versionWithoutProblemReports(user.devices) : null;

  const load = useCallback(
    async (nextPage: number, nextFilter: "all" | "problems", nextSize: number) => {
      setLoading(true);
      setError("");
      try {
        const query = new URLSearchParams({ activityPage: String(nextPage), activityLimit: String(nextSize), paymentsPage: String(user.paymentPage || 1) });
        if (nextFilter === "problems") query.set("activityFilter", "problems");
        const res = await fetch(`/api/admin/users/${user.id}?${query}`, { credentials: "include" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        onPatch({
          activity: data.activity || [],
          activityPage: data.activityPage || nextPage,
          activityPageSize: data.activityPageSize || nextSize,
          activityFilter: nextFilter,
          activityPageCount: data.activityPageCount || 1,
          activityCount: data.activityCount || 0,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load the activity");
      } finally {
        setLoading(false);
      }
    },
    [user.id, user.paymentPage, onPatch],
  );

  return (
    <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center"><Activity className="w-4 h-4 text-(--mce-admin-accent-bright)" /></div>
          <div>
            <h2 className="text-sm font-semibold text-(--mce-admin-text)">Recent activity</h2>
            <p className="text-xs text-(--mce-admin-text-muted)">What they did and what went wrong, newest first</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="adm-btn" disabled={loading} onClick={() => void load(page, filter, pageSize)}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
            Reload
          </button>
          <div className="adm-seg" role="group" aria-label="Which activity to show">
            {(["all", "problems"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                disabled={loading}
                onClick={() => { if (filter !== id) void load(1, id, pageSize); }}
                className={`adm-seg__item ${filter === id ? "adm-seg__item--active" : ""}`}
              >
                {id === "all" ? "Everything" : "Problems only"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {rows.length ? (
        <ol className="space-y-0" aria-busy={loading}>
          {rows.map((row) => {
            const tag = TAG[row.tone];
            return (
              <li key={row.key} className="flex gap-3 border-l border-(--mce-admin-border) pl-4 pb-5 last:pb-0">
                <span className={`-ml-[21px] mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 ${DOT[row.tone]}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-(--mce-admin-text)">
                      {row.title}
                      {row.count > 1 && <span className="font-normal text-(--mce-admin-text-secondary)"> ×{row.count}</span>}
                    </p>
                    {tag && (
                      <span className={tag.className}>
                        {row.tone === "problem" && <AlertTriangle className="w-3 h-3" aria-hidden="true" />} {tag.label}
                      </span>
                    )}
                  </div>
                  {row.detail && <p className="mt-0.5 text-xs text-(--mce-admin-text-secondary) break-words">{row.detail}</p>}
                  {row.trialDaysLeft !== null && <p className="mt-0.5 text-xs text-(--mce-admin-text-secondary)">Trial: {row.trialDaysLeft} days left</p>}
                  <p className="mt-0.5 text-xs text-(--mce-admin-text-muted)">{formatDateTime(row.timestamp)}</p>
                  {row.screenshotUrl && (
                    <button
                      type="button"
                      onClick={() => onPreview(row.screenshotUrl as string)}
                      className="mt-2 block overflow-hidden rounded-lg border border-(--mce-admin-border) hover:border-(--mce-admin-accent) cursor-pointer"
                      aria-label="Enlarge the screenshot"
                    >
                      <img src={row.screenshotUrl} alt="What was on screen" className="h-20 w-auto object-cover" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed border-(--mce-admin-border) px-4 py-8 text-center text-sm text-(--mce-admin-text-muted)">
          {oldVersion
            ? `This person uses app version ${oldVersion}, which cannot report OBS, vMix or setup problems. They may still have had some. New problems will show here after they update.`
            : filter === "problems" ? "No problems recorded for this person." : "No activity recorded yet."}
        </p>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-(--mce-admin-danger)/50 bg-(--mce-admin-danger)/15 px-4 py-2.5 text-xs text-(--mce-admin-danger)">{error}</p>
      )}

      {total > PAGE_SIZES[0] && (
        <div className="mt-4">
          <AdminPagination
            page={page}
            pageSize={pageSize}
            total={total}
            noun="events"
            onPage={(next) => { if (!loading) void load(next, filter, pageSize); }}
          />
          <div className="adm-pager" style={{ justifyContent: "flex-end", borderTop: 0, paddingTop: 0 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              Events per page
              <select
                value={pageSize}
                disabled={loading}
                onChange={(event) => void load(1, filter, Number(event.target.value))}
                className="adm-input"
                style={{ width: "auto", height: 28 }}
              >
                {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
