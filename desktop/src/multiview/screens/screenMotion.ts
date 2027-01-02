/**
 * screenMotion.ts — gentle movement that never stops, and countdowns. Shared by the app's preview and the
 * page OBS shows. Keep it free of React and app imports.
 */

import type { CountdownLook, IdleMotion } from "./screenModel";

export const DEFAULT_IDLE: IdleMotion = { kind: "float", seconds: 7, amount: 20 };
/** Pictures a second. Slow movement looks smooth at this rate, and OBS redraws the page half as often or less. */
const RATE = 12;

/** One round of the movement, ready for `element.animate`. */
export function idleFrames({ kind, seconds, amount }: IdleMotion): { frames: Keyframe[]; options: KeyframeAnimationOptions } {
  const length = Math.min(120, Math.max(1, seconds));
  const steps = Math.min(900, Math.round(length * RATE));
  const at = (part: number) => {
    const wave = Math.sin(part * Math.PI * 2);
    switch (kind) {
      case "float": return `translateY(${(wave * amount * 0.6).toFixed(2)}px)`;
      case "drift": return `translateX(${(wave * amount * 0.6).toFixed(2)}px)`;
      case "pulse": return `scale(${(1 + wave * amount * 0.002).toFixed(4)})`;
      case "sway": return `rotate(${(wave * amount * 0.15).toFixed(3)}deg)`;
      default: return `rotate(${(part * 360).toFixed(2)}deg)`;
    }
  };
  return {
    frames: Array.from({ length: steps + 1 }, (_, index) => ({ transform: at(index / steps), easing: "step-end" })),
    options: { duration: length * 1000, iterations: Infinity },
  };
}

// ── Countdowns ─────────────────────────────────────────────────────────────

const HOUR = 3_600_000;
/** When a countdown to a time of day ends. A time that has just passed stays at zero for a while. */
export function clockEnd(at: string, now: number): number {
  const [hours, minutes] = at.split(":").map(Number);
  const end = new Date(now);
  end.setHours(hours || 0, minutes || 0, 0, 0);
  if (end.getTime() < now - 3 * HOUR) end.setDate(end.getDate() + 1);
  return end.getTime();
}

export function countdownText(left: number): string {
  const seconds = Math.max(0, Math.ceil(left / 1000));
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}:` : ""}${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
}

/** What a countdown says now. `end` is when it was started to end, if it was started. */
export function countdownWords(countdown: CountdownLook, end: number | undefined, now: number): string {
  const until = countdown.mode === "clock" ? clockEnd(countdown.at, now) : end;
  const left = until === undefined ? countdown.minutes * 60_000 : until - now;
  return left <= 0 && countdown.done ? countdown.done : countdownText(left);
}
