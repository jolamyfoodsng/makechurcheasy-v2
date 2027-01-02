/**
 * screenWords.ts — how words are drawn on a Multi-View screen. Shared by the app's preview and the
 * page OBS shows, so the two cannot drift apart. Keep it free of React and app imports.
 */

import type { TextAlign, WordLook } from "./screenModel";

const FALLBACK = '"Charis SIL", "Noto Sans", sans-serif';
const FONTS = {
  app: `-apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", system-ui, ${FALLBACK}`,
  montserrat: `Montserrat, ${FALLBACK}`,
  anton: `Anton, Impact, ${FALLBACK}`,
  inter: `Inter, ${FALLBACK}`,
  worksans: `"Work Sans", ${FALLBACK}`,
  oswald: `Oswald, ${FALLBACK}`,
  bebas: `"Bebas Neue", ${FALLBACK}`,
  barlow: `"Barlow Condensed", ${FALLBACK}`,
  playfair: `"Playfair Display", "Charis SIL", serif`,
  cinzel: `Cinzel, "Charis SIL", serif`,
  garamond: `"EB Garamond", "Charis SIL", serif`,
  dancing: `"Dancing Script", ${FALLBACK}`,
  vibes: `"Great Vibes", ${FALLBACK}`,
};

export type WordsItem = WordLook & { size: number; align: TextAlign; color: string };

export const wordFont = (item: WordsItem) => FONTS[item.font ?? "app"] ?? FONTS.app;

export function wordsClass(item: WordsItem): string {
  return `mvs-words mvs-words--${item.align}${item.top ? " mvs-words--top" : ""}`;
}

/** CSS property names are camelCase, which both React and `element.style` take. */
export function wordsStyle(item: WordsItem, weight: number) {
  const { stretch = 100, lineHeight = 1.25, upper, italic, spacing, rotate } = item;
  // Narrow words are drawn from the left edge, but always turn around the middle of their box.
  const turn = rotate ? `translate(${stretch / 2}%, 50%) rotate(${rotate}deg) translate(${-stretch / 2}%, -50%) ` : "";
  return {
    color: item.color, fontFamily: wordFont(item), fontWeight: String(weight), lineHeight: String(lineHeight),
    textTransform: upper ? "uppercase" as const : "none" as const,
    fontStyle: italic ? "italic" : "normal", letterSpacing: spacing ? `${spacing}px` : "normal",
    ...(stretch === 100 && !turn ? {} : { width: `${10000 / stretch}%`, transform: `${turn}scaleX(${stretch / 100})`, transformOrigin: "0 0" }),
  };
}

export interface WordPart { text: string; color?: string; strong?: boolean }

/** Splits out words written *between stars* (or *[#color]with their own colour*), as every overlay does. */
export function wordParts(line: string, highlight?: string): WordPart[] {
  const parts: WordPart[] = [];
  const mark = /\*(?=\S)(?:\[(#[0-9a-fA-F]{3,8})\])?([^*\n]*?\S)\*/g;
  let from = 0;
  for (let match = mark.exec(line); match; match = mark.exec(line)) {
    if (match.index > from) parts.push({ text: line.slice(from, match.index) });
    parts.push({ text: match[2], color: match[1] ?? highlight, strong: true });
    from = match.index + match[0].length;
  }
  if (from < line.length) parts.push({ text: line.slice(from) });
  return parts;
}

/** Words no bigger than asked for, made smaller only when they do not fit their box. */
export function fitWords(box: HTMLElement, { size, autoFit, minSize }: Pick<WordsItem, "size" | "autoFit" | "minSize">): void {
  const least = Math.min(size, minSize ?? 14);
  let next = size;
  box.style.fontSize = `${next}px`;
  while (autoFit !== false && next > least && (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1)) {
    next = Math.max(least, next * 0.94);
    box.style.fontSize = `${next}px`;
  }
}

/** How wide the widest number is, in em. Every number of a countdown gets this much room, so it does not shake. */
export function digitWidth(item: WordsItem, weight: number): number {
  const brush = document.createElement("canvas").getContext?.("2d");
  if (!brush) return 0;
  brush.font = `${item.italic ? "italic " : ""}${weight} 100px ${wordFont(item)}`;
  return Math.max(...Array.from("0123456789", (digit) => brush.measureText(digit).width)) / 100;
}

/** Lyrics cut into parts of at most `maxLines` lines, for a screen that shows only a few at a time. */
export function lyricParts(text: string, maxLines = 0): string[] {
  const lines = text.split("\n").filter((line) => line.trim());
  if (maxLines < 1 || lines.length <= maxLines) return [text];
  const parts: string[] = [];
  for (let at = 0; at < lines.length; at += maxLines) parts.push(lines.slice(at, at + maxLines).join("\n"));
  return parts;
}

export const splitsLyrics = (item: { field: string; maxLines?: number; overflow?: string }) =>
  item.field === "worship-lyrics" && Boolean(item.maxLines) && item.overflow !== "shrink";
