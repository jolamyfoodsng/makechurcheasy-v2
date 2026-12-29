import { describe, expect, it } from "vitest";
import { ALL_DESIGN_COUNTDOWNS, HARDCODED_COUNTDOWNS } from "../dock/tabs/DockCountdownsTab";
import { getFeatureLimit } from "../services/entitlementClient";
import { COUNTDOWN_PRESETS } from "./layouts/presets";
import { CLOCK_DESIGN_ORDER, COUNTDOWN_PRESET_ORDER, isClockDesignLocked, isCountdownLocked, isCountdownPresetLocked, openFirst } from "./timeLocks";

const open = (plan: string) => getFeatureLimit("countdownTemplates", plan);

describe("countdown and clock designs per plan", () => {
  it("counts designs in the order the Dock lists them, each once", () => {
    expect(ALL_DESIGN_COUNTDOWNS.map((c) => c.presetId)).toEqual(COUNTDOWN_PRESET_ORDER);
    expect(COUNTDOWN_PRESET_ORDER).toHaveLength(COUNTDOWN_PRESETS.length);
    expect(new Set(CLOCK_DESIGN_ORDER).size).toBe(12);
  });

  it("opens the first 8 of each on Basic, including a digital clock and every service countdown", () => {
    const limit = open("basic");
    expect(ALL_DESIGN_COUNTDOWNS.filter((c) => !isCountdownLocked(c, limit))).toHaveLength(8);
    expect(CLOCK_DESIGN_ORDER.filter((id) => !isClockDesignLocked(id, limit))).toHaveLength(8);
    expect(isClockDesignLocked("digital-modern", limit)).toBe(false);
    expect(HARDCODED_COUNTDOWNS.some((c) => isCountdownLocked(c, limit))).toBe(false);
  });

  it("opens everything on Growth and nothing on Free", () => {
    expect(COUNTDOWN_PRESET_ORDER.some((id) => isCountdownPresetLocked(id, open("growth")))).toBe(false);
    expect(COUNTDOWN_PRESET_ORDER.every((id) => isCountdownPresetLocked(id, open("free")))).toBe(true);
  });

  it("locks countdowns saved from a locked design, never the classic ones", () => {
    expect(isCountdownLocked({ presetId: "lcd-cyan" }, 8)).toBe(true);
    expect(isCountdownLocked({ presetId: undefined }, 8)).toBe(false);
  });

  it("lists open designs first without reordering either group", () => {
    expect(openFirst([1, 2, 3, 4], (n) => n % 2 === 1)).toEqual([2, 4, 1, 3]);
  });
});
