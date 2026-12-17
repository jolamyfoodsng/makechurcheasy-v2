"use client";

import { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { AdminLoadError } from "@/components/admin/AdminUi";
import { getMultiPeriodActivity, type UserActionProps } from "../derived";
import ActivityScoreCards from "./ActivityScoreCards";
import ActivityMilestone from "./ActivityMilestone";
import ActivityUsage from "./ActivityUsage";
import ScreenshotDialog from "./ScreenshotDialog";
import { Shield, Crown, Clock, Monitor, BookOpen, Music, Mic, FileText, Mail, Zap, AlertTriangle, Activity, Smartphone, Check, Star, Tv, ExternalLink, Image as ImageIcon, Globe, Laptop, Layers, Search } from "lucide-react";
import { formatDuration, formatDateTime, formatEventName, type EngagementCounts } from "../types";

export default function ActivityTab({
  user,
  onPatch,
  onNavigate,
}: Pick<UserActionProps, "user" | "onPatch"> & { onNavigate: (tab: "emails" | "logs") => void }) {
  const t = useTranslations();
  const multiPeriodActivity = useMemo(() => getMultiPeriodActivity(user), [user]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [activityPageLoading, setActivityPageLoading] = useState(false);
  const [activityPageError, setActivityPageError] = useState("");
  const activityPage = user.activityPage || 1;

  const loadActivityPage = useCallback(
    async (nextPage: number) => {
      if (nextPage < 1 || (user.activityPageCount && nextPage > user.activityPageCount)) return;
      setActivityPageLoading(true);
      setActivityPageError("");
      try {
        const res = await fetch(`/api/admin/users/${user.id}?activityPage=${nextPage}&paymentsPage=${user.paymentPage || 1}`, { credentials: "include" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        onPatch({
          activity: data.activity || [],
          activityPage: data.activityPage || nextPage,
          activityPageCount: data.activityPageCount || 1,
          activityCount: data.activityCount || 0,
        });
      } catch (err: any) {
        setActivityPageError(err?.message || "Could not load activity history. Try again.");
      } finally {
        setActivityPageLoading(false);
      }
    },
    [user.id, user.activityPageCount, user.paymentPage, onPatch],
  );

  return (
    <>
      <section aria-label="User activity" className="space-y-4">
      <ActivityScoreCards user={user} multiPeriodActivity={multiPeriodActivity} />
      <ActivityMilestone user={user} onPreview={setPreviewUrl} />
      <ActivityUsage user={user} onNavigate={onNavigate} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-9 h-9 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center"><Activity className="w-4 h-4 text-(--mce-admin-accent-bright)" /></div>
            <div>
              <h2 className="text-sm font-semibold text-(--mce-admin-text)">Recent activity</h2>
              <p className="text-xs text-(--mce-admin-text-muted)">Latest recorded account events</p>
            </div>
          </div>
          {user.activity?.length ? (
            <ol className="space-y-0">
              {user.activity.map((event, index) => {
                const props = (event.properties || {}) as Record<string, unknown>;
                const screenshotUrl = typeof props.screenshotUrl === "string" ? props.screenshotUrl : null;
                const isFirstPresentation = event.event === "first_presentation" || event.event === "first_presentation_milestone";
                const isModeSwitched = event.event === "overlay_mode_switched";
                const isBiblePresent = event.event === "bible_present";
                const isWorshipPresent = event.event === "worship_song_presented";
                const isPaymentSuccess = event.event === "payment_made" || event.event === "payment_success" || event.event === "billing_success";
                const isPaymentFailure = event.event === "payment_failure" || event.event === "payment_failed" || event.event === "billing_failed";
                const isPaymentCancelled = event.event === "payment_cancelled" || event.event === "subscription_cancelled";
                const isTrialEvent = event.event.startsWith("trial_");
                const isAmbassadorEvent = event.event.includes("ambassador");
                const isPasscodeEvent = event.event.includes("passcode");
                const isAdminEvent = event.event.startsWith("admin_");
                const isDowngradeEvent = event.event.includes("downgrade");

                return (
                  <li key={`${event.event}-${event.timestamp || index}`} className="flex gap-3 border-l border-(--mce-admin-border) pl-4 pb-5 last:pb-0">
                    <span className={`-ml-[21px] mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 bg-(--mce-admin-surface) ${
                      isPaymentFailure
                        ? "border-(--mce-admin-danger) bg-(--mce-admin-danger)/25"
                        : isPaymentSuccess
                          ? "border-(--mce-admin-success) bg-(--mce-admin-success)/25"
                          : isPaymentCancelled
                            ? "border-(--mce-admin-warning) bg-(--mce-admin-warning)/25"
                            : isAmbassadorEvent || isPasscodeEvent
                              ? "border-(--mce-admin-accent) bg-(--mce-admin-accent)/25"
                              : isTrialEvent
                                ? "border-(--mce-admin-accent) bg-(--mce-admin-accent)/25"
                                : isFirstPresentation
                                  ? "border-(--mce-admin-warning) bg-(--mce-admin-warning)/25"
                                  : isModeSwitched
                                    ? "border-(--mce-admin-accent)"
                                    : isBiblePresent
                                      ? "border-(--mce-admin-accent)"
                                      : isWorshipPresent
                                        ? "border-(--mce-admin-accent)"
                                        : "border-(--mce-admin-border-strong)"
                    }`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-(--mce-admin-text)">{formatEventName(event.event)}</p>
                        {isFirstPresentation && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-warning)/15 text-(--mce-admin-warning) border border-(--mce-admin-warning)/50">
                            <Star className="w-2.5 h-2.5" /> Milestone
                          </span>
                        )}
                        {isPaymentSuccess && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50">
                            <Check className="w-2.5 h-2.5" /> Payment Success
                          </span>
                        )}
                        {isPaymentFailure && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-danger)/15 text-(--mce-admin-danger) border border-(--mce-admin-danger)/50">
                            <AlertTriangle className="w-2.5 h-2.5" /> Payment Failed
                          </span>
                        )}
                        {isPaymentCancelled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-warning)/15 text-(--mce-admin-warning) border border-(--mce-admin-warning)/50">
                            Cancelled
                          </span>
                        )}
                        {isAmbassadorEvent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                            <Crown className="w-2.5 h-2.5" /> Ambassador
                          </span>
                        )}
                        {isPasscodeEvent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                            Passcode
                          </span>
                        )}
                        {isTrialEvent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                            <Clock className="w-2.5 h-2.5" /> Trial
                          </span>
                        )}
                        {isAdminEvent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                            <Shield className="w-2.5 h-2.5" /> Admin
                          </span>
                        )}
                        {isDowngradeEvent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)">
                            Downgraded
                          </span>
                        )}
                        {typeof props.mode === "string" && props.mode && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                            <Tv className="w-2.5 h-2.5" /> {props.mode}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-(--mce-admin-text-muted)">{formatDateTime(event.timestamp)}</p>

                      {/* Event Details Chips */}
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                        {typeof props.source === "string" && props.source && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)">
                            Source: {props.source}
                          </span>
                        )}
                        {typeof props.module === "string" && props.module && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)">
                            Module: {props.module}
                          </span>
                        )}
                        {typeof props.ref === "string" && props.ref && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                            Ref: {props.ref}
                          </span>
                        )}
                        {typeof props.translation === "string" && props.translation && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)">
                            Version: {props.translation}
                          </span>
                        )}
                        {typeof props.songTitle === "string" && props.songTitle && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                            Song: {props.songTitle}
                          </span>
                        )}
                        {typeof props.type === "string" && props.type && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)">
                            Type: {props.type}
                          </span>
                        )}
                        {typeof props.overlayMode === "string" && props.overlayMode && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                            Mode: {props.overlayMode}
                          </span>
                        )}
                        {typeof props.appVersion === "string" && props.appVersion && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)">
                            v{props.appVersion}
                          </span>
                        )}
                        {typeof props.platform === "string" && props.platform && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)">
                            {props.platform}
                          </span>
                        )}
                        {typeof props.method === "string" && props.method && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)">
                            Method: {props.method}
                          </span>
                        )}
                        {typeof props.trialDaysLeft === "number" && (
                          <span className="px-2 py-0.5 rounded bg-(--mce-admin-warning)/15 text-(--mce-admin-warning) border border-(--mce-admin-warning)/50">
                            Trial: {props.trialDaysLeft} days left
                          </span>
                        )}
                      </div>

                      {/* Inline Screenshot Thumbnail if available */}
                      {screenshotUrl && (
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() => setPreviewUrl(screenshotUrl)}
                            className="group relative block overflow-hidden rounded-lg border border-(--mce-admin-border) bg-(--mce-admin-bg)/60 hover:border-(--mce-admin-accent) transition cursor-pointer"
                          >
                            <img
                              src={screenshotUrl}
                              alt="Activity OBS Screenshot"
                              className="h-20 w-auto object-cover transition duration-200 group-hover:opacity-90"
                            />
                            <div className="absolute inset-0 bg-(--mce-admin-bg)/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-xs text-(--mce-admin-text) font-medium">
                              Enlarge
                            </div>
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="rounded-xl border border-dashed border-(--mce-admin-border) px-4 py-8 text-center text-sm text-(--mce-admin-text-muted)">No activity events recorded yet.</p>
          )}

          {activityPageError && (
            <p role="alert" className="mt-4 rounded-xl border border-(--mce-admin-danger)/50 bg-(--mce-admin-danger)/15 px-4 py-2.5 text-xs text-(--mce-admin-danger)">
              {activityPageError}
            </p>
          )}

          {/* Activity Numbered Pagination Bar */}
          {user.activityPageCount && user.activityPageCount > 1 ? (
            <div className="mt-5 border-t border-(--mce-admin-border) pt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs text-(--mce-admin-text-muted)">
                Page {activityPage} of {user.activityPageCount} · {user.activityCount?.toLocaleString() ?? 0} total events
              </p>
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => void loadActivityPage(activityPage - 1)}
                  disabled={activityPage <= 1 || activityPageLoading}
                  className="rounded-lg border border-(--mce-admin-border) px-3 py-1.5 text-xs font-medium text-(--mce-admin-text-secondary) hover:bg-(--mce-admin-surface-hover) disabled:opacity-40 transition-colors"
                >
                  Previous
                </button>
                {Array.from({ length: user.activityPageCount }, (_, i) => i + 1)
                  .filter((pageNum) => {
                    if (pageNum === 1 || pageNum === user.activityPageCount) return true;
                    return Math.abs(pageNum - activityPage) <= 2;
                  })
                  .reduce<(number | string)[]>((acc, pageNum, idx, arr) => {
                    if (idx > 0) {
                      const prev = arr[idx - 1];
                      if (typeof prev === "number" && pageNum - prev > 1) {
                        acc.push(`ellipsis-${prev}`);
                      }
                    }
                    acc.push(pageNum);
                    return acc;
                  }, [])
                  .map((item) => {
                    if (typeof item === "string") {
                      return (
                        <span key={item} className="px-1.5 text-xs text-(--mce-admin-text-muted) select-none">
                          …
                        </span>
                      );
                    }
                    const isCurrent = item === activityPage;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => void loadActivityPage(item)}
                        disabled={activityPageLoading}
                        className={`min-w-[32px] h-8 rounded-lg px-2 text-xs font-medium transition-colors ${
                          isCurrent
                            ? "bg-(--mce-admin-accent) text-(--mce-admin-text) font-semibold shadow-sm"
                            : "border border-(--mce-admin-border) text-(--mce-admin-text-secondary) hover:bg-(--mce-admin-surface-hover) hover:text-(--mce-admin-text)"
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                <button
                  type="button"
                  onClick={() => void loadActivityPage(activityPage + 1)}
                  disabled={activityPage >= (user.activityPageCount || 1) || activityPageLoading}
                  className="rounded-lg border border-(--mce-admin-border) px-3 py-1.5 text-xs font-medium text-(--mce-admin-text-secondary) hover:bg-(--mce-admin-surface-hover) disabled:opacity-40 transition-colors"
                >
                  {activityPageLoading ? "Loading…" : "Next"}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-9 h-9 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center"><Smartphone className="w-4 h-4 text-(--mce-admin-accent-bright)" /></div>
            <div>
              <h2 className="text-sm font-semibold text-(--mce-admin-text)">Connected devices</h2>
              <p className="text-xs text-(--mce-admin-text-muted)">{user.devices?.length ?? 0} active device{user.devices?.length === 1 ? "" : "s"}</p>
            </div>
          </div>
          {user.devices?.length ? (
            <ul className="divide-y divide-(--mce-admin-border)">
              {user.devices.map((device) => (
                <li key={device.deviceId} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-(--mce-admin-text)">{device.deviceName || device.appPlatform || "Unknown device"}{device.appVersion ? ` · ${device.appVersion}` : ""}</p>
                    <p className="mt-1 truncate font-mono text-xs text-(--mce-admin-text-muted)">{device.deviceId || "Device ID unavailable"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex rounded-full bg-(--mce-admin-success)/15 px-2 py-0.5 text-xs text-(--mce-admin-success)">Connected</span>
                    <p className="mt-1 text-xs text-(--mce-admin-text-muted)">Last seen {formatDateTime(device.lastSeen)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-(--mce-admin-border) px-4 py-8 text-center text-sm text-(--mce-admin-text-muted)">No connected devices.</p>
          )}
        </div>
      </div>
      </section>
      {previewUrl && <ScreenshotDialog url={previewUrl} onClose={() => setPreviewUrl(null)} />}
    </>
  );
}
