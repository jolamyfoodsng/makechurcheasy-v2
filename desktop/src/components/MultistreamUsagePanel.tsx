/**
 * MultistreamUsagePanel.tsx — hours used this month, plus each past stream.
 *
 * History is only read when it is opened, so the page costs nothing extra while projecting.
 */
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
  twitch: "Twitch", kick: "Kick", custom: "Custom (RTMP)", other: "Other",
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
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
}

/** "2 of 20 hours used" for whole hours, "2h 30m of 20 hours used" otherwise. */
export function usageTitle(usage: MultistreamUsageInfo, unlimited: boolean): string {
  if (unlimited) return `${formatHoursAndMinutes(usage.usedSeconds)} used this month`;
  const minutes = Math.floor(usage.usedSeconds / 60);
  const used = minutes % 60 === 0 && usage.usedSeconds % 3600 < 60 ? String(minutes / 60) : formatHoursAndMinutes(usage.usedSeconds);
  const total = Number.isInteger(usage.totalHours) ? `${usage.totalHours} hours` : formatHoursAndMinutes(usage.totalHours * 3600);
  return `${used} of ${total} used`;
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
  return [hours ? `${hours} hr` : "", rest ? `${rest} min` : ""].filter(Boolean).join(" ");
}

function streamDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function streamTime(entry: StreamHistoryEntry): string {
  const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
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
    <section className="multistream-usage" aria-label="Multi-stream hours">
      <div className="multistream-usage__summary">
        {!unlimited && (
          <svg className={`multistream-usage__ring multistream-usage__ring--${tone}`} viewBox="0 0 64 64" role="img" aria-label={`${percent}% of this month's hours used`}>
            <circle cx="32" cy="32" r="26" className="multistream-usage__track" />
            {percent > 0 && <circle cx="32" cy="32" r="26" className="multistream-usage__value" strokeDasharray={`${(RING * percent) / 100} ${RING}`} transform="rotate(-90 32 32)" />}
            <text x="32" y="32" dy=".36em" textAnchor="middle">{percent}%</text>
          </svg>
        )}
        <div className="multistream-usage__copy">
          <h3>{usageTitle(usage, unlimited)}</h3>
          <p className={usage.isExhausted && !unlimited ? "multistream-usage__none-left" : undefined}>
            {unlimited
              ? "Your plan has no hour limit."
              : usage.isExhausted
              ? "No hours left. Your plan's hours renew next month."
              : `${timeLeft(usage)} left this month`}
          </p>
        </div>
        <div className="multistream-usage__actions">
          <button type="button" className="app-btn" onClick={toggle} aria-expanded={open} aria-controls="multistream-history">
            <ChevronDown size={16} className={open ? "multistream-usage__chevron--open" : undefined} aria-hidden="true" />Usage history
          </button>
          {!unlimited && (
            <button type="button" className="app-btn app-btn--primary" onClick={onAddHours} title="Opens your MakeChurchEazy dashboard">
              <Plus size={16} aria-hidden="true" />Add hours
            </button>
          )}
        </div>
      </div>

      {open && (
        <div id="multistream-history" className="multistream-history">
          <div className="multistream-history__heading">
            <h3>Stream history</h3>
            <span className="multistream-history__month">
              <select value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Month">
                {months.map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </span>
          </div>
          {failed ? (
            <div className="multistream-history__message" role="alert">
              <span>{failed === "offline"
                ? "Could not load your stream history. Check your internet connection."
                : "Stream history isn't available right now. Your hours are still counted."}</span>
              <button type="button" className="app-btn" onClick={() => setAttempt((value) => value + 1)}><RefreshCw size={14} aria-hidden="true" />Try again</button>
            </div>
          ) : !streams ? (
            <p className="multistream-history__message" role="status">Loading…</p>
          ) : streams.length === 0 ? (
            <p className="multistream-history__message">No multi-streams in {monthLabel(month)}. Streams to more than one channel show here.</p>
          ) : (
            <table>
              <thead><tr><th scope="col">Date</th><th scope="col">Time</th><th scope="col">Platforms</th><th scope="col">Duration</th></tr></thead>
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
