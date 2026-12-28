import { describe, expect, it } from "vitest";
import { dropOldTwoLineDefault, resolveLineCountAnchorVerse, resolveShownVerseRange, selectLineCountVerses, startingVerseLines } from "./dockBibleVerseLines";

const chapter = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ verse: index + 1, text: `v${index + 1}` }));

const verseNumbers = (result: ReturnType<typeof selectLineCountVerses>) =>
  result?.selection.map((entry) => entry.verse) ?? null;

describe("resolveLineCountAnchorVerse", () => {
  it("starts at the right-clicked verse, not the selected one", () => {
    expect(resolveLineCountAnchorVerse(4, 9)).toBe(4);
  });

  it("falls back to the selected verse when no verse was right-clicked", () => {
    expect(resolveLineCountAnchorVerse(null, 9)).toBe(9);
    expect(resolveLineCountAnchorVerse(undefined, 9)).toBe(9);
  });

  it("returns null when there is nothing to anchor to", () => {
    expect(resolveLineCountAnchorVerse(null, null)).toBeNull();
  });
});

describe("selectLineCountVerses", () => {
  it("shows one verse per line, starting at the anchor", () => {
    expect(verseNumbers(selectLineCountVerses(chapter(11), 4, 1))).toEqual([4]);
    expect(verseNumbers(selectLineCountVerses(chapter(11), 4, 2))).toEqual([4, 5]);
    expect(verseNumbers(selectLineCountVerses(chapter(11), 4, 3))).toEqual([4, 5, 6]);
    expect(verseNumbers(selectLineCountVerses(chapter(11), 4, 4))).toEqual([4, 5, 6, 7]);
  });

  it("stops at the last verse of the chapter", () => {
    expect(verseNumbers(selectLineCountVerses(chapter(11), 10, 4))).toEqual([10, 11]);
    expect(verseNumbers(selectLineCountVerses(chapter(11), 11, 3))).toEqual([11]);
  });

  it("moves a start verse outside the chapter to the nearest verse", () => {
    const past = selectLineCountVerses(chapter(11), 40, 2);
    expect(past?.startVerse).toBe(11);
    expect(verseNumbers(past)).toEqual([11]);
    expect(selectLineCountVerses(chapter(11), 0, 2)?.startVerse).toBe(1);
  });

  it("uses an explicit range end over the line count", () => {
    expect(verseNumbers(selectLineCountVerses(chapter(11), 4, 1, 7))).toEqual([4, 5, 6, 7]);
  });

  it("ignores an explicit end before the start", () => {
    expect(verseNumbers(selectLineCountVerses(chapter(11), 4, 2, 2))).toEqual([4, 5]);
  });

  it("returns null for an empty chapter", () => {
    expect(selectLineCountVerses([], 4, 2)).toBeNull();
  });
});

describe("starting lines", () => {
  it("starts both views at one line", () => {
    expect(startingVerseLines({})).toEqual({ fullscreen: 1, lowerThird: 1 });
    expect(startingVerseLines({ overlayMode: "fullscreen" })).toEqual({ fullscreen: 1, lowerThird: 1 });
  });

  it("drops the old two-line full screen default once", () => {
    const old = { overlayMode: "fullscreen", verseLineCount: 2, fullscreenVerseLineCount: 2, lowerThirdVerseLineCount: 1 };
    expect(startingVerseLines(dropOldTwoLineDefault(old))).toEqual({ fullscreen: 1, lowerThird: 1 });
    expect(startingVerseLines(dropOldTwoLineDefault({ overlayMode: "fullscreen", verseLineCount: 2 })).fullscreen).toBe(1);
  });

  it("keeps two lines when the church picks it afterwards", () => {
    const picked = { fullscreenVerseLineCount: 2, oneLineDefault: true };
    expect(startingVerseLines(dropOldTwoLineDefault(picked)).fullscreen).toBe(2);
  });

  it("keeps every other saved choice", () => {
    const saved = { overlayMode: "lower-third", verseLineCount: 2, fullscreenVerseLineCount: 3, lowerThirdVerseLineCount: 2 };
    expect(startingVerseLines(dropOldTwoLineDefault(saved))).toEqual({ fullscreen: 3, lowerThird: 2 });
  });
});

describe("resolveShownVerseRange", () => {
  const verses = chapter(11);

  it("follows the clicked verse and the line count", () => {
    expect(resolveShownVerseRange(verses, 2, 1)).toBeNull();
    expect(resolveShownVerseRange(verses, 2, 2)).toEqual({ start: 2, end: 3 });
    expect(resolveShownVerseRange(verses, 2, 3)).toEqual({ start: 2, end: 4 });
    expect(resolveShownVerseRange(verses, 7, 3)).toEqual({ start: 7, end: 9 });
  });

  it("stops at the last verse of the chapter", () => {
    expect(resolveShownVerseRange(verses, 10, 4)).toEqual({ start: 10, end: 11 });
    expect(resolveShownVerseRange(verses, 11, 3)).toBeNull();
  });

  it("shows nothing when no verse in this chapter is clicked", () => {
    expect(resolveShownVerseRange(verses, null, 3)).toBeNull();
    expect(resolveShownVerseRange(verses, 40, 3)).toBeNull();
    expect(resolveShownVerseRange([], 2, 3)).toBeNull();
  });

  it("covers a typed range longer than the line count, until the verse or count changes", () => {
    const sent = { verse: 1, verseEnd: 10, lineCount: 4 };
    expect(resolveShownVerseRange(verses, 1, 4, sent)).toEqual({ start: 1, end: 10 });
    expect(resolveShownVerseRange(verses, 2, 4, sent)).toEqual({ start: 2, end: 5 });
    expect(resolveShownVerseRange(verses, 1, 1, sent)).toBeNull();
  });
});
