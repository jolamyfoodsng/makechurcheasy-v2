import { describe, expect, it } from "vitest";
import { DEFAULT_THEME_SETTINGS, type BibleTheme } from "../../bible/types";
import { repairLegacyThemeLayouts, repairSplitChapterLowerThird } from "./legacyRepair";
import { SPLIT_CHAPTER_LOWER_THIRD } from "./presets";
import type { ThemeLayout } from "./types";

/** The early lower third: today's layout without the chapter:verse number, book sitting higher. */
const early: ThemeLayout = {
  ...SPLIT_CHAPTER_LOWER_THIRD,
  layers: SPLIT_CHAPTER_LOWER_THIRD.layers
    .filter((layer) => layer.id !== "chapter-verse")
    .map((layer) => (layer.id === "book" ? { ...layer, y: 124 } : layer)),
};

const themeWith = (layout: ThemeLayout): BibleTheme => ({
  id: "custom-copy-1",
  name: "DEC_2",
  source: "custom",
  templateType: "lower-third",
  settings: { ...DEFAULT_THEME_SETTINGS, layout },
  variants: { lowerThird: { settings: { ...DEFAULT_THEME_SETTINGS, layout } } },
  createdAt: "2026-12-02T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
});

describe("early Split Chapter lower third repair", () => {
  it("adds the chapter:verse number above the book and lowers the book", () => {
    const fixed = repairSplitChapterLowerThird(early);
    const ids = fixed.layers.map((layer) => layer.id);
    expect(ids.indexOf("chapter-verse")).toBe(ids.indexOf("book") - 1);
    expect(fixed.layers.find((layer) => layer.id === "chapter-verse")?.content).toBe("{chapterVerse}");
    expect(fixed.layers.find((layer) => layer.id === "book")?.y).toBe(156);
  });

  it("changes nothing the second time, or on today's layout", () => {
    const fixed = repairSplitChapterLowerThird(early);
    expect(repairSplitChapterLowerThird(fixed)).toBe(fixed);
    expect(repairSplitChapterLowerThird(SPLIT_CHAPTER_LOWER_THIRD)).toBe(SPLIT_CHAPTER_LOWER_THIRD);
  });

  it("leaves a layout the church changed alone", () => {
    const edited: ThemeLayout = { ...early, layers: [...early.layers, { ...early.layers[0], id: "extra" }] };
    expect(repairSplitChapterLowerThird(edited)).toBe(edited);
    const fullscreen: ThemeLayout = { ...early, format: "fullscreen" };
    expect(repairSplitChapterLowerThird(fullscreen)).toBe(fullscreen);
  });

  it("keeps a book position the church moved", () => {
    const moved: ThemeLayout = { ...early, layers: early.layers.map((layer) => (layer.id === "book" ? { ...layer, y: 140 } : layer)) };
    expect(repairSplitChapterLowerThird(moved).layers.find((layer) => layer.id === "book")?.y).toBe(140);
  });

  it("repairs both copies inside a theme and returns the same theme when nothing is wrong", () => {
    const fixed = repairLegacyThemeLayouts(themeWith(early));
    expect(fixed.settings.layout?.layers.some((layer) => layer.id === "chapter-verse")).toBe(true);
    expect(fixed.variants?.lowerThird?.settings.layout?.layers.some((layer) => layer.id === "chapter-verse")).toBe(true);
    const fine = themeWith(SPLIT_CHAPTER_LOWER_THIRD);
    expect(repairLegacyThemeLayouts(fine)).toBe(fine);
  });
});
