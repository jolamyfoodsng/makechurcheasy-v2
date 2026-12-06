/**
 * legacyRepair.ts — brings back a layer that one early copy of the Split Chapter lower third was missing.
 *
 * For a short while the lower third shipped without its big chapter:verse number (3:16 above the book
 * name). A theme copied from it kept that gap. This puts the layer back, and only when the layout is
 * exactly that early version (the same seven layers, no chapter:verse text), so a theme the church has
 * changed on purpose is never touched. Running it twice changes nothing.
 */
import type { BibleTheme } from "../../bible/types";
import { SPLIT_CHAPTER_LOWER_THIRD } from "./presets";
import type { ThemeLayout } from "./types";

const EARLY_LAYER_IDS = ["bar", "top-rule", "panel", "divider", "book", "translation", "verse"];
/** Where the book name sat before the number was added. */
const EARLY_BOOK_Y = 124;

function isEarlySplitChapterLowerThird(layout: ThemeLayout | undefined): layout is ThemeLayout {
  if (!layout || layout.format !== "lower-third" || layout.layers.length !== EARLY_LAYER_IDS.length) return false;
  const ids = new Set(layout.layers.map((layer) => layer.id));
  if (!EARLY_LAYER_IDS.every((id) => ids.has(id))) return false;
  return !layout.layers.some((layer) => typeof layer.content === "string" && layer.content.includes("{chapterVerse}"));
}

export function repairSplitChapterLowerThird(layout: ThemeLayout): ThemeLayout {
  if (!isEarlySplitChapterLowerThird(layout)) return layout;
  const number = SPLIT_CHAPTER_LOWER_THIRD.layers.find((layer) => layer.id === "chapter-verse");
  const bookY = SPLIT_CHAPTER_LOWER_THIRD.layers.find((layer) => layer.id === "book")?.y;
  if (!number || bookY == null) return layout;
  const layers = [];
  for (const layer of layout.layers) {
    if (layer.id === "book") {
      layers.push({ ...number });
      layers.push(layer.y === EARLY_BOOK_Y ? { ...layer, y: bookY } : layer);
    } else {
      layers.push(layer);
    }
  }
  return { ...layout, layers };
}

/** The theme with the repair applied to every lower-third layout it holds (same object when nothing changed). */
export function repairLegacyThemeLayouts(theme: BibleTheme): BibleTheme {
  let changed = false;
  const fix = <T extends { layout?: ThemeLayout } | undefined>(settings: T): T => {
    const layout = settings?.layout;
    if (!settings || !layout) return settings;
    const next = repairSplitChapterLowerThird(layout);
    if (next === layout) return settings;
    changed = true;
    return { ...settings, layout: next };
  };
  const settings = fix(theme.settings);
  const fullscreen = theme.variants?.fullscreen ? { ...theme.variants.fullscreen, settings: fix(theme.variants.fullscreen.settings) } : undefined;
  const lowerThird = theme.variants?.lowerThird ? { ...theme.variants.lowerThird, settings: fix(theme.variants.lowerThird.settings) } : undefined;
  if (!changed) return theme;
  return {
    ...theme,
    settings,
    ...(theme.variants
      ? { variants: { ...theme.variants, ...(fullscreen ? { fullscreen } : {}), ...(lowerThird ? { lowerThird } : {}) } }
      : {}),
  };
}
