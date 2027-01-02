/**
 * stageTimer.ts — the Stage Timer panel's rules, without React: reading a typed time, what state the
 * timer is in, and what the Dock remembers about each timer between reloads.
 */
import type { CountdownConfig, OBSSettings } from "../../countdowns/types";
import { isLayoutDesign } from "../../countdowns/layoutMode";
import type { ThemeLayout } from "../../themes/layout/types";

/** The big black-and-white design made for a speaker. It opens first and counts overtime by default. */
export const STAGE_TIMER_ID = "hardcoded-preset-stage-timer";
export const MAX_DURATION_SECONDS = 24 * 3600;

const pad = (n: number) => String(n).padStart(2, "0");

/** 300 -> "05:00", 3725 -> "01:02:05", -32 -> "-00:32". */
export function formatTimer(seconds: number): string {
  const whole = Math.trunc(seconds);
  const abs = Math.abs(whole);
  const hours = Math.floor(abs / 3600);
  const rest = `${pad(Math.floor((abs % 3600) / 60))}:${pad(abs % 60)}`;
  return `${whole < 0 ? "-" : ""}${hours > 0 ? `${pad(hours)}:` : ""}${rest}`;
}

/** Seconds for "5:30", "1:00:00" or a plain number of minutes ("5"). Null when it is not a usable time. */
export function parseTimer(value: string): number | null {
  const parts = value.trim().split(":").map((p) => p.trim());
  if (parts.length > 3 || parts.some((p) => !/^\d{1,4}$/.test(p))) return null;
  const n = parts.map(Number);
  const seconds = n.length === 3 ? n[0] * 3600 + n[1] * 60 + n[2] : n.length === 2 ? n[0] * 60 + n[1] : n[0] * 60;
  return seconds >= 1 && seconds <= MAX_DURATION_SECONDS ? seconds : null;
}

// ── Bottom text ────────────────────────────────────────────────────────────

const draws = (layout: ThemeLayout, token: string) => layout.layers.some((l) => l.type === "text" && !l.hidden && !!l.content?.includes(token));

/** The line this timer draws under the time ("" when it is empty), or null when its design has none. */
export function bottomTextOf(cd: CountdownConfig): string | null {
  if (cd.design) return null;
  if (!isLayoutDesign(cd)) return cd.message?.position === "above" ? null : cd.message?.text ?? "";
  if (draws(cd.layout, "{subtitle}")) return cd.text.subtitle ?? "";
  // Made for a rundown's speaker name: outside a rundown it is empty until someone types here.
  return draws(cd.layout, "{speaker}") ? "" : null;
}

/** Classic countdowns always show the message line; a layer design only when it has a place for it (the ready-made ones do not). */
export const showsMessage = (cd: CountdownConfig): boolean => !cd.design && (!isLayoutDesign(cd) || draws(cd.layout, "{message}"));

const typedSpeaker = new WeakMap<ThemeLayout, ThemeLayout>();
/** The same design with the typed text in its speaker line. Cached: the preview redraws when the design object changes. */
function withTypedSpeaker(layout: ThemeLayout): ThemeLayout {
  if (draws(layout, "{subtitle}") || !draws(layout, "{speaker}")) return layout;
  let next = typedSpeaker.get(layout);
  if (!next) {
    next = { ...layout, layers: layout.layers.map((l) => (l.content?.includes("{speaker}") ? { ...l, content: l.content.replace("{speaker}", "{subtitle}") } : l)) };
    typedSpeaker.set(layout, next);
  }
  return next;
}

function withBottomText(cd: CountdownConfig, text: string): CountdownConfig {
  if (isLayoutDesign(cd)) return { ...cd, layout: withTypedSpeaker(cd.layout), text: { ...cd.text, subtitle: text } };
  return { ...cd, message: text ? { color: "#ffffff", position: "below", ...cd.message, text } : undefined };
}

export type StageTimerPhase = "idle" | "ready" | "running" | "overtime" | "paused" | "finished";

/** idle = not on screen; ready = on screen, held at its full time. */
export function timerPhase(s: { live: boolean; running: boolean; remaining: number; durationSeconds: number; overtime: boolean }): StageTimerPhase {
  if (!s.live) return "idle";
  if (s.running) return s.remaining < 0 ? "overtime" : "running";
  if (s.remaining <= 0 && !s.overtime) return "finished";
  return s.remaining === s.durationSeconds ? "ready" : "paused";
}

// ── What the Dock remembers about each timer ───────────────────────────────

