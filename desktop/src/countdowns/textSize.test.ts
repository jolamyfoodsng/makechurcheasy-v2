import { describe, expect, it } from "vitest";
import { COUNTDOWN_PRESETS, RETIRED_PRESET_IDS } from "./layouts/presets";
import { createLayoutCountdown } from "./countdownDefaults";
import { attachLayoutMode } from "./layoutMode";
import { layoutAtTextSize } from "./textSize";

const presets = COUNTDOWN_PRESETS.filter((p) => !RETIRED_PRESET_IDS.has(p.id));
const TIME = /\{(time|tm|tmm|ts|mt|mm|ss|hh|dd|fmt|fss|ff)\}/;

describe("countdown text size", () => {
  it("leaves the design alone at Normal", () => {
    const layout = presets[0].layout;
    expect(layoutAtTextSize(layout, undefined)).toBe(layout);
    expect(layoutAtTextSize(layout, "normal")).toBe(layout);
  });

  it.each(presets.map((p) => [p.id, p.layout] as const))("%s: Large and Extra large grow the time and stay on screen", (_id, layout) => {
    const before = JSON.stringify(layout);
    const area = (size: "normal" | "large" | "xlarge") =>
      Math.max(...layoutAtTextSize(layout, size).layers.filter((l) => TIME.test(l.content ?? "")).map((l) => l.w * (l.h as number)));
    expect(area("large")).toBeGreaterThan(area("normal"));
    expect(area("xlarge")).toBeGreaterThan(area("large") * 1.02);
    for (const size of ["large", "xlarge"] as const) {
      for (const l of layoutAtTextSize(layout, size).layers) {
        if (l.anchor !== "center" || l.parentId) continue;
        expect(l.x - l.w / 2).toBeGreaterThanOrEqual(-0.5);
        expect(l.x + l.w / 2).toBeLessThanOrEqual(1920.5);
      }
    }
    expect(JSON.stringify(layout)).toBe(before);
  });

  it("reaches the output payload", () => {
    const config = { ...createLayoutCountdown("minimal-black", "x"), textSize: "xlarge" as const };
    const payload = attachLayoutMode({ config, baseUrl: "", timestamp: 1 });
    expect(payload.layoutMode?.layout).not.toEqual(config.layout);
    expect(payload.layoutMode?.layout).toEqual(layoutAtTextSize(config.layout!, "xlarge"));
  });
});
