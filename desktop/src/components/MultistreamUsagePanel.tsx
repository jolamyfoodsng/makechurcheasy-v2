/**
 * MultistreamUsagePanel.tsx — hours used this month, plus each past stream.
 *
 * History is only read when it is opened, so the page costs nothing extra while projecting.
 */
import { uiLocale } from "../i18n/uiLocale";
import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ChevronDown, Plus, RefreshCw } from "./icons/NativeIcons";
import { formatHoursAndMinutes, type MultistreamUsageInfo } from "../services/broadcastUsageService";
import { fetchStreamHistory, StreamHistoryUnavailableError, type StreamHistoryEntry } from "../services/multistreamHistoryService";
import "./MultistreamUsagePanel.css";

const OPEN_KEY = "mce-multistream-history-open";
/** Stream records are kept for 90 days. */
const MONTHS_SHOWN = 3;
const RING = 2 * Math.PI * 26;

const PLATFORM_NAMES: Record<string, string> = {
  youtube: "YouTube", facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok",
  twitch: "Twitch", kick: "Kick", get custom() { return i18n.t("ui.customRtmp"); }, get other() { return i18n.t("ui.other"); },
};

export interface MultistreamUsagePanelProps {
  usage: MultistreamUsageInfo;
  unlimited: boolean;
  onAddHours: () => void;
  renderPlatformIcon: (platform: string) => ReactNode;
}

/** The current month and the ones before it, newest first, as "2026-12". */
export function recentMonths(now = new Date(), count = MONTHS_SHOWN): string[] {
  return Array.from({ length: count }, (_, back) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)).toISOString().slice(0, 7));
}

function monthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString(uiLocale(), { month: "long", year: "numeric", timeZone: "UTC" });
}

/** "2 of 20 hours used" for whole hours, "2h 30m of 20 hours used" otherwise. */
export function usageTitle(usage: MultistreamUsageInfo, unlimited: boolean): string {
  if (unlimited) return i18n.t("ui.usedThisMonth", { value: formatHoursAndMinutes(usage.usedSeconds) });
  const minutes = Math.floor(usage.usedSeconds / 60);
  const used = minutes % 60 === 0 && usage.usedSeconds % 3600 < 60 ? String(minutes / 60) : formatHoursAndMinutes(usage.usedSeconds);
  const total = Number.isInteger(usage.totalHours) ? i18n.t("ui.hours", { totalHours: usage.totalHours }) : formatHoursAndMinutes(usage.totalHours * 3600);
  return i18n.t("ui.ofUsed2", { used, total });
}

/** Rounded up to the minute, so the time used and the time left add up to the total. */
export function timeLeft(usage: MultistreamUsageInfo): string {
  return formatHoursAndMinutes(Math.ceil(usage.remainingSeconds / 60) * 60);
}

export function streamDuration(seconds: number): string {
  if (seconds < 60) return "Under 1 min";
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? i18n.t("ui.hr", { hours }) : "", rest ? i18n.t("ui.min2", { rest }) : ""].filter(Boolean).join(" ");
}

function streamDate(iso: string): string {
  return new Date(iso).toLocaleDateString(uiLocale(), { weekday: "short", month: "short", day: "numeric" });
}

function streamTime(entry: StreamHistoryEntry): string {
  const time = (iso: string) => new Date(iso).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit" });
  return entry.live ? `${time(entry.startedAt)} – now` : `${time(entry.startedAt)} – ${time(entry.endedAt)}`;
}

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) === "true";
  } catch {
    return false;
  }
}

