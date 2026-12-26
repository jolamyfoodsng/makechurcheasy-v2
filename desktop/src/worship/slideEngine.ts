/**
 * slideEngine.ts — Worship slide generation utilities
 */

import { replaceOldSpaceLines } from "./spaceLine";
import type { LyricSection, Slide } from "./types";

/**
 * Remove only whitespace around a slide's content before it reaches a preview
 * or output surface. Internal line breaks remain part of the lyric layout.
 */
export function normalizeWorshipDisplayText(value: string): string {
  return replaceOldSpaceLines(value)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\r\n?/g, "\n")
    .trim();
}

type SectionLabel = {
  label: string;
  shortLabel: string;
  type: Slide["type"];
  /** Written by the operator with a heading tag: shown exactly as typed, with no "(cont)" added. */
  custom?: boolean;
};

/**
 * A heading tag on its own line sets the heading a slide shows, whatever the theme:
 * `[heading: Verse 3 of 3]`, `{heading: Refrain}` or `<heading: Chorus (Yoruba)>`.
 * It replaces the automatic "Verse 1" / "Chorus" label and is not shown as lyrics.
 */
const HEADING_TAG = /^[\[{<]\s*(?:heading|head|h)\s*[:=]\s*([^\]}>]{1,60}?)\s*[\]}>]\s*(.*)$/i;

function parseHeadingTag(line: string): { section: SectionLabel; rest: string } | null {
  const match = line.trim().match(HEADING_TAG);
  if (!match) return null;
  const text = match[1].replace(/\s+/g, " ").trim();
  if (!text) return null;
  const known = classifySectionLabel(text);
  return {
    section: { label: text, shortLabel: text, type: known?.type ?? "other", custom: true },
    rest: match[2]?.trim() ?? "",
  };
}

