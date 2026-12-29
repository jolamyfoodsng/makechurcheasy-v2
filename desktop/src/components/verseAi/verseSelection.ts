/**
 * verseSelection.ts — which verse the Verse AI page shows, and when it may change.
 *
 * The page follows the newest detection until the operator picks a verse. A picked verse stays put
 * until they send it or let it go, so a new detection can never swap the verse under the button.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getVerse } from "../../bible/bibleData";
import { parseBiblePassageReference } from "../../dock/bibleMultiPassage";
import { isConfidentScriptureSuggestion, resolveScriptureProjection } from "../../services/scriptureProjection";
import type { VoiceBibleCandidate } from "../../services/voiceBibleTypes";

export interface VersePick {
  verse: VoiceBibleCandidate;
  /** False once it has been sent: the next detection may then take its place. */
  held: boolean;
  /** Typed, stepped to, or changed to another version by hand, so a match score means nothing. */
  manual: boolean;
  /** The detection that was current when this was picked. */
  seen: string;
}

type DetectedSource = {
  latestMatch?: VoiceBibleCandidate | null;
  queue: VoiceBibleCandidate[];
  suggestions: VoiceBibleCandidate[];
};

export function verseKey(verse: Pick<VoiceBibleCandidate, "book" | "chapter" | "verse"> | null | undefined): string {
  return verse ? `${verse.book}|${verse.chapter}|${verse.verse}` : "";
}

/** Newest detection first, then the rest. Picking a verse never moves it. */
export function listDetectedVerses({ latestMatch, queue, suggestions }: DetectedSource): VoiceBibleCandidate[] {
  const seen = new Set<string>();
  return [latestMatch, ...queue, ...suggestions].filter((verse): verse is VoiceBibleCandidate => {
    const key = verseKey(verse);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** A new detection replaces a verse that was already sent, never one that is still held. */
export function pickAfterDetection(pick: VersePick | null): VersePick | null {
  return pick?.held ? pick : null;
}

/** A detection that arrived while another verse is showing. */
export function waitingDetection(
  pick: VersePick | null,
  latest: VoiceBibleCandidate | null | undefined,
): VoiceBibleCandidate | null {
  const key = verseKey(latest);
  return pick && latest && key !== verseKey(pick.verse) && key !== pick.seen ? latest : null;
}

/** Automatic sending is only for verses the pastor named, or quoted closely enough to be sure. */
export function canSendAutomatically(verse: VoiceBibleCandidate, queue: VoiceBibleCandidate[]): boolean {
  const key = verseKey(verse);
  return isConfidentScriptureSuggestion(verse) && queue.some((other) => verseKey(other) === key);
}

/** "John 3:16" or "jn 3 16-18" typed by the operator. */
export async function verseFromText(text: string, translation: string): Promise<VoiceBibleCandidate> {
  const parsed = parseBiblePassageReference(text);
  if (!parsed) throw new Error("Type a full reference, such as John 3:16.");
  return resolveScriptureProjection({
    book: parsed.book,
    chapter: parsed.chapter,
    verse: parsed.verse,
    ...(parsed.endVerse && parsed.endVerse > parsed.verse ? { endVerse: parsed.endVerse } : {}),
    translation,
    label: "",
    snippet: "",
    confidence: 1,
    source: "alias",
  }, translation);
}

/** The verse before or after. Some translations merge verses, so a small gap in the numbers is stepped over. */
export async function stepVerse(verse: VoiceBibleCandidate, direction: -1 | 1): Promise<VoiceBibleCandidate> {
  const from = direction === 1 ? verse.endVerse ?? verse.verse : verse.verse;
  for (let gap = 1; gap <= 3; gap += 1) {
    const number = from + direction * gap;
    if (number < 1) break;
    const found = await getVerse(verse.book, verse.chapter, number, verse.translation || "KJV");
    if (found?.text) {
      return {
        ...verse,
        verse: number,
        endVerse: undefined,
        label: `${verse.book} ${verse.chapter}:${number}`,
        snippet: found.text,
      };
    }
  }
  throw new Error(`${verse.label} is the ${direction === 1 ? "last" : "first"} verse of this chapter.`);
}

export function useVerseSelection(source: DetectedSource) {
  const { latestMatch, queue, suggestions } = source;
  const [pick, setPick] = useState<VersePick | null>(null);
  const latestKey = verseKey(latestMatch);
  const lastKey = useRef(latestKey);

  useEffect(() => {
    if (latestKey === lastKey.current) return;
    lastKey.current = latestKey;
    if (latestKey) setPick(pickAfterDetection);
  }, [latestKey]);

  const list = useMemo(
    () => listDetectedVerses({ latestMatch, queue, suggestions }),
    [latestMatch, queue, suggestions],
  );

  const choose = useCallback((verse: VoiceBibleCandidate, manual = false) => {
    setPick({ verse, held: true, manual, seen: lastKey.current });
  }, []);
  const release = useCallback(() => setPick(null), []);
  const markSent = useCallback(() => setPick((current) => (current ? { ...current, held: false } : null)), []);

  return {
    list,
    latestKey,
    pick,
    shown: pick?.verse ?? latestMatch ?? list[0] ?? null,
    waiting: waitingDetection(pick, latestMatch),
    choose,
    release,
    markSent,
  };
}
