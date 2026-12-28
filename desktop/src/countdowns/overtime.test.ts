import { describe, expect, it } from "vitest";
import { COUNTDOWN_PRESETS, RETIRED_PRESET_IDS } from "./layouts/presets";
import { createLayoutCountdown } from "./countdownDefaults";
import { buildCountdownContent } from "./countdownTime";
import { attachLayoutMode } from "./layoutMode";
import { overtimeLayout, timeUpLayout } from "./overtime";
import { COUNTDOWN_TEXT_SIZES, boxOf, isTime, layoutAtTextSize } from "./textSize";

const presets = COUNTDOWN_PRESETS.filter((p) => !RETIRED_PRESET_IDS.has(p.id));

describe("overtime look", () => {
  it.each(presets.map((p) => [p.id, p.layout] as const))("%s: red digits and a label that stays on screen, at every text size", (_id, layout) => {
    const before = JSON.stringify(layout);
    for (const size of COUNTDOWN_TEXT_SIZES) {
      const over = overtimeLayout(layoutAtTextSize(layout, size), "OVERTIME");
      const times = over.layers.filter((l) => isTime(l) && !l.hidden);
      expect(new Set(times.map((l) => l.style.color)).size).toBe(1);
      expect(times[0].style.color).toMatch(/^#(ff4d4d|c81e1e|7f1212)$/);
      const label = boxOf(over.layers.find((l) => l.id === "mce-overtime-label")!);
      expect(label.top).toBeGreaterThanOrEqual(0);
      expect(label.left).toBeGreaterThanOrEqual(0);
      expect(label.right).toBeLessThanOrEqual(1920);
      const sign = over.layers.find((l) => l.id === "mce-overtime-sign");
      if (times.length > 1) {
        expect(boxOf(sign!).left).toBeGreaterThanOrEqual(0);
        expect(boxOf(sign!).right).toBeLessThanOrEqual(Math.min(...times.map((l) => boxOf(l).left)));
      } else expect(times[0].content).toContain("{sign}");
    }
    expect(JSON.stringify(layout)).toBe(before);
  });

  it.each(presets.map((p) => [p.id, p.layout] as const))("%s: time up blinks over the overtime, both on screen and apart", (_id, layout) => {
    const before = JSON.stringify(layout);
    for (const size of COUNTDOWN_TEXT_SIZES) for (const words of ["TIME'S UP", "Please finish your message now"]) {
      const up = timeUpLayout(layoutAtTextSize(layout, size), words);
      const label = up.layers.find((l) => l.id === "mce-time-up")!;
      const count = up.layers.find((l) => l.id === "mce-time-up-count")!;
      expect(label).toMatchObject({ content: words, style: { blink: true } });
      expect(up.layers.filter((l) => l.type === "text")).toHaveLength(2);
      for (const b of [boxOf(label), boxOf(count)]) {
        expect(Math.min(b.left, b.top)).toBeGreaterThanOrEqual(0);
        expect(b.right).toBeLessThanOrEqual(1920);
        expect(b.bottom).toBeLessThanOrEqual(1080);
      }
      expect(boxOf(count).top).toBeGreaterThanOrEqual(boxOf(label).bottom);
      expect(up.layers[0]).toBe(layoutAtTextSize(layout, size).layers[0]);
    }
    expect(JSON.stringify(layout)).toBe(before);
  });

  it("sends the time up words only when chosen", () => {
    const config = createLayoutCountdown("stage-timer", "x");
    const mode = (patch: object) => attachLayoutMode({ config: { ...config, ...patch }, baseUrl: "", timestamp: 1 }).layoutMode!;
    expect(mode({ overtime: true }).timeUpLabel).toBeUndefined();
    expect(mode({ overtime: false, timeUp: true }).timeUpLabel).toBeUndefined();
    expect(mode({ overtime: true, timeUp: true }).timeUpLabel).toBe("TIME'S UP");
    expect(mode({ overtime: true, timeUp: true, timeUpLabel: "Wrap up" }).timeUpLabel).toBe("Wrap up");
  });

  it("is only sent for countdowns that count overtime", () => {
    const config = createLayoutCountdown("stage-timer", "x");
    const mode = (overtime: boolean) => attachLayoutMode({ config: { ...config, overtime }, baseUrl: "", timestamp: 1 }).layoutMode!;
    expect(mode(false)).toMatchObject({ overtime: false });
    expect(mode(false).overtimeLabel).toBeUndefined();
    expect(mode(true)).toMatchObject({ overtime: true, overtimeLabel: "OVERTIME" });
  });

  it("reads -00:32 with a full bar", () => {
    const content = buildCountdownContent({ kind: "countdown", value: -32, durationSeconds: 300 });
    expect(`${content.extra!.sign}${content.extra!.tm}`).toBe("-00:32");
    expect(content.live).toMatchObject({ fraction: 1, countsUp: true });
  });
});