function normalizeLabelText(rawLabel: string): string {
  return rawLabel
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toTitleCase(label: string): string {
  return label
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .replace(/\bV(\d+)\b/i, "Verse $1");
}

/**
 * A label can say which language (or part) it is: "Verse 1 (Yoruba)", "Chorus (English)".
 * The qualifier stays on the label. "(cont)" is only ever a continuation marker, so it is dropped.
 */
function classifySectionLabel(rawLabel: string): SectionLabel | null {
  const cleaned = normalizeLabelText(rawLabel.replace(/^[<\[]|[>\]]$/g, ""));
  const qualified = cleaned.match(/^(.*?)\s*\(([^()]{1,24})\)$/);
  if (qualified && qualified[1]) {
    const base = classifyBaseSectionLabel(qualified[1]);
    if (!base) return null;
    const qualifier = qualified[2].trim();
    if (!qualifier || /^cont(?:inued)?\.?$/i.test(qualifier)) return base;
    return { ...base, label: `${base.label} (${qualifier})` };
  }
  return classifyBaseSectionLabel(cleaned);
}

function classifyBaseSectionLabel(label: string): SectionLabel | null {
  if (!label) return null;

  const verseMatch = label.match(/^(?:v|verse)\s*(\d+|[ivx]+)?$/i);
  if (verseMatch) {
    const suffix = verseMatch[1] ? ` ${verseMatch[1].toUpperCase()}` : "";
    const displaySuffix = verseMatch[1] && /^\d+$/.test(verseMatch[1]) ? ` ${verseMatch[1]}` : suffix;
    return { label: `Verse${displaySuffix}`, shortLabel: `V${displaySuffix.trim() || ""}`.trim(), type: "verse" };
  }

  const chorusMatch = label.match(/^(?:c|ch|chorus|refrain)(?:\s*(\d+))?$/i);
  if (chorusMatch) {
    const suffix = chorusMatch[1] ? ` ${chorusMatch[1]}` : "";
    return { label: `Chorus${suffix}`, shortLabel: `C${chorusMatch[1] ?? ""}`, type: "chorus" };
  }

  const preChorusMatch = label.match(/^(?:pre\s*chorus|prechorus|pc)(?:\s*(\d+))?$/i);
  if (preChorusMatch) {
    const suffix = preChorusMatch[1] ? ` ${preChorusMatch[1]}` : "";
    return { label: `Pre-Chorus${suffix}`, shortLabel: `PC${preChorusMatch[1] ?? ""}`, type: "pre-chorus" };
  }

  const bridgeMatch = label.match(/^(?:b|br|bridge)(?:\s*(\d+))?$/i);
  if (bridgeMatch) {
    const suffix = bridgeMatch[1] ? ` ${bridgeMatch[1]}` : "";
    return { label: `Bridge${suffix}`, shortLabel: `B${bridgeMatch[1] ?? ""}`, type: "bridge" };
  }

  const tagMatch = label.match(/^(?:tag|vamp|hook)(?:\s*(\d+))?$/i);
  if (tagMatch) {
    const suffix = tagMatch[1] ? ` ${tagMatch[1]}` : "";
    return { label: `Tag${suffix}`, shortLabel: `T${tagMatch[1] ?? ""}`, type: "tag" };
  }

  const introMatch = label.match(/^(?:intro|instrumental)(?:\s*(\d+))?$/i);
  if (introMatch) {
    const suffix = introMatch[1] ? ` ${introMatch[1]}` : "";
    return { label: `Intro${suffix}`, shortLabel: `I${introMatch[1] ?? ""}`, type: "intro" };
  }

  const outroMatch = label.match(/^(?:outro|ending|end)(?:\s*(\d+))?$/i);
  if (outroMatch) {
    const suffix = outroMatch[1] ? ` ${outroMatch[1]}` : "";
    return { label: `Outro${suffix}`, shortLabel: `O${outroMatch[1] ?? ""}`, type: "outro" };
  }

  const presentationPageMatch = label.match(/^(?:slide|page|section)\s*(\d+)?$/i);
  if (presentationPageMatch) {
    const number = presentationPageMatch[1] ? ` ${presentationPageMatch[1]}` : "";
    return { label: `Section${number}`, shortLabel: `S${presentationPageMatch[1] ?? ""}`, type: "other" };
  }

  return null;
}

function parseSectionLabelLine(line: string): { section: SectionLabel; rest: string } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const headingTag = parseHeadingTag(trimmed);
  if (headingTag) return headingTag;

  const bracketMatch = trimmed.match(/^[\<\[]([^\>\]]+)[\>\]]\s*(.*)$/);
  if (bracketMatch) {
    const section = classifySectionLabel(bracketMatch[1]);
    if (section) return { section, rest: bracketMatch[2]?.trim() ?? "" };
  }

  // "2: When Jesus has come," and, as hymn books print it, "2. When Jesus has come,".
  const numberedVerseMatch = trimmed.match(/^(\d{1,2})\s*:\s*(.*)$/) ?? trimmed.match(/^(\d{1,2})\.\s+(\p{L}.*)$/u);
  if (numberedVerseMatch) {
    const number = numberedVerseMatch[1];
    return {
      section: { label: `Verse ${number}`, shortLabel: `V${number}`, type: "verse" },
      rest: numberedVerseMatch[2]?.trim() ?? "",
    };
  }

  const colonMatch = trimmed.match(/^([A-Za-z][A-Za-z\s-]*\d*(?:\s*\([^()\n]{1,24}\))?)\s*:\s*(.*)$/);
  if (colonMatch) {
    const section = classifySectionLabel(colonMatch[1]);
    if (section) return { section, rest: colonMatch[2]?.trim() ?? "" };
  }

  const section = classifySectionLabel(trimmed);
  return section ? { section, rest: "" } : null;
}

export interface ParsedWorshipSectionLabel {
  label: string;
  shortLabel: string;
  type: Slide["type"];
  rest: string;
}

/** Parse a visible worship heading such as "Verse 2:" or "2:". */
export function parseWorshipSectionLabelLine(line: string): ParsedWorshipSectionLabel | null {
  const parsed = parseSectionLabelLine(line);
  if (!parsed) return null;
  return {
    label: parsed.section.label,
    shortLabel: parsed.section.shortLabel,
    type: parsed.section.type,
    rest: parsed.rest,
  };
}

