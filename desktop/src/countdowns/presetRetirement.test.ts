import { describe, it, expect } from "vitest";
import { COUNTDOWN_PRESETS, RETIRED_PRESET_IDS, countdownPresetById } from "./layouts/presets";

describe("designs that were taken out of the app", () => {
  it("are not in the picker any more", () => {
    const ids = COUNTDOWN_PRESETS.map((p) => p.id);
    expect(ids).not.toContain("red-blocks");
    expect(ids).not.toContain("split-panel");
    expect(ids).not.toContain("welcome-crimson");
  });

  it("cannot be looked up by id", () => {
    expect(countdownPresetById("red-blocks")).toBeUndefined();
    expect(countdownPresetById("split-panel")).toBeUndefined();
  });

  it("are listed as retired, so saved countdowns using them get cleaned up", () => {
    expect(RETIRED_PRESET_IDS.has("red-blocks")).toBe(true);
    expect(RETIRED_PRESET_IDS.has("split-panel")).toBe(true);
    expect(RETIRED_PRESET_IDS.has("welcome-crimson")).toBe(true);
  });

  it("never names a retired id that is still shipping", () => {
    for (const id of RETIRED_PRESET_IDS) {
      expect(COUNTDOWN_PRESETS.some((p) => p.id === id)).toBe(false);
    }
  });
});

describe("the designs added for flip-clock and circle looks", () => {
  it.each(["flip-clock-light", "circle-teal"])("%s is in the picker and renders layers", (id) => {
    const preset = countdownPresetById(id);
    expect(preset).toBeDefined();
    expect(preset!.name.trim()).not.toBe("");
    expect(preset!.layout.layers.length).toBeGreaterThan(3);
  });

  it("the light flip clock actually flips its digits", () => {
    const preset = countdownPresetById("flip-clock-light")!;
    const flipping = preset.layout.layers.filter((l) => "flip" in (l.style ?? {}) && (l.style as { flip?: boolean }).flip);
    expect(flipping.length).toBe(3);
  });
});

describe("the teal circle's ring empties as the clock runs", () => {
  it("is bound to the timer as an arc, not drawn as a plain border", () => {
    const preset = countdownPresetById("circle-teal")!;
    const ring = preset.layout.layers.find((l) => l.id === "ring")!;
    const style = ring.style as { dial?: { kind?: string; thickness?: number; color?: string; trackColor?: string } };
    expect(style.dial?.kind).toBe("ring");
    // The dial builds the ring from these, so losing one would leave a sweep
    // with no thickness, no colour, or nothing behind it.
    expect(style.dial?.thickness).toBeGreaterThan(0);
    expect(style.dial?.color).toBeTruthy();
    expect(style.dial?.trackColor).toBeTruthy();
  });
});
