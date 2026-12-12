/**
 * Shared shape and small helpers for the Dock Time tools.
 *
 * The browser overlay receives this packet unchanged, so the timer keeps
 * advancing and the clock keeps updating inside OBS without repeated Dock
 * requests.
 */

import type { ClockTemplateId } from "./clockFaces";

export type DockTimeTool = "timer" | "clock";
export type DockTimeDisplayMode = "fullscreen" | "lower-third";
export type DockTimePlacement =
  | "left"
  | "right"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "center";

/** The original five styles plus the drawn templates in dock/clockFaces.ts. */
export type DockClockTheme =
  | "digital-modern"
  | "analog-wall"
  | "broadcast-pill"
  | "neon"
  | "elegant"
  | ClockTemplateId;

export interface DockTimerOverlayState {
  /** Seconds already elapsed before the current running period. */
  elapsedSeconds: number;
  /** Epoch milliseconds marking when the current running period began. */
  startedAt: number | null;
  running: boolean;
}

export interface DockClockOverlayState {
  theme?: DockClockTheme;
  color?: string;
  transparentBg?: boolean;
  /**
   * Fill colour for the card/backdrop when `transparentBg` is false.
   * Missing/undefined keeps each theme's own built-in solid-background colour.
   */
  backgroundColor?: string;
  hour12: boolean;
  showSeconds: boolean;
  showDate: boolean;
  /**
   * "Set time": how far the shown clock is from the computer clock, in ms.
   * 0 or missing = automatic (the computer's time). It keeps running from the set time.
   */
  offsetMs?: number;
  /** Lower-third text size; md when missing. */
  size?: DockClockSize;
}

export type DockClockSize = "xs" | "sm" | "md" | "lg";

export function isClockSize(value: unknown): value is DockClockSize {
  return value === "xs" || value === "sm" || value === "md" || value === "lg";
}

export interface DockTimeOverlayData {
  tool: DockTimeTool;
  mode: DockTimeDisplayMode;
  placement: DockTimePlacement;
  label: string;
  timer?: DockTimerOverlayState;
  clock?: DockClockOverlayState;
  timestamp: number;
}

/** The one source used for Time's output, full-screen or lower-third — the overlay page itself
 *  reads `mode` from the packet and lays itself out accordingly, so one OBS source covers both. */
export const DOCK_TIME_SOURCE_NAME = "MCE Time";
/** Retired: Time used to push to a second, separate source for lower-third mode. Kept only so a
 *  push/clear can tidy up that old source if a church's OBS scene still has it from before. */
export const DOCK_TIME_LOWER_THIRD_SOURCE_NAME = "MCE Lower Third - Time";

export function getDockTimeSourceName(_mode: DockTimeDisplayMode): string {
  return DOCK_TIME_SOURCE_NAME;
}

const DAY_MS = 86_400_000;

/** A set-time offset kept within a day either way; anything else is automatic. */
export function sanitizeClockOffset(value: unknown): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && Math.abs(n) <= DAY_MS ? n : 0;
}

/** The time the clock shows: the computer clock, shifted when a time was set. */
export function clockNow(clock: Pick<DockClockOverlayState, "offsetMs"> | undefined, now = Date.now()): number {
  return now + sanitizeClockOffset(clock?.offsetMs);
}

/** Offset that makes the clock read `hhmmss` ("HH:MM" or "HH:MM:SS", 24-hour) right now, nearest way round. */
export function offsetForSetTime(hhmmss: string, now = Date.now()): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(hhmmss.trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]), sec = Number(m[3] ?? 0);
  if (h > 23 || min > 59 || sec > 59) return null;
  const target = new Date(now);
  target.setHours(h, min, sec, 0);
  let offset = target.getTime() - now;
  if (offset > DAY_MS / 2) offset -= DAY_MS;
  if (offset < -DAY_MS / 2) offset += DAY_MS;
  // Whole seconds, so the shown seconds change together with the computer's.
  return Math.round(offset / 1000) * 1000;
}

export function getTimerElapsedSeconds(
  timer: DockTimerOverlayState,
  now = Date.now(),
): number {
  const base = Math.max(0, Math.floor(timer.elapsedSeconds || 0));
  if (!timer.running || !timer.startedAt) return base;
  return base + Math.max(0, Math.floor((now - timer.startedAt) / 1000));
}

export function formatTimeDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
