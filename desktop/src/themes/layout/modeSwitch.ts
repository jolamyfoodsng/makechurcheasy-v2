import { DESIGN_HEIGHT } from "./types";

/** How flat the layout gets at the start (in) or end (out) of a mode switch. */
const FLAT = 0.04;

/**
 * Full <-> Lower third: the layout shrinks down to, or grows up from, its bottom edge.
 *
 * `base` is the stage's own transform, which fits the 1920×1080 design to the screen. The motion is
 * added on top of it and the stage keeps its top-left transform origin. Changing the origin instead
 * moves the whole layout on every canvas that is not 1920 wide (a lower third left the screen at 1366×768).
 */
export function modeSwitchFrames(base: string, dir: "in" | "out"): Keyframe[] {
  const at = (k: number, opacity: number): Keyframe => ({
    transform: `${base} translateY(${DESIGN_HEIGHT * (1 - k)}px) scaleY(${k})`.trim(),
    opacity,
  });
  const flat = at(FLAT, 0);
  const full = at(1, 1);
  return dir === "in" ? [flat, full] : [full, flat];
}
