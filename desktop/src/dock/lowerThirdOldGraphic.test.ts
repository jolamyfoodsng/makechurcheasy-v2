import { describe, expect, it } from "vitest";
import overlaySource from "../../public/lower-third-overlay.html?raw";

const start = overlaySource.indexOf("const STARTUP_GRAPHIC_GRACE_MS");
const end = overlaySource.indexOf("// Initial load", start);
const isFinished = new Function(
  `${overlaySource.slice(start, end)}; return isFinishedStartupGraphic;`,
)() as (data: unknown, now: number) => boolean;

const NOW = 1_800_000_000_000;
const sent = (minutesAgo: number, values: Record<string, string> = {}, html = '<div class="kx-root"></div>') =>
  ({ html, values: { kxAutoOut: "8", ...values }, timestamp: NOW - minutesAgo * 60_000 });

describe("lower third page opened by OBS with saved content", () => {
  it("does not bring back a finished graphic from earlier in the service", () => {
    expect(isFinished(sent(3), NOW)).toBe(true);
  });

  it("gives a graphic that cycles through a set time to finish", () => {
    expect(isFinished(sent(4, { kxCycles: "3" }), NOW)).toBe(false);
    expect(isFinished(sent(6, { kxCycles: "3" }), NOW)).toBe(true);
  });

  it("draws the graphic the page was just opened with", () => {
    expect(isFinished(sent(0.05), NOW)).toBe(false);
  });

  it("still brings back graphics that are meant to stay on", () => {
    expect(isFinished(sent(60, { kxAutoOut: "0" }), NOW)).toBe(false);
    expect(isFinished(sent(60, { kxLoop: "1" }), NOW)).toBe(false);
    expect(isFinished(sent(60, {}, '<div class="lt"></div>'), NOW)).toBe(false);
    expect(isFinished(sent(60, { kxCycles: "0" }), NOW)).toBe(false);
  });
});
