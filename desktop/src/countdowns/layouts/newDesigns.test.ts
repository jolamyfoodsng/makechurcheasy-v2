import { describe, expect, it } from "vitest";
import { COUNTDOWN_PRESETS, RETIRED_PRESET_IDS } from "./presets";

const NEW = ["ring-blue", "dial-white", "dial-green", "lcd-bar", "timecode-bold", "tech-pulse", "lcd-cyan"];

describe("video-based countdown designs", () => {
  it("are registered once, not retired, and have top and bottom text", () => {
    const ids = COUNTDOWN_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of NEW) {
      const p = COUNTDOWN_PRESETS.find((x) => x.id === id)!;
      expect(p, id).toBeTruthy();
      expect(RETIRED_PRESET_IDS.has(id)).toBe(false);
      const json = JSON.stringify(p.layout);
      expect(json).toContain("{title}");
      expect(json).toContain("{subtitle}");
    }
  });
});
