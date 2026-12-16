"use client";

import { Activity } from "lucide-react";
import { type UserDetail } from "../types";

export default function ActivityScoreCards({ user, multiPeriodActivity }: { user: UserDetail; multiPeriodActivity: ReturnType<typeof import("../derived").getMultiPeriodActivity> | null }) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Daily Activity (Past 24h) */}
        <div className="rounded-2xl border border-(--mce-admin-border) bg-(--mce-admin-surface) p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-(--mce-admin-accent-bright)">
                Daily Activity (24h)
              </span>
              {multiPeriodActivity && (
                <span className={`px-2 py-0.5 rounded text-xs font-bold border ${multiPeriodActivity.daily.badgeBg}`}>
                  {multiPeriodActivity.daily.grade}
                </span>
              )}
            </div>
            <p className="mt-2 text-3xl font-bold font-mono text-(--mce-admin-accent-bright)">
              {multiPeriodActivity ? `${multiPeriodActivity.daily.score}%` : "0%"}
            </p>
            <div className="mt-2 h-1.5 w-full bg-(--mce-admin-surface-raised) rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-(--mce-admin-accent) transition-all duration-300"
                style={{ width: `${Math.max(4, multiPeriodActivity?.daily.score ?? 0)}%` }}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-(--mce-admin-text-secondary)">
            {multiPeriodActivity && multiPeriodActivity.daily.score > 0
              ? "Active interactions within the last 24 hours"
              : "No actions recorded in the past 24 hours"}
          </p>
        </div>

        {/* 2. Weekly Activity (Past 7d) */}
        <div className="rounded-2xl border border-(--mce-admin-border) bg-(--mce-admin-surface) p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-(--mce-admin-accent-bright)">
                Weekly Activity (7d)
              </span>
              {multiPeriodActivity && (
                <span className={`px-2 py-0.5 rounded text-xs font-bold border ${multiPeriodActivity.weekly.badgeBg}`}>
                  {multiPeriodActivity.weekly.grade}
                </span>
              )}
            </div>
            <p className="mt-2 text-3xl font-bold font-mono text-(--mce-admin-accent-bright)">
              {multiPeriodActivity ? `${multiPeriodActivity.weekly.score}%` : "0%"}
            </p>
            <div className="mt-2 h-1.5 w-full bg-(--mce-admin-surface-raised) rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-(--mce-admin-accent) transition-all duration-300"
                style={{ width: `${Math.max(4, multiPeriodActivity?.weekly.score ?? 0)}%` }}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-(--mce-admin-text-secondary)">
            {multiPeriodActivity && multiPeriodActivity.weekly.score > 0
              ? "Weekly services, presentations & device usage"
              : "No activity recorded in the past 7 days"}
          </p>
        </div>

        {/* 3. Monthly Activity (Past 30d) */}
        <div className="rounded-2xl border border-(--mce-admin-border) bg-(--mce-admin-surface) p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-(--mce-admin-success)">
                Monthly Activity (30d)
              </span>
              {multiPeriodActivity && (
                <span className={`px-2 py-0.5 rounded text-xs font-bold border ${multiPeriodActivity.monthly.badgeBg}`}>
                  {multiPeriodActivity.monthly.grade}
                </span>
              )}
            </div>
            <p className="mt-2 text-3xl font-bold font-mono text-(--mce-admin-success)">
              {multiPeriodActivity ? `${multiPeriodActivity.monthly.score}%` : "0%"}
            </p>
            <div className="mt-2 h-1.5 w-full bg-(--mce-admin-surface-raised) rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-(--mce-admin-success) transition-all duration-300"
                style={{ width: `${Math.max(4, multiPeriodActivity?.monthly.score ?? 0)}%` }}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-(--mce-admin-text-secondary)">
            Comprehensive 30-day platform health & adoption score
          </p>
        </div>

        {/* 4. Connected Hardware & App Details */}
        <div className="rounded-2xl border border-(--mce-admin-border) bg-(--mce-admin-surface) p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-(--mce-admin-text-secondary)">
                Connected Hardware
              </span>
              <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                user.activationMilestones?.obsConnected ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50" : "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)"
              }`}>
                {user.activationMilestones?.obsConnected ? "OBS Live" : "OBS Offline"}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-(--mce-admin-text)">
              {user.devices?.length ?? 0} active device{user.devices?.length === 1 ? "" : "s"}
            </p>
            <p className="mt-1 text-xs text-(--mce-admin-text-secondary)">
              {user.appVersion ? `v${user.appVersion} (${user.appPlatform || "Desktop"})` : "No desktop client recorded"}
            </p>
          </div>
          <div className="mt-3 pt-2 border-t border-(--mce-admin-border) flex items-center justify-between text-xs text-(--mce-admin-text-secondary)">
            <span>Hardware paired:</span>
            <span className={user.activationMilestones?.devicePaired ? "text-(--mce-admin-success) font-semibold" : "text-(--mce-admin-text-muted)"}>
              {user.activationMilestones?.devicePaired ? "Yes" : "No"}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
