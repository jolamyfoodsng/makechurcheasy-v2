/**
 * timeLocks.ts — which ready-made countdown and clock designs a plan may use.
 *
 * The plan's `countdownTemplates` limit (Free 0, Basic 8, Growth all) opens the FIRST N of each
 * list, in the order the Dock shows them. The rest show a lock. Classic countdowns are the
 * church's own look and are never locked. A countdown saved from a locked design locks too, so
 * designs picked during a trial close when the church moves to Basic. Callers keep the one that
 * is on the screen usable.
 *
 * Pure functions only: the Dock, the Studio and the Countdowns page share this.
 */
import { CLOCK_TEMPLATE_IDS } from "../dock/clockFaces";
import { COUNTDOWN_PRESETS } from "./layouts/presets";
import type { CountdownConfig } from "./types";

/** The designs the Dock lists first: the speaker's timer, then the three service countdowns. */
const FIRST_COUNTDOWN_PRESETS = ["stage-timer", "minimal-black", "brush-circle", "segment-coral"];

export const COUNTDOWN_PRESET_ORDER: readonly string[] = [
  ...FIRST_COUNTDOWN_PRESETS,
  ...COUNTDOWN_PRESETS.map((p) => p.id).filter((id) => !FIRST_COUNTDOWN_PRESETS.includes(id)),
];

/** The drawn clocks, then the five simple styles. Same order as the Dock's clock cards. */
export const CLOCK_DESIGN_ORDER: readonly string[] = [
  ...CLOCK_TEMPLATE_IDS,
  "digital-modern", "analog-wall", "broadcast-pill", "neon", "elegant",
];

function isLocked(order: readonly string[], id: string, limit: number): boolean {
  return limit >= 0 && order.indexOf(id) >= limit;
}

export function isCountdownPresetLocked(presetId: string | null | undefined, limit: number): boolean {
  return !!presetId && isLocked(COUNTDOWN_PRESET_ORDER, presetId, limit);
}

export function isCountdownLocked(cd: Pick<CountdownConfig, "presetId" | "design">, limit: number): boolean {
  // Uploaded designs come after all the ready-made ones.
  if (cd.design) return limit >= 0;
  return isCountdownPresetLocked(cd.presetId, limit);
}

export function isClockDesignLocked(theme: string | null | undefined, limit: number): boolean {
  return !!theme && isLocked(CLOCK_DESIGN_ORDER, theme, limit);
}

/** Open ones first, each group in its own order. */
export function openFirst<T>(items: readonly T[], locked: (item: T) => boolean): T[] {
  return [...items.filter((item) => !locked(item)), ...items.filter(locked)];
}

export function lockedTimeDesignMessage(kind: "countdown" | "clock", limit: number): string {
  if (limit === 0) return `Your plan does not include ready-made ${kind} designs. Upgrade to Growth to unlock all of them.`;
  return `Your plan includes the first ${limit} ${kind} designs. Upgrade to Growth to unlock this one and the rest.`;
}