export interface StructuredTextDocument {
  /** A standalone bracketed heading such as [Orin 969], when present. */
  title: string | null;
  /** Lyric/note content with the heading markers removed. */
  body: string;
}

/**
 * Extract the title convention used by imported hymns and notes.
 *
 * A marker is only treated as a title when it is the first non-empty line,
 * so normal bracketed lyric text remains untouched.
 */
export function extractStructuredTextTitle(rawText: string): StructuredTextDocument {
  const normalized = replaceOldSpaceLines(rawText).replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const firstContentIndex = lines.findIndex((line) => line.trim().length > 0);
  if (firstContentIndex < 0) return { title: null, body: "" };

  const titleMatch = lines[firstContentIndex].trim().match(/^\[([^\]\r\n]+)\]\s*\.?$/);
  // "[heading: Refrain]" is a slide heading tag, never the song's title.
  if (!titleMatch || /^(?:heading|head|h)\s*[:=]/i.test(titleMatch[1].trim())) return { title: null, body: normalized };

  const title = titleMatch[1].trim();
  const bodyLines = lines.filter((line, index) => {
    if (index === firstContentIndex) return false;
    const repeatedMarker = line.trim().match(/^\[([^\]\r\n]+)\]\s*\.?$/);
    return repeatedMarker?.[1].trim().toLocaleLowerCase() !== title.toLocaleLowerCase();
  });

  return {
    title,
    body: bodyLines.join("\n").replace(/^\n+|\n+$/g, "").trim(),
  };
}

/** A standalone "Hymn 8" / "Orin 8" / "Song 3" first line: the hymn's number, not words for the screen. */
const HYMN_HEADING_RE = /^(?:hymn|orin|song)\s*\d{1,4}\s*[.:]?$/i;

/** Splits off a "Hymn 8" heading that a pasted hymn starts with. */
function splitHymnHeading(body: string): { heading: string; rest: string } {
  const lines = body.split("\n");
  const first = lines.findIndex((line) => line.trim().length > 0);
  if (first < 0 || !HYMN_HEADING_RE.test(lines[first].trim())) return { heading: "", rest: body };
  return { heading: lines[first].trim(), rest: lines.slice(first + 1).join("\n").trim() };
}

/**
 * A section label in the middle of a block ("2: When Jesus has come," or "Chorus: Forgive me")
 * starts a new block, exactly as if there were a blank line before it. Mid-block, only a label
 * written with a colon or brackets counts, so a lyric line such as "End" is never taken for one.
 */
function breakBeforeInlineLabels(text: string): string {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    const previous = out[out.length - 1];
    const trimmed = line.trim();
    if (previous && previous.trim() && (/:/.test(trimmed) || /^[<\[{]/.test(trimmed)) && parseSectionLabelLine(line)) out.push("");
    out.push(line);
  }
  return out.join("\n");
}

/** Wide gaps inside a line (from PDFs: "comes.            Amen") become one space on the screen. */
function tidyLyricLine(line: string): string {
  return line.replace(/[ \t\u00a0]{2,}/g, " ").trimEnd();
}

function wrapLyricLine(line: string, maxLineLength: number): string[] {
  const compact = line.replace(/\s+/g, " ").trim();
  if (!compact) return [];

  const words = compact.split(" ");
  const wrapped: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && Array.from(candidate).length > maxLineLength) {
      wrapped.push(current);
      current = word;
      continue;
    }
    current = candidate;
  }

  if (current) wrapped.push(current);
  return wrapped;
}

type AutoSplitTextSection = {
  label: SectionLabel | null;
  lines: string[];
};

