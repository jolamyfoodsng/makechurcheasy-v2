import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  VERSE_AI_PANEL_CHIP_LIMIT,
  pickVerseAiChips,
  readVerseAiBarCollapsed,
  readVerseAiSuggestionsOpen,
  writeVerseAiBarCollapsed,
  writeVerseAiSuggestionsOpen,
} from "./dockVerseAi";

describe("Verse AI bar preferences", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("starts with the suggestions panel closed and the bar expanded", () => {
    expect(readVerseAiSuggestionsOpen()).toBe(false);
    expect(readVerseAiBarCollapsed()).toBe(false);
  });

  it("remembers both choices", () => {
    writeVerseAiSuggestionsOpen(true);
    writeVerseAiBarCollapsed(true);
    expect(readVerseAiSuggestionsOpen()).toBe(true);
    expect(readVerseAiBarCollapsed()).toBe(true);
    writeVerseAiSuggestionsOpen(false);
    expect(readVerseAiSuggestionsOpen()).toBe(false);
  });

  it("shows only a few suggestions in the panel", () => {
    const heard = Array.from({ length: 6 }, (_, i) => ({ key: `k${i}` }));
    expect(pickVerseAiChips(heard, new Set(), VERSE_AI_PANEL_CHIP_LIMIT)).toHaveLength(3);
  });
});
