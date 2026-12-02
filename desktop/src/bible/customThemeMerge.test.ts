import { describe, expect, it } from "vitest";
import { mergeCustomThemeLists, pickCustomThemeCopy } from "./customThemeMerge";
import { themeSupportsBibleOverlayMode } from "./themeVariantSupport";
import type { BibleTheme } from "./types";

const fsLayout = { version: 1, format: "fullscreen", swap: "content", layers: [] };
const ltLayout = { version: 1, format: "lower-third", swap: "content", layers: [] };

function localCopy(): BibleTheme {
  return {
    id: "custom-1",
    name: "Nov theme",
    description: "",
    source: "custom",
    templateType: "fullscreen",
    categories: ["bible"],
    settings: { fontSize: 48, layout: fsLayout, backgroundImage: "data:image/png;base64,AAA" },
    variants: {
      fullscreen: { settings: { fontSize: 48, layout: fsLayout } },
      lowerThird: { settings: { fontSize: 32, layout: ltLayout } },
    },
    enabledVariants: ["fullscreen", "lower-third"],
    createdAt: "2026-11-29T07:00:00.000Z",
    updatedAt: "2026-11-29T07:30:05.164Z",
  } as unknown as BibleTheme;
}

/** What the account copy looked like: main look only, stamped by the server a moment later. */
function cloudCopy(): BibleTheme {
  const { variants: _v, enabledVariants: _e, ...rest } = localCopy();
  return {
    ...rest,
    settings: { ...rest.settings, backgroundImage: "/uploads/dock_theme_bg_x.png" },
    updatedAt: "2026-11-29T07:30:05.178Z",
  } as BibleTheme;
}

describe("custom theme merge", () => {
  it("keeps the lower-third look when the account copy left it out", () => {
    const [merged] = mergeCustomThemeLists([localCopy()], [cloudCopy()]);
    expect(merged.variants?.lowerThird?.settings.layout?.format).toBe("lower-third");
    expect(merged.enabledVariants).toEqual(["fullscreen", "lower-third"]);
    expect(themeSupportsBibleOverlayMode(merged, "lower-third")).toBe(true);
    // The account copy is still the one used for everything else.
    expect(merged.updatedAt).toBe("2026-11-29T07:30:05.178Z");
  });

  it("works whichever source is merged last", () => {
    const merged = pickCustomThemeCopy(cloudCopy(), localCopy());
    expect(themeSupportsBibleOverlayMode(merged, "lower-third")).toBe(true);
  });

  it("a newer save wins over an older copy from a later source", () => {
    const newer = { ...localCopy(), templateType: "lower-third", updatedAt: "2026-11-29T09:00:00.000Z" } as BibleTheme;
    const stale = { ...localCopy(), updatedAt: "2026-11-29T07:00:00.000Z" } as BibleTheme;
    expect(pickCustomThemeCopy(newer, stale).templateType).toBe("lower-third");
    expect(pickCustomThemeCopy(stale, newer).templateType).toBe("lower-third");
  });

  it("does not bring back old looks when the account copy is a different edit", () => {
    const edited = { ...cloudCopy(), settings: { fontSize: 60, layout: fsLayout }, updatedAt: "2026-11-30T10:00:00.000Z" } as unknown as BibleTheme;
    const merged = pickCustomThemeCopy(localCopy(), edited);
    expect(merged.variants).toBeUndefined();
    expect(merged.settings.fontSize).toBe(60);
  });

  it("the later source still wins a tie", () => {
    const a = { ...localCopy(), name: "A" } as BibleTheme;
    const b = { ...localCopy(), name: "B" } as BibleTheme;
    expect(mergeCustomThemeLists([a], [b])[0].name).toBe("B");
  });
});
