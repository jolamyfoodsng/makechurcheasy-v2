import { describe, expect, it, vi } from "vitest";
import type { VoiceBibleCandidate } from "../../services/voiceBibleTypes";

const verses: Record<number, string> = { 16: "For God so loved", 18: "He that believeth" };
vi.mock("../../bible/bibleData", async (original) => ({
  ...(await original<object>()),
  getVerse: vi.fn(async (book: string, chapter: number, verse: number) => (verses[verse] ? { book, chapter, verse, text: verses[verse] } : null)),
}));

import { canSendAutomatically, listDetectedVerses, pickAfterDetection, stepVerse, verseFromText, waitingDetection, type VersePick } from "./verseSelection";

const make = (verse: number, extra: Partial<VoiceBibleCandidate> = {}): VoiceBibleCandidate => ({
  book: "John", chapter: 3, verse, label: `John 3:${verse}`, translation: "KJV", snippet: "", confidence: 1, source: "keyword", ...extra,
});
const pick = (verse: number, extra: Partial<VersePick> = {}): VersePick => ({ verse: make(verse), held: true, manual: false, seen: "", ...extra });

describe("verse selection", () => {
  it("lists the newest detection first and each verse once", () => {
    const list = listDetectedVerses({ latestMatch: make(18), queue: [make(16), make(18)], suggestions: [make(16), make(3)] });
    expect(list.map((v) => v.verse)).toEqual([18, 16, 3]);
  });

  it("never replaces a held verse, but offers the new one", () => {
    expect(pickAfterDetection(pick(16))?.verse.verse).toBe(16);
    expect(waitingDetection(pick(16), make(18))?.verse).toBe(18);
  });

  it("lets the next detection take over once the verse was sent", () => {
    expect(pickAfterDetection(pick(16, { held: false }))).toBeNull();
  });

  it("does not offer a detection that was already there when the verse was picked", () => {
    expect(waitingDetection(pick(16, { seen: "John|3|18" }), make(18))).toBeNull();
  });

  it("sends automatically only what was named or clearly quoted", () => {
    expect(canSendAutomatically(make(16), [make(16)])).toBe(true);
    expect(canSendAutomatically(make(16, { source: "fuzzy" }), [make(16)])).toBe(false);
    expect(canSendAutomatically(make(16, { confidence: 0.7 }), [make(16)])).toBe(false);
    expect(canSendAutomatically(make(16), [])).toBe(false);
  });

  it("steps over a verse the translation merges, and explains the end of a chapter", async () => {
    expect((await stepVerse(make(16), 1)).label).toBe("John 3:18");
    await expect(stepVerse(make(18), 1)).rejects.toThrow("last verse");
  });

  it("asks for a full reference when it cannot read one", async () => {
    await expect(verseFromText("hello", "KJV")).rejects.toThrow("John 3:16");
  });
});