function parseAutoSplitTextSections(rawLyrics: string): AutoSplitTextSection[] {
  const stanzas = rawLyrics
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/\n[ \t]*\n+/)
    .map((block) => block.trim())
    .filter(Boolean);

  const sections: AutoSplitTextSection[] = [];

  const pushSection = (section: AutoSplitTextSection) => {
    const lines = section.lines.map((line) => line.trimEnd()).filter(Boolean);
    if (lines.length === 0) return;
    sections.push({ label: section.label, lines });
  };

  for (const stanza of stanzas) {
    const stanzaLines = stanza.split("\n").map((line) => line.trimEnd()).filter(Boolean);
    let current: AutoSplitTextSection = { label: null, lines: [] };

    for (const line of stanzaLines) {
      const detected = parseSectionLabelLine(line);
      if (detected) {
        pushSection(current);
        current = {
          label: detected.section,
          lines: detected.rest ? [detected.rest] : [],
        };
        continue;
      }

      current.lines.push(line);
    }

    pushSection(current);
  }

  return sections;
}

export function autoSplitLyricsText(
  rawLyrics: string,
  linesPerSlide: number = 2,
  options: { maxLineLength?: number } = {},
): string {
  const structured = extractStructuredTextTitle(rawLyrics);
  const { heading, rest } = splitHymnHeading(structured.body.trim());
  const normalized = rest.trim();
  if (!normalized) return rawLyrics;

  const safeLinesPerSlide = Math.max(1, Math.min(12, Math.floor(linesPerSlide) || 2));
  // maxLineLength 0 = never wrap: every line stays exactly as written.
  const maxLineLength = options.maxLineLength === 0
    ? Number.POSITIVE_INFINITY
    : Math.max(24, Math.min(80, Math.floor(options.maxLineLength ?? 46)));
  const parsed = parseAutoSplitTextSections(normalized);
  if (parsed.length === 0) return rawLyrics;

  // Text that was split before (the same label over and over, or unlabelled blocks one after another)
  // is joined back into one stream first, so changing the line count always re-flows the whole song.
  const sections: AutoSplitTextSection[] = [];
  for (const section of parsed) {
    const previous = sections[sections.length - 1];
    const sameLabel = previous && ((!previous.label && !section.label) || (previous.label && section.label && previous.label.label === section.label.label));
    if (sameLabel) previous.lines = [...previous.lines, ...section.lines];
    else sections.push({ label: section.label, lines: [...section.lines] });
  }

  const blocks: string[] = [];

  for (const section of sections) {
    const wrappedLines = section.lines.flatMap((line) => wrapLyricLine(tidyLyricLine(line), maxLineLength));
    for (let start = 0; start < wrappedLines.length; start += safeLinesPerSlide) {
      const chunk = wrappedLines.slice(start, start + safeLinesPerSlide);
      if (chunk.length === 0) continue;

      const label = section.label?.label ? `${section.label.label}:` : "";
      blocks.push([label, ...chunk].filter(Boolean).join("\n"));
    }
  }

  const flowed = blocks.join("\n\n") || structured.body;
  // The "Hymn 8" heading stays in the text on its own (it is never put on a slide).
  const result = heading ? `${heading}\n\n${flowed}` : flowed;
  return structured.title ? `[${structured.title}]\n\n${result}` : result;
}

export function getSectionTypeTone(type: Slide["type"]): string {
  switch (type) {
    case "chorus":
      return "chorus";
    case "bridge":
      return "bridge";
    case "tag":
      return "tag";
    case "pre-chorus":
      return "pre-chorus";
    default:
      return "verse";
  }
}

/**
 * Parse raw lyrics into structured worship sections: Verse, Chorus, Bridge,
 * Tag, etc. If a stanza is unlabeled, it becomes the next Verse.
 *
 * Blank lines between lyric blocks act as stanza/slide boundaries.
 * Single newlines inside a block are preserved as line breaks within
 * the same slide.
 */