/**
 * Choices made in the Dock, by timer id. The ready-made timers are rebuilt on every open and the
 * saved ones are re-read from the app's file, so neither could hold them.
 */
export interface TimerChoices {
  overtime?: boolean;
  timeUp?: boolean;
  timeUpLabel?: string;
  durationSeconds?: number;
  title?: string;
  bottomText?: string;
  /** Words typed for an uploaded design, by field. */
  words?: Record<string, string>;
  autoSwitch?: Pick<OBSSettings, "autoSwitchEnabled" | "autoSwitchScene" | "autoSwitchAtSeconds">;
  /** The app's version of the timer these were made on: when it is saved again there, its time, texts and scene win. */
  basis?: string;
}
export type AllTimerChoices = Record<string, TimerChoices>;

const CHOICES_KEY = "mce-dock-stage-timer-choices";

function readJson<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) || "null") as T | null; } catch { return null; }
}
function writeJson(key: string, value: unknown): void {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage can be blocked inside OBS */ }
}

export function readTimerChoices(): AllTimerChoices {
  const raw = readJson<AllTimerChoices>(CHOICES_KEY);
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}
export const writeTimerChoices = (choices: AllTimerChoices) => writeJson(CHOICES_KEY, choices);

const isBuiltIn = (id: string) => id.startsWith("hardcoded-");
/** Ready-made timers get a new "updated" time on every open, so they have no version. */
const basisOf = (cd: CountdownConfig) => (isBuiltIn(cd.id) ? "" : String(cd.updatedAt ?? ""));

export function changeTimerChoices(all: AllTimerChoices, cd: CountdownConfig, patch: TimerChoices): AllTimerChoices {
  const basis = basisOf(cd);
  const old = all[cd.id];
  const kept: TimerChoices = !old ? {} : (old.basis ?? "") === basis ? old : { overtime: old.overtime, timeUp: old.timeUp, timeUpLabel: old.timeUpLabel };
  return { ...all, [cd.id]: { ...kept, ...patch, basis } };
}

export function applyTimerChoices(cd: CountdownConfig, choices: TimerChoices | undefined): CountdownConfig {
  const overtime = choices?.overtime ?? cd.overtime ?? cd.id === STAGE_TIMER_ID;
  const next = { ...cd, overtime, timeUp: overtime && !!(choices?.timeUp ?? cd.timeUp), timeUpLabel: choices?.timeUpLabel || cd.timeUpLabel };
  if (!choices || (choices.basis ?? "") !== basisOf(cd)) return next;
  const { durationSeconds, title, bottomText, autoSwitch, words } = choices;
  const worded = bottomText === undefined ? next : withBottomText(next, bottomText);
  return {
    ...worded,
    ...(title ? { title, text: { ...worded.text, title } } : {}),
    ...(durationSeconds ? { timer: { ...cd.timer, durationSeconds, showHours: durationSeconds >= 3600 } } : {}),
    ...(cd.design && words ? { design: { ...cd.design, words: { ...cd.design.words, ...words } } } : {}),
    ...(autoSwitch ? { obs: { ...cd.obs, ...autoSwitch } } : {}),
  };
}

// ── The timer that is on screen ────────────────────────────────────────────

export interface LiveTimerState {
  id: string;
  /** Seconds left at `savedAt`; below zero in overtime. */
  remaining: number;
  running: boolean;
  savedAt: number;
  /** Auto Scene Switch has already happened in this run. */
  switched?: boolean;
}

const LIVE_KEY = "mce-dock-countdown-live";
/** Left behind by an earlier service: nobody runs this far over, or holds a timer this long. */
const STALE_OVERTIME_MS = 12 * 3600_000;
const STALE_HELD_MS = 24 * 3600_000;

/** Null when nothing is on screen, or what is saved is from an earlier service. */
export const readLiveTimer = (now = Date.now()): LiveTimerState | null => liveTimerOrNull(readJson<LiveTimerState>(LIVE_KEY), now);

/** The same check for a copy kept somewhere else. */
export function liveTimerOrNull(s: LiveTimerState | null | undefined, now = Date.now()): LiveTimerState | null {
  if (!s || typeof s.id !== "string" || !Number.isFinite(s.remaining) || !Number.isFinite(s.savedAt)) return null;
  const stale = s.running ? now - (s.savedAt + s.remaining * 1000) > STALE_OVERTIME_MS : now - s.savedAt > STALE_HELD_MS;
  return stale ? null : s;
}
export const writeLiveTimer = (state: LiveTimerState | null) => writeJson(LIVE_KEY, state);
