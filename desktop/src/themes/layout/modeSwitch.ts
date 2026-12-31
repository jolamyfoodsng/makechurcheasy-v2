import { DESIGN_HEIGHT, DESIGN_WIDTH } from "./types";

/** How long the full screen takes to collapse into the lower third (or grow back out of it). */
export const MODE_SWITCH_MS = 460;
/** The words of the look that is leaving are gone before the panel gets small. */
export const MODE_SWITCH_TEXT_OUT_MS = 140;
/** When the words of the new look start to come in, ms after the start. */
export const MODE_SWITCH_TEXT_IN_AT_MS = 300;
export const MODE_SWITCH_EASING = "cubic-bezier(.65,0,.25,1)";

/** A box on the screen, in px. */
export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The smallest box around all of them; null when there is nothing with a size. */
export function unionRect(rects: ScreenRect[]): ScreenRect | null {
  const real = rects.filter((r) => r.right - r.left > 1 && r.bottom - r.top > 1);
  if (!real.length) return null;
  return {
    left: Math.min(...real.map((r) => r.left)),
    top: Math.min(...real.map((r) => r.top)),
    right: Math.max(...real.map((r) => r.right)),
    bottom: Math.max(...real.map((r) => r.bottom)),
  };
}

/** The part of `rect` that is on the screen. */
export function clampRect(rect: ScreenRect, screen: ScreenRect): ScreenRect {
  return {
    left: Math.max(rect.left, screen.left),
    top: Math.max(rect.top, screen.top),
    right: Math.min(rect.right, screen.right),
    bottom: Math.min(rect.bottom, screen.bottom),
  };
}

/**
 * clip-path that shows only `rect` (screen px) of a stage. The stage is the 1920×1080 design, scaled by
 * `scale` with its top-left corner at `origin`. Only the clip moves: the picture and the words are never
 * squashed, and the stage's own transform (which fits it to the screen) is left alone, so this holds on
 * every canvas size. Insets can be negative when the screen is a different shape from the design.
 */
export function clipToRect(rect: ScreenRect, origin: { left: number; top: number }, scale: number): string {
  const x = (v: number) => (v - origin.left) / scale;
  const y = (v: number) => (v - origin.top) / scale;
  const inset = [y(rect.top), DESIGN_WIDTH - x(rect.right), DESIGN_HEIGHT - y(rect.bottom), x(rect.left)];
  return `inset(${inset.map((v) => `${Math.round(v * 100) / 100}px`).join(" ")})`;
}
