import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { headingLayers } from "./heading";
import { ROYAL_PURPLE_BAND_TEXTURE, ROYAL_PURPLE_FULLSCREEN_TEXTURE, ROYAL_PURPLE_LOGO, ROYAL_PURPLE_LT } from "./presetsSet7";
import { LAYOUT_PRESET_THEMES } from "./presetThemes";

describe("seventh reference set (Royal Purple Word)", () => {
  it("is a built-in Bible theme with both looks and the reference as heading", () => {
    const theme = LAYOUT_PRESET_THEMES.find((t) => t.id === "preset-royal-purple-word")!;
    expect(theme.categories).toContain("bible");
    expect(theme.variants?.lowerThird?.settings.layout).toBe(ROYAL_PURPLE_LT);
    for (const layout of [theme.variants!.fullscreen!.settings.layout!, ROYAL_PURPLE_LT]) {
      expect([...headingLayers(layout).text]).toEqual(["label"]);
    }
  });

  it("ships every picture it uses", () => {
    for (const url of [ROYAL_PURPLE_FULLSCREEN_TEXTURE, ROYAL_PURPLE_BAND_TEXTURE, ROYAL_PURPLE_LOGO]) {
      expect(existsSync(resolve(__dirname, "../../../public", url.slice(1))), url).toBe(true);
    }
  });

  it("keeps real church details out of every built-in theme", () => {
    expect(JSON.stringify(LAYOUT_PRESET_THEMES)).not.toMatch(/odewale|saviours|revayah|rivers-camp/i);
  });
});