export function MultistreamUsagePanel({ usage, unlimited, onAddHours, renderPlatformIcon }: MultistreamUsagePanelProps) {
  const { t: tr } = useTranslation();
  const [open, setOpen] = useState(readOpen);
  const months = useMemo(() => recentMonths(), []);
  const [month, setMonth] = useState(months[0]);
  const [streams, setStreams] = useState<StreamHistoryEntry[] | null>(null);
  const [failed, setFailed] = useState<"offline" | "unavailable" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setStreams(null);
    setFailed(null);
    fetchStreamHistory(month)
      .then((rows) => { if (!cancelled) setStreams(rows); })
      .catch((error) => {
        if (!cancelled) setFailed(error instanceof StreamHistoryUnavailableError ? "unavailable" : "offline");
      });
    return () => { cancelled = true; };
  }, [open, month, attempt]);

  const toggle = useCallback(() => {
    setOpen((was) => {
      try {
        localStorage.setItem(OPEN_KEY, String(!was));
      } catch {
        // Storage blocked: the choice lasts for this visit only.
      }
      return !was;
    });
  }, []);

  const percent = Math.min(100, Math.max(0, usage.percentageUsed));
  const tone = usage.isExhausted ? "error" : percent >= 80 ? "warning" : "normal";

  return (
    <section className="multistream-usage" aria-label={tr("ui.multiStreamHours")}>
      <div className="multistream-usage__summary">
        {!unlimited && (
          <svg className={`multistream-usage__ring multistream-usage__ring--${tone}`} viewBox="0 0 64 64" role="img" aria-label={tr("ui.ofThisMonthSHoursUsed", { percent })}>
            <circle cx="32" cy="32" r="26" className="multistream-usage__track" />
            {percent > 0 && <circle cx="32" cy="32" r="26" className="multistream-usage__value" strokeDasharray={`${(RING * percent) / 100} ${RING}`} transform="rotate(-90 32 32)" />}
            <text x="32" y="32" dy=".36em" textAnchor="middle">{percent}%</text>
          </svg>
        )}
        <div className="multistream-usage__copy">
          <h3>{usageTitle(usage, unlimited)}</h3>
          <p className={usage.isExhausted && !unlimited ? "multistream-usage__none-left" : undefined}>
            {unlimited
              ? tr("ui.yourPlanHasNoHourLimit")
              : usage.isExhausted
              ? tr("ui.noHoursLeftYourPlanSHours")
              : tr("ui.leftThisMonth", { value: timeLeft(usage) })}
          </p>
        </div>
        <div className="multistream-usage__actions">
          <button type="button" className="app-btn" onClick={toggle} aria-expanded={open} aria-controls="multistream-history">
            <ChevronDown size={16} className={open ? "multistream-usage__chevron--open" : undefined} aria-hidden="true" />{tr("ui.usageHistory")}
          </button>
          {!unlimited && (
            <button type="button" className="app-btn app-btn--primary" onClick={onAddHours} title={tr("ui.opensYourMakechurcheazyDashboard")}>
              <Plus size={16} aria-hidden="true" />{tr("ui.addHours")}
            </button>
          )}
        </div>
      </div>

      {open && (
        <div id="multistream-history" className="multistream-history">
          <div className="multistream-history__heading">
            <h3>{tr("ui.streamHistory")}</h3>
            <span className="multistream-history__month">
              <select value={month} onChange={(event) => setMonth(event.target.value)} aria-label={tr("ui.month")}>
                {months.map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </span>
          </div>
          {failed ? (
            <div className="multistream-history__message" role="alert">
              <span>{failed === "offline"
                ? tr("ui.couldNotLoadYourStreamHistoryCheck")
                : tr("ui.streamHistoryIsnTAvailableRightNow")}</span>
              <button type="button" className="app-btn" onClick={() => setAttempt((value) => value + 1)}><RefreshCw size={14} aria-hidden="true" />{tr("ui.tryAgain")}</button>
            </div>
          ) : !streams ? (
            <p className="multistream-history__message" role="status">{tr("ui.loading")}</p>
          ) : streams.length === 0 ? (
            <p className="multistream-history__message">{tr("ui.noMultiStreamsIn")} {monthLabel(month)}{tr("ui.streamsToMoreThanOneChannelShow")}</p>
          ) : (
            <table>
              <thead><tr><th scope="col">{tr("ui.date")}</th><th scope="col">{tr("ui.time")}</th><th scope="col">{tr("ui.platforms")}</th><th scope="col">{tr("ui.duration")}</th></tr></thead>
              <tbody>
                {streams.map((entry) => (
                  <tr key={`${entry.startedAt}-${entry.endedAt}`}>
                    <td>{streamDate(entry.startedAt)}</td>
                    <td>{streamTime(entry)}</td>
                    <td>
                      <span className="multistream-history__platforms">
                        {entry.platforms.map((platform) => {
                          const name = PLATFORM_NAMES[platform] || platform;
                          return <span key={platform} role="img" aria-label={name} title={name}>{renderPlatformIcon(platform)}</span>;
                        })}
                      </span>
                    </td>
                    <td>{streamDuration(entry.usedSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

export default MultistreamUsagePanel;
