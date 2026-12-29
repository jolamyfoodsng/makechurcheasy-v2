import { describe, expect, it } from "vitest";
import { modeSwitchFrames } from "./modeSwitch";
import rendererSource from "./renderer.ts?raw";
import builtRenderer from "../../../public/theme-renderer.js?raw";

/** Where a design point lands on screen, for a transform list with a top-left origin. */
function project(transform: string, x: number, y: number): [number, number] {
  const parts = [...transform.matchAll(/(translateY|translate|scaleY|scale)\(([^)]*)\)/g)].reverse();
  for (const [, name, args] of parts) {
    const [a, b = 0] = args.split(",").map((n) => Number.parseFloat(n));
    if (name === "translate") { x += a; y += b; }
    else if (name === "translateY") y += a;
    else if (name === "scale") { x *= a; y *= a; }
    else y *= a;
  }
  return [x, y];
}

const SIZES = [[1366, 768], [1360, 768], [1280, 720], [1600, 900], [1920, 1080], [2560, 1440]];

describe("Full <-> Lower third motion on every canvas size", () => {
  it.each(SIZES)("keeps the layout on a %ix%i screen", (w, h) => {
    const scale = Math.min(w / 1920, h / 1080);
    const base = `translate(${(w - 1920 * scale) / 2}px, ${h - 1080 * scale}px) scale(${scale})`;
    for (const dir of ["in", "out"] as const) {
      const frames = modeSwitchFrames(base, dir).map((f) => String(f.transform));
      // The full-size frame is exactly the resting position.
      const full = frames[dir === "in" ? 1 : 0];
      for (const [x, y] of [[0, 0], [1920, 1080]]) {
        const [ax, ay] = project(full, x, y);
        const [bx, by] = project(base, x, y);
        expect(ax).toBeCloseTo(bx);
        expect(ay).toBeCloseTo(by);
      }
      // The bottom edge never moves, so nothing slides off the screen.
      for (const frame of frames) expect(project(frame, 0, 1080)[1]).toBeCloseTo(h);
    }
  });

  it("never changes the stage's transform origin, in the source or the bundle OBS loads", () => {
    expect(rendererSource).not.toMatch(/stage\.style\.transformOrigin/);
    expect(builtRenderer).not.toMatch(/stage\.style\.transformOrigin/);
  });
});
