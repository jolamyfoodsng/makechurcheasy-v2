/**
 * verseMarks.ts — highlighted words and split verses in the Studio's Bible.
 * Saved under the same keys as the Dock's Bible tab, so both read the same choices.
 */
import { applyHighlights, type VerseHighlight } from "../dock/verseHighlight";
import { parseVerseSplitMode, splitVerseText } from "../dock/verseSplit";
import { bibleRangeSlide, bibleSlides, type StudioSlide } from "./studioEngine";

const HIGHLIGHT_KEY = "mce-dock-verse-highlights-v1";
const SPLIT_KEY = "mce-dock-verse-split-v1";

export interface VerseMarks {
  highlights: Record<string, VerseHighlight[]>;
  splits: Record<string, string>;
}

export function verseMarkKey(translation: string, book: string, chapter: number, verse: number): string {
  return `${translation}|${book}|${chapter}|${verse}`;
}

function readRecord<T>(key: string): Record<string, T> {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "{}");
    return value && typeof value === "object" ? value as Record<string, T> : {};
  } catch {
    return {};
  }
}

export function loadVerseMarks(): VerseMarks {
  return { highlights: readRecord<VerseHighlight[]>(HIGHLIGHT_KEY), splits: readRecord<string>(SPLIT_KEY) };
}

export function saveVerseMarks(marks: VerseMarks): void {
  try {
    localStorage.setItem(HIGHLIGHT_KEY, JSON.stringify(marks.highlights));
    localStorage.setItem(SPLIT_KEY, JSON.stringify(marks.splits));
  } catch { /* the choice lasts until the Studio closes */ }
}

/** Short stamp of the highlighted text, so a re-coloured verse counts as a new slide to send. */
function stamp(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

/** The slides of one verse: its split parts, with the highlighted words marked for the screen. */
function verseSlides(book: string, chapter: number, translation: string, v: { verse: number; text: string }, marks: VerseMarks): StudioSlide[] {
  const key = verseMarkKey(translation, book, chapter, v.verse);
  const [whole] = bibleSlides(book, chapter, translation, [v]);
  const highlights = marks.highlights[key] ?? [];
  const mode = parseVerseSplitMode(marks.splits[key]);
  if (!mode && highlights.length === 0) return [whole];
  const parts = mode ? splitVerseText(v.text, mode) : [v.text];
  return parts.map((part, i) => {
    const text = applyHighlights(part, highlights);
    const many = parts.length > 1;
    return {
      ...whole,
      key: `${whole.key}${many ? `#${i + 1}` : ""}${text !== part ? `~${stamp(text)}` : ""}`,
      label: many ? `${v.verse} · ${i + 1}/${parts.length}` : whole.label,
      text,
    };
  });
}

export function markedBibleSlides(
  book: string,
  chapter: number,
  translation: string,
  verses: Array<{ verse: number; text: string }>,
  marks: VerseMarks,
): StudioSlide[] {
  return verses.flatMap((v) => verseSlides(book, chapter, translation, v, marks));
}

/** One verse (its `part`, if split) or several verses together (never split). */
export function markedRangeSlide(
  book: string,
  chapter: number,
  translation: string,
  verses: Array<{ verse: number; text: string }>,
  marks: VerseMarks,
  part = 0,
): StudioSlide | null {
  if (verses.length === 1) {
    const slides = verseSlides(book, chapter, translation, verses[0], marks);
    return slides[Math.min(part, slides.length - 1)] ?? null;
  }
  const marked = verses.map((v) => ({
    verse: v.verse,
    text: applyHighlights(v.text, marks.highlights[verseMarkKey(translation, book, chapter, v.verse)] ?? []),
  }));
  const slide = bibleRangeSlide(book, chapter, translation, marked);
  if (!slide) return null;
  const changed = marked.some((m) => !verses.some((v) => v.text === m.text));
  return changed ? { ...slide, key: `${slide.key}~${stamp(slide.text)}` } : slide;
}
