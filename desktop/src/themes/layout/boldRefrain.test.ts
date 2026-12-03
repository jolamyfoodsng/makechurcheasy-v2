import { describe, expect, it } from "vitest";
import { headingLayers } from "./heading";
import { isVerseTextPattern } from "./content";
import { BOLD_REFRAIN } from "./presets";
import { LAYOUT_PRESET_THEMES } from "./presetThemes";

describe("Bold Refrain theme", () => {
  it("has a white section tab, heavy centred lyrics and a logo layer to upload to", () => {
    expect([...headingLayers(BOLD_REFRAIN).text]).toEqual(["label"]);
    const verse = BOLD_REFRAIN.layers.filter((l) => l.type === "text" && isVerseTextPattern(l.content));
    expect(verse).toHaveLength(1);
    expect(verse[0].style).toMatchObject({ fontWeight: 900, align: "center", textTransform: "uppercase" });
    const logo = BOLD_REFRAIN.layers.find((l) => l.id === "logo")!;
    expect(logo.type).toBe("image");
    expect(logo.style.src).toBeUndefined();
  });

  it("is a built-in theme for Bible, Worship and Notes with a lower third too", () => {
    const theme = LAYOUT_PRESET_THEMES.find((t) => t.id === "preset-bold-refrain");
    expect(theme).toBeTruthy();
    expect(theme!.categories).toEqual(expect.arrayContaining(["bible", "worship", "general"]));
    const fullscreen = theme!.variants?.fullscreen?.settings.layout;
    expect(fullscreen?.format).toBe("fullscreen");
    expect(fullscreen?.layers.some((l) => l.id === "logo")).toBe(true);
    expect(theme!.variants?.lowerThird?.settings.layout?.format).toBe("lower-third");
  });
});
