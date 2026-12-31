/** songReorder.ts — move one slide of a song (and keep the lyrics in step), as the Dock does. */
import { extractStructuredTextTitle, parseWorshipSectionLabelLine, reorderWorshipSections, stripLeadingVerseMarker } from "../worship/slideEngine";
import { normalizeDockMultilineText } from "../dock/textLineBreaks";
import type { Slide, Song } from "../worship/types";

function block(slide: Slide): string {
  const label = slide.isContinuation ? "" : slide.label.trim();
  const generic = !label || /^(?:verse(?:\s*\d+)?|v\d+)$/i.test(label);
  const readsBack = parseWorshipSectionLabelLine(`[${label}]`)?.label === label;
  const tag = generic ? "" : readsBack ? `[${label}]` : `[heading: ${label}]`;
  return [tag, stripLeadingVerseMarker(normalizeDockMultilineText(slide.content).trim())].filter(Boolean).join("\n");
}

/** The song with slide `from` moved to `to` (verses renumbered). Returns the same song if nothing moves. */
export function moveSongSlide(song: Song, from: number, to: number): Song {
  const items = song.slides.map((slide) => ({
    slide,
    // A continuation slide is not a verse of its own, so it is never renumbered.
    label: slide.isContinuation ? "…" : slide.label,
    text: slide.content,
  }));
  const moved = reorderWorshipSections(items, from, to);
  if (moved === items) return song;
  const slides = moved.map((item) => (item.slide.isContinuation ? item.slide : { ...item.slide, label: item.label }));
  const title = extractStructuredTextTitle(song.lyrics).title;
  const lyrics = [title ? `[${title}]` : "", ...slides.map(block)].filter(Boolean).join("\n\n");
  return { ...song, slides, lyrics, updatedAt: new Date().toISOString() };
}
