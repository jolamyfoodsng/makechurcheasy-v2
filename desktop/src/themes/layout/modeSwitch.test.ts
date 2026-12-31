import { describe, expect, it } from "vitest";
import { clampRect, clipToRect, unionRect, type ScreenRect } from "./modeSwitch";
import rendererSource from "./renderer.ts?raw";
import builtRenderer from "../../../public/theme-renderer.js?raw";

/** The screen box a clip leaves visible, worked back from the CSS. */
function visibleBox(clip: string, origin: { left: number; top: number }, scale: number): ScreenRect {
  const [t, r, b, l] = [...clip.matchAll(/(-?[\d.]+)px/g)].map((m) => Number(m[1]));
  return {
    left: origin.left + l * scale,
    top: origin.top + t * scale,
    right: origin.left + (1920 - r) * scale,
    bottom: origin.top + (1080 - b) * scale,
  };
}

const SIZES = [[1366, 768], [1360, 768], [1280, 720], [1600, 900], [1920, 1080], [2560, 1440], [1280, 800], [1024, 768], [2560, 1080]];

describe("Full <-> Lower third collapse on every canvas size", () => {
  it.each(SIZES)("starts at the whole %ix%i screen and ends on the bar", (w, h) => {
    const scale = Math.min(w / 1920, h / 1080);
    const origin = { left: 0, top: 0 };
    const screen = { left: 0, top: 0, right: w, bottom: h };
    const bar = { left: 40 * scale, top: h - 290 * scale, right: w - 40 * scale, bottom: h - 40 * scale };
    for (const rect of [screen, bar]) {
      const seen = visibleBox(clipToRect(rect, origin, scale), origin, scale);
      for (const side of ["left", "top", "right", "bottom"] as const) expect(seen[side]).toBeCloseTo(rect[side], 0);
    }
  });

  it("finds the bar from its panels and keeps it on the screen", () => {
    expect(unionRect([])).toBeNull();
    expect(unionRect([{ left: 5, top: 5, right: 5, bottom: 5 }])).toBeNull();
    const union = unionRect([{ left: 40, top: 800, right: 300, bottom: 1100 }, { left: 200, top: 760, right: 1900, bottom: 1000 }])!;
    expect(union).toEqual({ left: 40, top: 760, right: 1900, bottom: 1100 });
    expect(clampRect(union, { left: 0, top: 0, right: 1920, bottom: 1080 }).bottom).toBe(1080);
  });

  it("never changes the stage's transform origin, in the source or the bundle OBS loads", () => {
    expect(rendererSource).not.toMatch(/stage\.style\.transformOrigin/);
    expect(builtRenderer).not.toMatch(/stage\.style\.transformOrigin/);
  });

  it("ships the collapse in the bundle OBS loads", () => {
    expect(builtRenderer).toContain("inset(");
    expect(builtRenderer).toContain("cubic-bezier(.65,0,.25,1)");
  });
});