export function parseWorshipLyricSections(
  rawLyrics: string,
  linesPerSlide: number,
  autoSplit = true,
  continuousLineCount = false,
): LyricSection[] {
  const normalizedLyrics = breakBeforeInlineLabels(splitHymnHeading(extractStructuredTextTitle(rawLyrics).body.trim()).rest).trim();
  if (!normalizedLyrics) return [];

  // Split on one or more blank lines (spaces/tabs allowed between newlines).
  // \n+ covers single blank line, double blank line, etc. — all count as
  // one stanza boundary so extra blank lines don't create empty stanzas.
  const stanzas = normalizedLyrics
    .split(/\n[ \t]*\n+/)
    .map((block) =>
      block
        .split("\n")
        .map((line) => line.trimEnd())
        .join("\n")
        .trim(),
    )
    .filter((block) => block.length > 0);

  const sections: LyricSection[] = [];
  let verseCount = 0;
  let slideCursor = 0;
  let previousSectionWasExplicit = false;

  const pushSection = (baseSection: SectionLabel, content: string) => {
    const cleanLines = content.split("\n").map((l) => l.trimEnd()).filter((l) => l.length > 0);
    if (cleanLines.length === 0) return;
    const previous = continuousLineCount ? sections[sections.length - 1] : undefined;
    if (previous && previous.label === baseSection.label) {
      previous.lines.push(...cleanLines);
      previous.slideCount = autoSplit
        ? Math.max(1, Math.ceil(previous.lines.length / Math.max(1, linesPerSlide)))
        : 1;
      slideCursor = previous.startSlideIndex + previous.slideCount;
      return;
    }
    const slideCount = autoSplit
      ? Math.max(1, Math.ceil(cleanLines.length / Math.max(1, linesPerSlide)))
      : 1;
    const idBase = `${baseSection.shortLabel || baseSection.label}-${sections.length}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    sections.push({
      id: `section-${idBase}`,
      label: baseSection.label,
      shortLabel: baseSection.shortLabel || baseSection.label,
      type: baseSection.type,
      lines: cleanLines,
      startSlideIndex: slideCursor,
      slideCount,
    });
    slideCursor += slideCount;
  };

  for (const stanza of stanzas) {
    const stanzaLines = stanza.split("\n").map((l) => l.trimEnd());
    if (stanzaLines.length === 0 || stanzaLines.every((l) => l.length === 0)) continue;

    let label = parseSectionLabelLine(stanzaLines[0]);
    let lines = stanzaLines;

    if (label) {
      lines = [
        ...(label.rest ? [label.rest] : []),
        ...stanzaLines.slice(1).filter((l) => l.length > 0),
      ];
    } else {
      if (!continuousLineCount || previousSectionWasExplicit || sections.length === 0) {
        verseCount += 1;
      }
      label = {
        section: { label: `Verse ${verseCount}`, shortLabel: `V${verseCount}`, type: "verse" },
        rest: "",
      };
      lines = stanzaLines.filter((l) => l.length > 0);
    }

    const inlineSections: Array<{ section: SectionLabel; lines: string[] }> = [];
    let current = { section: label.section, lines: [] as string[] };

    for (const line of lines) {
      const nextLabel = parseSectionLabelLine(line);
      if (nextLabel && current.lines.length > 0) {
        inlineSections.push(current);
        current = { section: nextLabel.section, lines: nextLabel.rest ? [nextLabel.rest] : [] };
      } else if (nextLabel) {
        current = { section: nextLabel.section, lines: nextLabel.rest ? [nextLabel.rest] : [] };
      } else {
        current.lines.push(line);
      }
    }

    inlineSections.push(current);
    for (const s of inlineSections) {
      pushSection(s.section, s.lines.join("\n"));
    }
    previousSectionWasExplicit = Boolean(parseSectionLabelLine(stanzaLines[0]));
  }

  return sections;
}

export function formatLyricsFromSections(sections: Array<Pick<LyricSection, "label" | "lines">>): string {
  return sections
    .map((section) => {
      const label = toTitleCase(section.label.trim());
      const lines = section.lines.map((line) => line.trimEnd()).filter((l) => l.length > 0);
      return [label ? `${label}:` : "", ...lines].filter(Boolean).join("\n");
    })
    .filter(Boolean)
    .join("\n\n");
}



/**
 * Split raw lyrics into slides based on stanza breaks and lines-per-slide.
 *
 * ── Stanza-first parsing ──
 *  • Blank lines are the primary slide boundaries.
 *  • A single newline keeps two lyric lines inside the same slide.
 *  • Multiple blank lines count as one boundary (no empty slides).
 *  • Visual textarea wrapping is not a newline — only real \n matters.
 *
 * ── Auto-split OFF (identifyChorus = false) ──
 *  • Each stanza becomes exactly one slide.
 *  • linesPerSlide is ignored — the user's stanza breaks are authoritative.
 *
 * ── Auto-split ON (identifyChorus = true) ──
 *  • Each stanza is chunked into slides of at most linesPerSlide lines.
 *  • A stanza is never merged with another stanza, even if both are short.
 *  • Continuation labels (cont) only appear when a single stanza is
 *    genuinely split because it exceeds linesPerSlide.
 *  • The explicit continuousLineCount option lets the dock carry unlabelled
 *    blocks forward and coalesce repeated section labels when the operator
 *    chooses a line count manually.
 */
export interface GenerateSlidesOptions {
  /**
   * When the operator explicitly chooses a line count, carry unlabelled
   * lyric blocks into the same line-count stream instead of treating every
   * blank line as a hard slide boundary.
   */
  continuousLineCount?: boolean;
}

export function generateSlides(
  rawLyrics: string,
  linesPerSlide: number,
  identifyChorus: boolean,
  options: GenerateSlidesOptions = {},
): Slide[] {
  const normalized = breakBeforeInlineLabels(splitHymnHeading(extractStructuredTextTitle(rawLyrics).body.trim()).rest);
  if (!normalized.trim()) return [];

  // 1. Split into stanzas using blank lines as boundaries
  const stanzas = normalized
    .split(/\n[ \t]*\n+/)
    .map((block) =>
      block
        .split("\n")
        .map(tidyLyricLine)
        .join("\n")
        .trim(),
    )
    .filter((block) => block.length > 0);

  if (identifyChorus && options.continuousLineCount) {
    const sections: Array<{
      label: SectionLabel;
      lines: string[];
      explicit: boolean;
    }> = [];
    let verseCount = 0;

    for (const stanza of stanzas) {
      const stanzaLines = stanza
        .split("\n")
        .map((line) => line.trimEnd())
        .filter((line) => line.length > 0);
      if (stanzaLines.length === 0) continue;

      const detectedLabel = parseSectionLabelLine(stanzaLines[0]);
      if (detectedLabel) {
        const contentLines = [
          ...(detectedLabel.rest ? [detectedLabel.rest] : []),
          ...stanzaLines.slice(1),
        ];
        if (contentLines.length > 0) {
          const previous = sections[sections.length - 1];
          if (previous?.explicit && previous.label.label === detectedLabel.section.label) {
            previous.lines.push(...contentLines);
            continue;
          }
          sections.push({
            label: detectedLabel.section,
            lines: contentLines,
            explicit: true,
          });
        }
        continue;
      }

      const previous = sections[sections.length - 1];
      if (!previous || previous.explicit) {
        verseCount += 1;
        sections.push({
          label: { label: `Verse ${verseCount}`, shortLabel: `V${verseCount}`, type: "verse" },
          lines: [],
          explicit: false,
        });
      }
      sections[sections.length - 1].lines.push(...stanzaLines);
    }

    const safeLinesPerSlide = Math.max(1, linesPerSlide || 2);
    const continuousSlides: Slide[] = [];
    let continuousIndex = 0;
    for (const section of sections) {
      for (let start = 0; start < section.lines.length; start += safeLinesPerSlide) {
        const partIndex = Math.floor(start / safeLinesPerSlide);
        continuousSlides.push({
          id: `slide-continuous-${continuousIndex}`,
          label: partIndex === 0 || section.label.custom ? section.label.label : `${section.label.label} (cont)`,
          content: section.lines.slice(start, start + safeLinesPerSlide).join("\n"),
          isContinuation: partIndex > 0,
          type: section.label.type,
        });
        continuousIndex += 1;
      }
    }
    return continuousSlides;
  }

  // 2. For each stanza: detect section label, extract lines, build slides
  let verseCount = 0;
  const resultSlides: Slide[] = [];
  let slideIndex = 0;

  for (const stanza of stanzas) {
    const stanzaLines = stanza
      .split("\n")
      .map((line) => line.trimEnd())
      .filter((line) => line.length > 0);

    if (stanzaLines.length === 0) continue;

    // Detect section label from the first line
    let label: SectionLabel;
    let contentLines: string[];

    const detectedLabel = parseSectionLabelLine(stanzaLines[0]);
    if (detectedLabel) {
      label = detectedLabel.section;
      contentLines = [
        ...(detectedLabel.rest ? [detectedLabel.rest] : []),
        ...stanzaLines.slice(1),
      ];
    } else {
      verseCount += 1;
      label = { label: `Verse ${verseCount}`, shortLabel: `V${verseCount}`, type: "verse" };
      contentLines = stanzaLines;
    }

    if (contentLines.length === 0) continue;

    // 3. Build slide(s) from this stanza
    if (!identifyChorus) {
      // Auto-split OFF: one stanza = one slide
      resultSlides.push({
        id: `slide-${slideIndex}`,
        label: label.label,
        content: contentLines.join("\n"),
        isContinuation: false,
        type: label.type,
      });
      slideIndex++;
    } else {
      // Auto-split ON: chunk by linesPerSlide, never merge stanzas
      const safeLinesPerSlide = Math.max(1, linesPerSlide || 2);
      for (let start = 0; start < contentLines.length; start += safeLinesPerSlide) {
        const partIndex = Math.floor(start / safeLinesPerSlide);
        resultSlides.push({
          id: `slide-auto-${slideIndex}`,
          label: partIndex === 0 || label.custom ? label.label : `${label.label} (cont)`,
          content: contentLines.slice(start, start + safeLinesPerSlide).join("\n"),
          isContinuation: partIndex > 0,
          type: label.type,
        });
        slideIndex++;
      }
    }
  }

  return resultSlides;
}

/**
 * Strips leading verse markers like "Verse 1:", "Verse 1", "[Verse 1]:", "V1:", etc.
 * from slide body text.
 */
export function stripLeadingVerseMarker(text: string): string {
  if (!text) return "";
  return text
    .replace(/^(\s*\[?\s*(?:verse|v)\s*\d+\s*\]?:?\s*[\r\n]*)+/i, "")
    .replace(/^(\s*(?:verse|v)\s*\d+\s*:?\s*)+/i, "")
    .trimStart();
}

/**
 * Calculates drop target index for drag & drop slide reordering.
 */
export function calculateReorderTargetIndex(
  sourceIdx: number,
  hoverIdx: number,
  position: "above" | "below",
  totalLength: number,
): number {
  if (sourceIdx === hoverIdx) return sourceIdx;
  let target = hoverIdx;
  if (position === "above") {
    target = sourceIdx < hoverIdx ? hoverIdx - 1 : hoverIdx;
  } else {
    target = sourceIdx > hoverIdx ? hoverIdx + 1 : hoverIdx;
  }
  return Math.max(0, Math.min(target, totalLength - 1));
}

/**
 * Reorders a list of slide sections and automatically renumbers generic verse
 * headers in sequential order (Verse 1, Verse 2, etc.) while preserving named
 * section headers like Chorus, Bridge, Tag, Pre-Chorus, etc.
 */
export function reorderWorshipSections<T extends { label: string; text: string }>(
  sections: T[],
  sourceIndex: number,
  targetIndex: number,
): T[] {
  if (
    sourceIndex === targetIndex ||
    sourceIndex < 0 ||
    targetIndex < 0 ||
    sourceIndex >= sections.length ||
    targetIndex >= sections.length
  ) {
    return sections;
  }
  const result = [...sections];
  const [removed] = result.splice(sourceIndex, 1);
  result.splice(targetIndex, 0, removed);

  let verseCounter = 0;
  return result.map((section) => {
    const trimmedLabel = section.label.trim();
    const isVerse = !trimmedLabel || /^(?:verse(?:\s*\d+)?|v\d+)$/i.test(trimmedLabel);
    if (isVerse) {
      verseCounter += 1;
      return {
        ...section,
        label: `Verse ${verseCounter}`,
      };
    }
    return section;
  });
}
