import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readVerseAiOpen,
  readVerseAiTabHidden,
  writeVerseAiOpen,
  writeVerseAiTabHidden,
} from "./dockVerseAi";
import { formatVerseAiElapsed } from "./tabs/DockLmTab";
import { formatHeardVerseForCopy } from "./tabs/VerseAiHeardVerse";
import type { VoiceBibleCandidate } from "../services/voiceBibleTypes";

const verse = (overrides: Partial<VoiceBibleCandidate> = {}): VoiceBibleCandidate => ({
  book: "John",
  chapter: 3,
  verse: 16,
  translation: "KJV",
  label: "John 3:16",
  snippet: "For God so loved the world",
  confidence: 0.9,
  source: "explicit" as VoiceBibleCandidate["source"],
  ...overrides,
});

describe("Verse AI in the Dock", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("remembers whether Verse AI is hidden from the Bible tab", () => {
    expect(readVerseAiTabHidden()).toBe(false);
    writeVerseAiTabHidden(true);
    expect(readVerseAiTabHidden()).toBe(true);
    writeVerseAiTabHidden(false);
    expect(readVerseAiTabHidden()).toBe(false);
  });

  it("starts with Verse AI closed and remembers when it is opened", () => {
    expect(readVerseAiOpen()).toBe(false);
    writeVerseAiOpen(true);
    expect(readVerseAiOpen()).toBe(true);
    writeVerseAiOpen(false);
    expect(readVerseAiOpen()).toBe(false);
  });

  it("copies the verse with its reference and version", () => {
    expect(formatHeardVerseForCopy(verse(), "KJV")).toBe("For God so loved the world\n— John 3:16 (KJV)");
    expect(formatHeardVerseForCopy(verse({ snippet: "" }), "NIV")).toBe("John 3:16 (NIV)");
  });

  it("shows how long Verse AI has been listening", () => {
    expect(formatVerseAiElapsed(0)).toBe("0:00");
    expect(formatVerseAiElapsed(245_000)).toBe("4:05");
    expect(formatVerseAiElapsed(3_727_000)).toBe("1:02:07");
    expect(formatVerseAiElapsed(-5)).toBe("0:00");
  });
});

import { pickVerseAiChips } from "./dockVerseAi";

describe("pickVerseAiChips", () => {
  const rows = [
    { key: "a", label: "John 3:16" },
    { key: "b", label: "Romans 8:28" },
    { key: "a", label: "John 3:16 (again)" },
    { key: "c", label: "Psalm 23:1" },
  ];

  it("keeps the newest first and drops repeats", () => {
    expect(pickVerseAiChips(rows, new Set()).map((v) => v.key)).toEqual(["a", "b", "c"]);
  });

  it("leaves out verses the operator cleared", () => {
    expect(pickVerseAiChips(rows, new Set(["a"])).map((v) => v.key)).toEqual(["b", "c"]);
  });

  it("caps the row", () => {
    expect(pickVerseAiChips(rows, new Set(), 2).map((v) => v.key)).toEqual(["a", "b"]);
  });
});
