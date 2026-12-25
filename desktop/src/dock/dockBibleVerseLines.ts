/**
 * "Lines per stage" in the Dock Bible tab: how many verses go on screen at once.
 * One "line" is one verse, so 2 Lines from verse 4 shows verses 4–5.
 */

/**
 * The verse the output starts from after a line count change. Picking a line count
 * from a verse's right-click menu starts at that verse; the toolbar control keeps the
 * verse that is already selected.
 */
export function resolveLineCountAnchorVerse(
  contextMenuVerse: number | null | undefined,
  selectedVerse: number | null | undefined,
): number | null {
  if (typeof contextMenuVerse === "number" && contextMenuVerse > 0) return contextMenuVerse;
  if (typeof selectedVerse === "number" && selectedVerse > 0) return selectedVerse;
  return null;
}

/**
 * Picks the verses to show: `lineCount` verses starting at `startVerse`, or up to
 * `explicitVerseEnd` when a range was asked for. Never runs past the last verse of the
 * chapter. A start verse that isn't in the chapter is moved to the nearest one.
 * Returns null when the chapter has no verses.
 */
export function selectLineCountVerses<T extends { verse: number }>(
  verses: readonly T[],
  startVerse: number,
  lineCount: number,
  explicitVerseEnd?: number | null,
): { startVerse: number; selection: T[] } | null {
  if (verses.length === 0) return null;
  let targetVerse = startVerse;
  let startIndex = verses.findIndex((entry) => entry.verse === targetVerse);
  if (startIndex === -1) {
    const minV = verses[0]?.verse ?? 1;
    const maxV = verses[verses.length - 1]?.verse ?? minV;
    targetVerse = Math.min(Math.max(startVerse, minV), maxV);
    startIndex = verses.findIndex((entry) => entry.verse === targetVerse);
  }
  if (startIndex === -1) return null;

  const safeLineCount = Math.max(1, Math.floor(lineCount) || 1);
  const explicitEndIndex =
    explicitVerseEnd && explicitVerseEnd >= targetVerse
      ? verses.findIndex((entry) => entry.verse === explicitVerseEnd)
      : -1;
  const selection =
    explicitEndIndex >= startIndex
      ? verses.slice(startIndex, explicitEndIndex + 1)
      : verses.slice(startIndex, startIndex + safeLineCount);
  return { startVerse: targetVerse, selection };
}

/**
 * The verses on screen together, for the highlight in the verse list. Null when only one
 * verse shows. `sent` is what last went out in this chapter: a typed range such as 1–10 can
 * be longer than the line count, so what was sent wins while it is still for this verse.
 */
export function resolveShownVerseRange(
  verses: readonly { verse: number }[],
  selectedVerse: number | null | undefined,
  lineCount: number,
  sent?: { verse?: unknown; verseEnd?: unknown; lineCount?: unknown } | null,
): { start: number; end: number } | null {
  if (!selectedVerse || !verses.some((entry) => entry.verse === selectedVerse)) return null;
  const sentEnd = sent?.verse === selectedVerse && sent.lineCount === lineCount && typeof sent.verseEnd === "number"
    ? sent.verseEnd
    : null;
  const selection = selectLineCountVerses(verses, selectedVerse, lineCount, sentEnd)?.selection ?? [];
  const end = selection[selection.length - 1]?.verse ?? selectedVerse;
  return end > selectedVerse ? { start: selectedVerse, end } : null;
}

export interface SavedVerseLines {
  overlayMode?: string;
  verseLineCount?: number;
  fullscreenVerseLineCount?: number;
  lowerThirdVerseLineCount?: number;
  /** Set on every save since full screen started at one line. */
  oneLineDefault?: boolean;
}

/**
 * Full screen used to start at 2 lines, and the Dock saved that 2 even when nobody picked it.
 * Drops it once, so full screen starts at 1 like the lower third. A 2 picked after that is kept.
 */
export function dropOldTwoLineDefault<T extends SavedVerseLines>(prefs: T): T {
  if (prefs.oneLineDefault) return prefs;
  const next = { ...prefs };
  if (next.fullscreenVerseLineCount === 2) next.fullscreenVerseLineCount = 1;
  if (next.overlayMode !== "lower-third" && next.verseLineCount === 2) next.verseLineCount = 1;
  return next;
}

/** The lines each view starts with: the church's saved choice, otherwise one. */
export function startingVerseLines(prefs: SavedVerseLines): { fullscreen: number; lowerThird: number } {
  const older = (mode: string) => (prefs.overlayMode === mode ? prefs.verseLineCount : undefined);
  return {
    fullscreen: prefs.fullscreenVerseLineCount ?? older("fullscreen") ?? 1,
    lowerThird: prefs.lowerThirdVerseLineCount ?? older("lower-third") ?? 1,
  };
}
