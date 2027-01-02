/**
 * adjust.ts — the few changes an operator can make to a ready-made layer theme
 * from the Dock without opening the Theme Editor: text size, reference size and
 * (lower thirds) how high it sits. Stored as plain theme-settings fields so they
 * travel with the theme packet; applied by the overlay just before drawing.
 */
import { hasTokens, isVerseTextPattern } from "./content";
import { headingLayers } from "./heading";
import { DESIGN_HEIGHT, DESIGN_WIDTH, type LayerAnchor, type LayerAnimation, type ThemeLayer, type ThemeLayout } from "./types";

export interface LayoutAdjustSettings {
  /** Verse / lyric / note text size, percent of the theme's own (100 = as designed). */
  layoutTextScale?: number;
  /** Reference / label size, percent. */
  layoutRefScale?: number;
  /** Verse / lyric / note line spacing, percent of the theme's own (100 = as designed). */
  layoutLineHeight?: number;
  /** Show or hide the theme's title (reference / label line). Missing = as the theme is set. */
  layoutShowTitle?: boolean;
  /** Line the heading up with the left, centre or right of the text. Missing = where the theme puts it. */
  layoutHeadingAlign?: LayoutHeadingAlign;
  /** Line up the verse / lyric / note text itself left, centre or right. Missing = as the theme is designed. */
  layoutTextAlign?: LayoutHeadingAlign;
  /** Verse / lyric / note text: bold on or off. Missing = as the theme is designed. */
  layoutBold?: boolean;
  /** Verse / lyric / note text: italic on or off. Missing = as the theme is designed. */
  layoutItalic?: boolean;
  /** Lower thirds: move the whole graphic up (negative) or down, in 1080p pixels. */
  layoutOffsetY?: number;
  /** Full screen: darken the background, percent (0 = as designed). */
  layoutBackdropDarkness?: number;
  /** Background: Colour. The colour hugs the words, line by line, instead of filling the card or screen. */
  layoutBackdropFitText?: boolean;
  /** Background follows the text: extra space around each line of words, percent (0 = as designed). */
  layoutBackdropPadding?: number;
}

export type LayoutHeadingAlign = "left" | "center" | "right";
export const LAYOUT_HEADING_ALIGNS: readonly LayoutHeadingAlign[] = ["left", "center", "right"];

/** Weight used when the operator turns Bold on / off for a theme's verse text. */
export const LAYOUT_BOLD_WEIGHT = 700;
export const LAYOUT_REGULAR_WEIGHT = 400;

export const LAYOUT_SCALE_MIN = 50;
export const LAYOUT_SCALE_MAX = 200;
export const LAYOUT_LINE_MIN = 70;
export const LAYOUT_LINE_MAX = 160;
export const LAYOUT_OFFSET_MIN = -400;
export const LAYOUT_OFFSET_MAX = 120;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function num(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

/** Reads the adjust fields from theme settings / quick settings (missing = as designed). */
export function readLayoutAdjust(source: unknown): Required<Omit<LayoutAdjustSettings, "layoutBackdropDarkness" | "layoutBackdropFitText" | "layoutBackdropPadding" | "layoutShowTitle" | "layoutHeadingAlign" | "layoutTextAlign" | "layoutBold" | "layoutItalic">> {
  const s = (source && typeof source === "object" ? source : {}) as Record<string, unknown>;
  return {
    layoutTextScale: clamp(num(s.layoutTextScale) ?? 100, LAYOUT_SCALE_MIN, LAYOUT_SCALE_MAX),
    layoutRefScale: clamp(num(s.layoutRefScale) ?? 100, LAYOUT_SCALE_MIN, LAYOUT_SCALE_MAX),
    layoutLineHeight: clamp(num(s.layoutLineHeight) ?? 100, LAYOUT_LINE_MIN, LAYOUT_LINE_MAX),
    layoutOffsetY: clamp(num(s.layoutOffsetY) ?? 0, LAYOUT_OFFSET_MIN, LAYOUT_OFFSET_MAX),
  };
}

/** The Dock's Show title switch: true / false when the operator set it, undefined = leave the theme's own setting. */
export function readLayoutShowTitle(source: unknown): boolean | undefined {
  const s = (source && typeof source === "object" ? source : {}) as Record<string, unknown>;
  return typeof s.layoutShowTitle === "boolean" ? s.layoutShowTitle : undefined;
}

/** The Dock's heading alignment: left / center / right when the operator chose, undefined = as the theme is designed. */
export function readLayoutHeadingAlign(source: unknown): LayoutHeadingAlign | undefined {
  const s = (source && typeof source === "object" ? source : {}) as Record<string, unknown>;
  return LAYOUT_HEADING_ALIGNS.includes(s.layoutHeadingAlign as LayoutHeadingAlign) ? (s.layoutHeadingAlign as LayoutHeadingAlign) : undefined;
}

/** The Dock's text alignment for the verse / lyric / note body: undefined = as the theme is designed. */
export function readLayoutTextAlign(source: unknown): LayoutHeadingAlign | undefined {
  const s = (source && typeof source === "object" ? source : {}) as Record<string, unknown>;
  return LAYOUT_HEADING_ALIGNS.includes(s.layoutTextAlign as LayoutHeadingAlign) ? (s.layoutTextAlign as LayoutHeadingAlign) : undefined;
}

/** How the theme itself aligns its verse / lyric / note text (what the buttons show before anything is chosen). */
export function layoutTextAlignOf(layout: ThemeLayout | undefined | null): LayoutHeadingAlign {
  const verse = layout?.layers.find((layer) => layer.type === "text" && hasTokens(layer.content) && isVerseTextPattern(layer.content));
  const align = verse?.style.align;
  return align === "center" || align === "right" ? align : "left";
}

/** Where the theme itself puts its heading (what the alignment buttons show before anything is chosen). */
export function layoutHeadingAlignOf(layout: ThemeLayout | undefined | null): LayoutHeadingAlign {
  if (!layout) return "left";
  const ids = headingLayers(layout).text;
  const label = layout.layers.find((layer) => ids.has(layer.id));
  if (!label) return "left";
  // A label that hugs its words sits where its anchor puts it; a full-width one by its text alignment.
  if (label.style?.hug) return anchorColumn(label.anchor);
  return label.style?.align ?? "left";
}

/** The Dock's Bold / Italic buttons: true / false when the operator chose, undefined = as the theme is designed. */
export function readLayoutTextStyle(source: unknown): { bold?: boolean; italic?: boolean } {
  const s = (source && typeof source === "object" ? source : {}) as Record<string, unknown>;
  return {
    ...(typeof s.layoutBold === "boolean" ? { bold: s.layoutBold } : {}),
    ...(typeof s.layoutItalic === "boolean" ? { italic: s.layoutItalic } : {}),
  };
}

/** How the theme's own verse text is styled (what the Bold / Italic buttons show before anything is chosen). */
export function layoutVerseStyle(layout: ThemeLayout | undefined | null): { bold: boolean; italic: boolean } {
  const verse = layout?.layers.find((layer) => layer.type === "text" && hasTokens(layer.content) && isVerseTextPattern(layer.content));
  return {
    bold: (verse?.style.fontWeight ?? LAYOUT_REGULAR_WEIGHT) >= 600,
    italic: verse?.style.italic === true,
  };
}

/**
 * The text sizes the theme was designed with (set in the app's theme editor), in px on the
 * 1920×1080 canvas: the verse / lyric / note body, and the reference / heading. The Dock's
 * Text size and Reference size are percents of these, so it can show the real size.
 */
export function layoutDesignFontSizes(layout: ThemeLayout | undefined | null): { text?: number; reference?: number } {
  const tokenText = layout?.layers.filter((layer) => layer.type === "text" && hasTokens(layer.content)) ?? [];
  const verse = tokenText.find((layer) => isVerseTextPattern(layer.content));
  const reference = tokenText.find((layer) => !isVerseTextPattern(layer.content));
  const size = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined);
  return { text: size(verse?.style.fontSize), reference: size(reference?.style.fontSize) };
}

/** Only the adjust fields that are set, for merging quick settings into a live theme. */
export function pickLayoutAdjust(source: unknown): LayoutAdjustSettings {
  const s = (source && typeof source === "object" ? source : {}) as Record<string, unknown>;
  const out: LayoutAdjustSettings = {};
  if (num(s.layoutTextScale) !== undefined) out.layoutTextScale = num(s.layoutTextScale);
  if (num(s.layoutRefScale) !== undefined) out.layoutRefScale = num(s.layoutRefScale);
  if (num(s.layoutLineHeight) !== undefined) out.layoutLineHeight = num(s.layoutLineHeight);
  if (typeof s.layoutShowTitle === "boolean") out.layoutShowTitle = s.layoutShowTitle;
  const headingAlign = readLayoutHeadingAlign(s);
  if (headingAlign) out.layoutHeadingAlign = headingAlign;
  const textAlign = readLayoutTextAlign(s);
  if (textAlign) out.layoutTextAlign = textAlign;
  if (typeof s.layoutBold === "boolean") out.layoutBold = s.layoutBold;
  if (typeof s.layoutItalic === "boolean") out.layoutItalic = s.layoutItalic;
  if (num(s.layoutOffsetY) !== undefined) out.layoutOffsetY = num(s.layoutOffsetY);
  if (num(s.layoutBackdropDarkness) !== undefined) out.layoutBackdropDarkness = num(s.layoutBackdropDarkness);
  if (typeof s.layoutBackdropFitText === "boolean") out.layoutBackdropFitText = s.layoutBackdropFitText;
  if (num(s.layoutBackdropPadding) !== undefined) out.layoutBackdropPadding = num(s.layoutBackdropPadding);
  return out;
}

export function isLayoutAdjustDefault(adjust: LayoutAdjustSettings): boolean {
  const a = readLayoutAdjust(adjust);
  return a.layoutTextScale === 100
    && a.layoutRefScale === 100
    && a.layoutLineHeight === 100
    && a.layoutOffsetY === 0
    && readLayoutShowTitle(adjust) === undefined
    && readLayoutHeadingAlign(adjust) === undefined
    && readLayoutTextAlign(adjust) === undefined
    && readLayoutTextStyle(adjust).bold === undefined
    && readLayoutTextStyle(adjust).italic === undefined;
}

// ───────────────────────────── background ─────────────────────────────

export type LayoutBackdropKind = "theme" | "off" | "color" | "image" | "video";

export interface LayoutBackdrop {
  kind: LayoutBackdropKind;
  color: string;
  colorEnd: string;
  angle: number;
  image: string;
  video: string;
  /** 0–1 */
  darkness: number;
  /** Colour only: the colour hugs each line of words instead of filling the card or screen. */
  fitText: boolean;
  /** With fitText: extra space around each line, 0–100 (0 = as designed). */
  padding: number;
}

const FADE: LayerAnimation = { preset: "fade", duration: 350, delay: 0, easing: "linear" };

/**
 * A media URL the OBS browser source can load. The Dock stores Media Library files
 * as /uploads/<file>; file paths are reduced to that, anything else is left as is.
 * Values the overlay replaces with a CSS marker (large data URIs) are not usable here.
 */
export function resolveBackdropMediaUrl(value: unknown): string {
  let v = typeof value === "string" ? value.trim() : "";
  if (!v || v.startsWith("__FROM_")) return "";
  if (/^(?:blob:|https?:\/\/)/i.test(v)) return v;
  if (/^data:(?:image|video)\//i.test(v)) return v;
  if (v.startsWith("/uploads/")) return v;
  if (v.startsWith("uploads/")) return `/${v}`;
  if (/^file:\/\//i.test(v)) {
    try { v = decodeURIComponent(v.replace(/^file:\/\//i, "")); } catch { v = v.replace(/^file:\/\//i, ""); }
  }
  if (v.startsWith("/") && !/^\/(?:Users|home|Volumes|var|private|tmp)\//.test(v)) return v;
  const name = v.split(/[\\/]/).pop()?.trim() || "";
  return name ? `/uploads/${encodeURIComponent(name)}` : "";
}

/**
 * The background the operator picked in the Dock (Background tab), read from the same
 * quick-setting fields the classic themes use, plus the darkness slider.
 * "theme" means: keep the theme's own background.
 */
export function readLayoutBackdrop(source: unknown): LayoutBackdrop {
  const s = (source && typeof source === "object" ? source : {}) as Record<string, unknown>;
  const str = (k: string) => (typeof s[k] === "string" ? (s[k] as string).trim() : "");
  const type = str("backgroundType").toLowerCase();
  // The first usable one: a large picture is sent as a "__FROM_CSS__" marker, and then its file path is the one to use.
  const image = resolveBackdropMediaUrl(str("backgroundImage")) || resolveBackdropMediaUrl(str("backgroundImageFilePath"));
  const video = resolveBackdropMediaUrl(str("backgroundVideo")) || resolveBackdropMediaUrl(str("backgroundVideoFilePath"));
  const color = str("backgroundColor");
  let kind: LayoutBackdropKind = "theme";
  if (type === "off") kind = "off";
  else if (type === "color" && color) kind = "color";
  else if (type === "image" && image) kind = "image";
  else if (type === "video" && video) kind = "video";
  return {
    kind,
    color,
    colorEnd: str("backgroundColorEnd"),
    angle: num(s.bgGradientAngle) ?? 135,
    image,
    video,
    darkness: clamp(num(s.layoutBackdropDarkness) ?? 0, 0, 100) / 100,
    fitText: kind === "color" && s.layoutBackdropFitText === true,
    padding: clamp(num(s.layoutBackdropPadding) ?? 0, 0, 100),
  };
}

export function isLayoutBackdropDefault(b: LayoutBackdrop): boolean {
  return b.kind === "theme" && b.darkness === 0;
}

/** A layer that fills (nearly) the whole canvas and holds no text: the theme's own background. */
function isBackgroundLayer(layer: ThemeLayer): boolean {
  return !layer.hidden
    && !layer.parentId
    && (layer.type === "box" || layer.type === "image")
    && layer.w >= DESIGN_WIDTH * 0.9
    && typeof layer.h === "number"
    && layer.h >= DESIGN_HEIGHT * 0.9;
}

function fullCanvasLayer(id: string, name: string, style: ThemeLayer["style"], type: ThemeLayer["type"] = "box", opacity?: number): ThemeLayer {
  return {
    id,
    name,
    type,
    anchor: "top-left",
    x: 0,
    y: 0,
    w: DESIGN_WIDTH,
    h: DESIGN_HEIGHT,
    ...(opacity !== undefined ? { opacity } : {}),
    style,
    in: FADE,
    out: FADE,
  };
}

/** Full-screen layouts only: swap the theme's background for the Dock's pick and/or darken it. */
function applyBackdrop(layers: ThemeLayer[], b: LayoutBackdrop): ThemeLayer[] {
  if (isLayoutBackdropDefault(b)) return layers;
  const replace = b.kind !== "theme";
  const next = replace ? layers.map((l) => (isBackgroundLayer(l) ? { ...l, hidden: true } : l)) : layers.slice();

  const added: ThemeLayer[] = [];
  if (b.kind === "color") {
    const gradient = b.colorEnd
      ? { type: "linear" as const, angle: b.angle, stops: [{ color: b.color, at: 0 }, { color: b.colorEnd, at: 100 }] }
      : undefined;
    added.push(fullCanvasLayer("mce-backdrop", "Dock background", gradient ? { gradient } : { fill: b.color }));
  } else if (b.kind === "image") {
    added.push(fullCanvasLayer("mce-backdrop", "Dock background", { src: b.image, fit: "cover" }, "image"));
  } else if (b.kind === "video") {
    added.push(fullCanvasLayer("mce-backdrop", "Dock background", { videoSrc: b.video, fit: "cover" }, "image"));
  }
  if (b.darkness > 0 && b.kind !== "off") {
    added.push(fullCanvasLayer("mce-backdrop-dim", "Dock background darkness", { fill: "#000000" }, "box", b.darkness));
  }
  if (added.length === 0) return next;

  // Replaced backgrounds go at the very bottom. With the theme's own background kept,
  // the dimmer sits right above it so the text stays bright.
  let at = 0;
  if (!replace) {
    for (let i = 0; i < layers.length; i++) if (isBackgroundLayer(layers[i])) at = i + 1;
  }
  next.splice(at, 0, ...added);
  return next;
}

/** Black or white words for a plain background colour (white when it is not a plain hex colour). */
function readableOn(color: string): string {
  const m = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(color.trim());
  if (!m) return "#ffffff";
  const hex = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  const [r, g, bl] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (0.299 * r + 0.587 * g + 0.114 * bl) / 255 > 0.62 ? "#111111" : "#ffffff";
}

const REFERENCE_TOKEN_RE = /\{(reference|referenceShort|book|chapter|verses|chapterVerse|translation)\}/g;

/** A label made only of Bible reference pieces, such as {book}, {chapterVerse} or {translation}. */
function isBibleReferencePattern(content: string | undefined): boolean {
  const value = content || "";
  REFERENCE_TOKEN_RE.lastIndex = 0;
  if (!REFERENCE_TOKEN_RE.test(value)) return false;
  return value.replace(REFERENCE_TOKEN_RE, "").replace(/[\s:()·,.\-–—]+/g, "") === "";
}

/**
 * Background: Colour (full screen and lower thirds). A plain coloured background with the words
 * centred on it. Every panel, frame, logo and line of the theme is dropped; for a lower third the
 * theme's own card / bar stays as the coloured strip. The reference lines sit centred above the
 * verse, the verse fills the rest.
 */
function plainColourLayers(layers: ThemeLayer[], format: ThemeLayout["format"], b: LayoutBackdrop): ThemeLayer[] {
  const lower = format === "lower-third";
  const parents = new Set(layers.map((l) => l.parentId).filter(Boolean) as string[]);
  const byId = new Map(layers.map((l) => [l.id, l]));
  const area = (l: ThemeLayer) => l.w * (typeof l.h === "number" ? l.h : 0);
  const cards = layers.filter((l) => !l.hidden && !l.parentId && l.type === "box");
  const holders = cards.filter((l) => parents.has(l.id));
  const pool = holders.length ? holders : cards;
  const card = lower && pool.length ? pool.reduce((a, c) => (area(c) > area(a) ? c : a)) : null;
  const rect: Rect = card ? absoluteRect(card, byId) : { top: 0, left: 0, right: DESIGN_WIDTH, bottom: DESIGN_HEIGHT };
  const pad = lower ? 16 : 120;
  const width = Math.max(200, rect.right - rect.left - (lower ? 80 : 240));
  const cx = Math.round((rect.left + rect.right) / 2);
  const ink = readableOn(b.color);

  const words = layers.filter((l) => !l.hidden && l.type === "text" && hasTokens(l.content));
  const byPlace = (a: ThemeLayer, c: ThemeLayer) => absoluteRect(a, byId).top - absoluteRect(c, byId).top || absoluteRect(a, byId).left - absoluteRect(c, byId).left;
  const allHeadings = words.filter((l) => !isVerseTextPattern(l.content)).sort(byPlace);
  // The Bible reference is one straight line ("MARK 2:13 (KJV)"), not a book, a chapter and a translation stacked.
  const referenceParts = allHeadings.filter((l) => isBibleReferencePattern(l.content));
  const referenceLine = referenceParts.length ? referenceParts.find((l) => l.style.textTransform === "uppercase") ?? referenceParts[0] : null;
  const mergedAway = new Set(referenceParts.filter((l) => l !== referenceLine).map((l) => l.id));
  const headings = allHeadings.filter((l) => !mergedAway.has(l.id));
  const headSize = lower ? 28 : 40;
  const step = Math.round(headSize * 1.5);
  const headIndex = new Map(headings.map((l, i) => [l.id, i]));
  const bodyTop = rect.top + pad + headings.length * step;
  const bodyBottom = rect.bottom - pad;

  return layers.map((l) => {
    if (l.hidden) return l;
    if (l.type !== "text") {
      if (card && l.id === card.id && !b.fitText) {
        const style: ThemeLayer["style"] = { ...l.style, gradient: undefined, src: undefined, videoSrc: undefined, backdropBlur: undefined };
        if (b.colorEnd) style.gradient = { type: "linear" as const, angle: b.angle, stops: [{ color: b.color, at: 0 }, { color: b.colorEnd, at: 100 }] };
        else style.fill = b.color;
        return { ...l, style };
      }
      return { ...l, hidden: true };
    }
    if (!hasTokens(l.content)) return { ...l, hidden: true }; // fixed text such as a logo name
    if (mergedAway.has(l.id)) return { ...l, hidden: true }; // folded into the single reference line
    // The words' own pill / box goes too: it was coloured for the theme's ink, so the new ink could
    // vanish on it (white on a white pill), and it is taller than the row kept for a heading.
    const base: ThemeLayer["style"] = {
      ...l.style,
      align: "center",
      color: ink,
      verseNumberColor: ink,
      fill: undefined,
      gradient: undefined,
      backdropBlur: undefined,
      borderWidth: undefined,
      shadow: undefined,
      clipPath: undefined,
      padding: undefined,
      lineFill: undefined,
      lineFillPadding: undefined,
    };
    // Follow the text: no strip or screen colour, each line carries its own colour capped to the words.
    if (b.fitText) {
      base.lineFill = b.color;
      if (b.padding > 0) base.lineFillPadding = b.padding;
    }
    const idx = headIndex.get(l.id);
    if (idx !== undefined) {
      const isReference = l === referenceLine;
      if (isReference) base.textTransform = referenceParts.some((p) => p.style.textTransform === "uppercase") ? "uppercase" : l.style.textTransform;
      return {
        ...l,
        ...(isReference ? { content: "{reference}" } : {}),
        parentId: undefined,
        anchor: "top-center",
        x: cx,
        y: rect.top + pad + idx * step,
        w: width,
        h: "auto",
        style: { ...base, fontSize: Math.min(l.style.fontSize ?? headSize, headSize), minFontSize: Math.min(l.style.minFontSize ?? headSize, headSize), maxLines: 1, textTransform: l.style.textTransform },
      };
    }
    return {
      ...l,
      parentId: undefined,
      anchor: "center",
      x: cx,
      y: Math.round((bodyTop + bodyBottom) / 2),
      w: width,
      h: Math.max(60, bodyBottom - bodyTop),
      style: { ...base, verticalAlign: "middle" },
    };
  });
}

/**
 * Lower thirds, a picked colour / picture / video: the theme's card or bar is the background, so the
 * pick fills that card (the top-level box that holds the words, else the biggest one). The words,
 * lines and labels stay as the theme drew them.
 */
function applyLowerThirdBackdrop(layers: ThemeLayer[], b: LayoutBackdrop): ThemeLayer[] {
  if (b.kind !== "color" && b.kind !== "image" && b.kind !== "video") return layers;
  const parents = new Set(layers.map((l) => l.parentId).filter(Boolean) as string[]);
  const cards = layers.filter((l) => !l.hidden && !l.parentId && l.type === "box");
  const holders = cards.filter((l) => parents.has(l.id));
  const area = (l: ThemeLayer) => l.w * (typeof l.h === "number" ? l.h : 0);
  const targets = holders.length ? holders : cards.length ? [cards.reduce((a, c) => (area(c) > area(a) ? c : a))] : [];
  if (targets.length === 0) return layers;
  const ids = new Set(targets.map((l) => l.id));
  return layers.map((l) => {
    if (!ids.has(l.id)) return l;
    const style: ThemeLayer["style"] = { ...l.style, gradient: undefined, src: undefined, videoSrc: undefined };
    if (b.kind === "color") {
      if (b.colorEnd) style.gradient = { type: "linear" as const, angle: b.angle, stops: [{ color: b.color, at: 0 }, { color: b.colorEnd, at: 100 }] };
      else style.fill = b.color;
    } else if (b.kind === "image") {
      style.src = b.image;
      style.fit = "cover";
      if (b.darkness > 0) style.dim = Math.round(b.darkness * 100);
    } else {
      style.videoSrc = b.video;
      style.fit = "cover";
      if (b.darkness > 0) style.dim = Math.round(b.darkness * 100);
    }
    return { ...l, style };
  });
}

/**
 * Background: Off (full screen and lower thirds). Only the words are left on a transparent page:
 * every top-level box and picture is hidden (full-screen backgrounds, inset cards, frames, panels,
 * bars, logos), and boxes that hold other layers keep their children but lose their fill, glass,
 * border and shadow.
 */
function stripLayoutBackground(layers: ThemeLayer[]): ThemeLayer[] {
  const byId = new Map(layers.map((l) => [l.id, l]));
  const keptWords = layers.filter((l) => !l.hidden && l.type === "text" && hasTokens(l.content));
  // Boxes that hold words stay (see-through) so the words keep their place; everything else decorative goes.
  const holders = new Set<string>();
  for (const w of keptWords) {
    let p = w.parentId ? byId.get(w.parentId) : undefined;
    for (let i = 0; p && i < 8; i++) {
      holders.add(p.id);
      p = p.parentId ? byId.get(p.parentId) : undefined;
    }
  }
  return layers.map((l) => {
    if (l.hidden) return l;
    if (l.type === "text") return hasTokens(l.content) ? l : { ...l, hidden: true }; // fixed text such as a logo name
    if (!holders.has(l.id)) return { ...l, hidden: true }; // panels, bars, frames, logos, lines, pictures
    return {
      ...l,
      style: {
        ...l.style,
        fill: "transparent",
        gradient: undefined,
        src: undefined,
        videoSrc: undefined,
        backdropBlur: undefined,
        borderWidth: undefined,
        shadow: undefined,
      },
    };
  });
}

interface Rect { top: number; bottom: number; left: number; right: number }

// Percent shift the renderer applies per anchor (mirrors ANCHOR_SHIFT in renderer.ts).
const ANCHOR_SHIFT_Y: Record<string, number> = {
  "top-left": 0, "top-center": 0, "top-right": 0,
  "middle-left": -0.5, center: -0.5, "middle-right": -0.5,
  "bottom-left": -1, "bottom-center": -1, "bottom-right": -1,
};
const ANCHOR_SHIFT_X: Record<string, number> = {
  "top-left": 0, "middle-left": 0, "bottom-left": 0,
  "top-center": -0.5, center: -0.5, "bottom-center": -0.5,
  "top-right": -1, "middle-right": -1, "bottom-right": -1,
};
const SCREEN_MARGIN = 40;
const GROW_GAP = 24;

/** A layer's box on the 1920×1080 canvas. "auto" heights are estimated from the font size. */
function absoluteRect(layer: ThemeLayer, byId: Map<string, ThemeLayer>, depth = 0): Rect {
  const s = layer.style || {};
  const [pt, , pb] = s.padding || [0, 0, 0, 0];
  const h = typeof layer.h === "number"
    ? layer.h
    : (s.fontSize || 40) * (s.lineHeight || 1.3) * (s.maxLines || 1) + pt + pb;
  const left = layer.x + (ANCHOR_SHIFT_X[layer.anchor] ?? 0) * layer.w;
  const top = layer.y + (ANCHOR_SHIFT_Y[layer.anchor] ?? 0) * h;
  const parent = layer.parentId ? byId.get(layer.parentId) : undefined;
  const origin = parent && depth < 8 ? absoluteRect(parent, byId, depth + 1) : { top: 0, left: 0 };
  return { top: origin.top + top, bottom: origin.top + top + h, left: origin.left + left, right: origin.left + left + layer.w };
}

function isInside(inner: Rect, outer: Rect): boolean {
  return inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1 && inner.left >= outer.left - 1 && inner.right <= outer.right + 1;
}

function isAncestor(layer: ThemeLayer, of: ThemeLayer, byId: Map<string, ThemeLayer>): boolean {
  let p = of.parentId ? byId.get(of.parentId) : undefined;
  for (let i = 0; p && i < 8; i++) {
    if (p.id === layer.id) return true;
    p = p.parentId ? byId.get(p.parentId) : undefined;
  }
  return false;
}

/**
 * Bigger text (or line spacing) in a fixed-height verse box only auto-fits back
 * down to the same size. Give the box the extra height instead, taken from the
 * free space above and below it: never past the card it sits in, the screen
 * edge, or another layer (reference, translation, heading boxes, logos).
 */
function growVerseBoxes(layers: ThemeLayer[], factor: number, headingShown = true): ThemeLayer[] {
  if (factor <= 1.001) return layers;
  const visible = layers.filter((l) => !l.hidden);
  const byId = new Map(visible.map((l) => [l.id, l]));
  return layers.map((verse) => {
    if (verse.hidden || verse.type !== "text" || typeof verse.h !== "number" || !isVerseTextPattern(verse.content)) return verse;
    if (verse.rotation) return verse;
    const v = absoluteRect(verse, byId);
    const parent = verse.parentId ? byId.get(verse.parentId) : undefined;

    // The space it may grow in: its parent, else the smallest card drawn around it, else the screen.
    let bound: Rect = { top: SCREEN_MARGIN, bottom: DESIGN_HEIGHT - SCREEN_MARGIN, left: 0, right: DESIGN_WIDTH };
    let container: Rect | null = parent ? absoluteRect(parent, byId) : null;
    const containers = new Set<string>(parent ? [parent.id] : []);
    if (!container) {
      for (const l of visible) {
        if (l.id === verse.id || (l.type !== "box" && l.type !== "image") || isBackgroundLayer(l)) continue;
        const r = absoluteRect(l, byId);
        if (!isInside(v, r)) continue;
        containers.add(l.id);
        if (!container || (r.bottom - r.top) < (container.bottom - container.top)) container = r;
      }
    }
    if (container) {
      const inset = clamp(Math.min(v.top - container.top, container.bottom - v.bottom), 0, GROW_GAP);
      bound = { ...container, top: container.top + inset, bottom: container.bottom - inset };
    }
    let top = Math.min(v.top, bound.top);
    let bottom = Math.max(v.bottom, bound.bottom);

    // Other layers beside it (horizontally overlapping) stop the growth.
    const vMid = (v.top + v.bottom) / 2;
    for (const l of visible) {
      if (l.id === verse.id || containers.has(l.id) || isBackgroundLayer(l) || isAncestor(l, verse, byId) || isAncestor(verse, l, byId)) continue;
      const r = absoluteRect(l, byId);
      if (r.right <= v.left + 1 || r.left >= v.right - 1) continue;
      if (isInside(v, r)) continue;
      const mid = (r.top + r.bottom) / 2;
      if (mid < vMid) {
        const gap = clamp(v.top - r.bottom, 0, GROW_GAP);
        top = Math.max(top, Math.min(v.top, r.bottom + gap));
      } else {
        const gap = clamp(r.top - v.bottom, 0, GROW_GAP);
        bottom = Math.min(bottom, Math.max(v.bottom, r.top - gap));
      }
    }

    const height = v.bottom - v.top;
    // Bigger text in the same width wraps onto more lines too, so it needs about factor² the height;
    // anything less and auto-fit shrinks it straight back and the size buttons seem to do nothing.
    const wanted = Math.round(height * (factor * factor - 1));
    // Grow evenly, then let whichever side still has room take the rest.
    const split = (extra: number, roomUp: number, roomDown: number) => {
      extra = Math.min(extra, roomUp + roomDown);
      let a = Math.min(roomUp, extra / 2);
      const b = Math.min(roomDown, extra - a);
      a = Math.min(roomUp, extra - b);
      return [a, b] as const;
    };
    // First the free space up to the layers around it…
    const [up1, down1] = split(wanted, Math.max(0, v.top - top), Math.max(0, bottom - v.bottom));
    // …then, when the church asked for more than that, past them up to the screen edge. Only a parent
    // card still holds it in, because the card clips whatever is drawn outside it.
    let up2 = 0;
    let down2 = 0;
    if (!parent && wanted - up1 - down1 >= 2) {
      // A showing title / reference still stops it, so the words never run over the heading.
      let spillTop = SCREEN_MARGIN;
      let spillBottom = DESIGN_HEIGHT - SCREEN_MARGIN;
      if (headingShown) {
        for (const l of visible) {
          if (l.id === verse.id || l.type !== "text" || !hasTokens(l.content) || isVerseTextPattern(l.content)) continue;
          const r = absoluteRect(l, byId);
          if (r.right <= v.left + 1 || r.left >= v.right - 1) continue;
          if ((r.top + r.bottom) / 2 < vMid) spillTop = Math.max(spillTop, Math.min(v.top - up1, r.bottom + GROW_GAP));
          else spillBottom = Math.min(spillBottom, Math.max(v.bottom + down1, r.top - GROW_GAP));
        }
      }
      [up2, down2] = split(
        wanted - up1 - down1,
        Math.max(0, v.top - up1 - spillTop),
        Math.max(0, spillBottom - (v.bottom + down1)),
      );
    }
    const up = Math.round(up1 + up2);
    const down = Math.round(down1 + down2);
    if (up + down < 2) return verse;
    const newH = height + up + down;
    const localTop = verse.y + (ANCHOR_SHIFT_Y[verse.anchor] ?? 0) * height - up;
    const y = Math.round(localTop - (ANCHOR_SHIFT_Y[verse.anchor] ?? 0) * newH);
    // A layer without a finite place loses its top/height on screen (the words end up 8px at the top).
    if (!Number.isFinite(y) || !Number.isFinite(newH)) return verse;
    return { ...verse, y, h: newH };
  });
}

// ───────────────────────────── heading alignment ─────────────────────────────

function anchorColumn(anchor: LayerAnchor | undefined): LayoutHeadingAlign {
  const x = ANCHOR_SHIFT_X[anchor ?? "top-left"] ?? 0;
  return x === 0 ? "left" : x === -1 ? "right" : "center";
}

/** The same anchor row (top / middle / bottom) with another column. */
function anchorWithColumn(anchor: LayerAnchor | undefined, column: LayoutHeadingAlign): LayerAnchor {
  const a = anchor ?? "top-left";
  const row = a.startsWith("top") ? "top" : a.startsWith("bottom") ? "bottom" : "middle";
  if (row === "middle") return (column === "center" ? "center" : `middle-${column}`) as LayerAnchor;
  return `${row}-${column}` as LayerAnchor;
}

/** Space kept between a side panel's edge and a heading that is lined up left or right inside it. */
const PANEL_ALIGN_INSET = 48;

/**
 * What the heading lines up against. Normally the verse text. But when the heading sits beside the
 * verse (a left panel with the chapter and book, the verse on the right), centring on the verse
 * would throw it over the words, so it lines up inside its own panel instead.
 */
function headingSpan(
  layers: ThemeLayer[],
  byId: Map<string, ThemeLayer>,
  headingIds: Set<string>,
  verseSpan: { left: number; right: number } | null,
): { left: number; right: number } | null {
  if (!verseSpan) return null;
  const rects = layers.filter((layer) => headingIds.has(layer.id)).map((layer) => absoluteRect(layer, byId));
  if (!rects.length) return verseSpan;
  const left = Math.min(...rects.map((r) => r.left));
  const right = Math.max(...rects.map((r) => r.right));
  const beside = right <= verseSpan.left || left >= verseSpan.right;
  if (!beside) return verseSpan;
  const panels = layers
    .filter((layer) => layer.type === "box" && !layer.hidden && !headingIds.has(layer.id))
    .map((layer) => absoluteRect(layer, byId))
    .filter((r) => r.left <= left && r.right >= right && (r.right <= verseSpan.left || r.left >= verseSpan.right))
    .sort((a, b) => (a.right - a.left) - (b.right - b.left));
  const panel = panels[0];
  return panel ? { left: panel.left + PANEL_ALIGN_INSET, right: panel.right - PANEL_ALIGN_INSET } : { left, right };
}

/**
 * Lines the heading up with the left edge, centre or right edge of the verse / lyric
 * text (or, with no verse text, of the heading's own box). A single label moves on
 * its own; a heading made of several labels moves together so they keep their spacing.
 */
function alignHeading(layers: ThemeLayer[], layout: ThemeLayout, align: LayoutHeadingAlign): ThemeLayer[] {
  const heading = headingLayers({ ...layout, layers });
  const ids = new Set([...heading.text, ...heading.decor]);
  if (!heading.text.size) return layers;
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  // Children of a heading layer follow their parent.
  const movers = layers.filter((layer) => ids.has(layer.id) && !(layer.parentId && ids.has(layer.parentId)));
  const verse = layers.find((layer) => layer.type === "text" && isVerseTextPattern(layer.content) && !layer.hidden);
  const verseSpan = verse ? absoluteRect(verse, byId) : null;
  const span = headingSpan(layers, byId, ids, verseSpan);
  const pick = (left: number, right: number) => (align === "left" ? left : align === "right" ? right : (left + right) / 2);
  const originLeft = (layer: ThemeLayer) => {
    const parent = layer.parentId ? byId.get(layer.parentId) : undefined;
    return parent ? absoluteRect(parent, byId).left : 0;
  };
  const texts = movers.filter((layer) => layer.type === "text");

  if (texts.length > 1) {
    const rects = movers.map((layer) => absoluteRect(layer, byId));
    const left = Math.min(...rects.map((r) => r.left));
    const right = Math.max(...rects.map((r) => r.right));
    // Labels stacked in one column (chapter:verse over book over translation) each line up on their own,
    // so right-aligned words really move; labels side by side keep their spacing and move together.
    const textRects = texts.map((layer) => absoluteRect(layer, byId));
    const stacked = textRects.every((r) => Math.abs(r.left - textRects[0].left) < 1 && Math.abs(r.right - textRects[0].right) < 1);
    if (!stacked) {
      const dx = Math.round(pick(span?.left ?? left, span?.right ?? right) - pick(left, right));
      if (!dx) return layers;
      return layers.map((layer) => (movers.includes(layer) ? { ...layer, x: layer.x + dx } : layer));
    }
  }

  return layers.map((layer) => {
    if (!movers.includes(layer)) return layer;
    const rect = absoluteRect(layer, byId);
    const target = pick(span?.left ?? rect.left, span?.right ?? rect.right);
    const next: ThemeLayer = { ...layer, anchor: anchorWithColumn(layer.anchor, align), x: Math.round(target - originLeft(layer)) };
    if (layer.type === "text") next.style = { ...layer.style, align };
    return next;
  });
}

/** The layout with the operator's size / position / background changes applied (same object when none). */
export function applyLayoutAdjust(layout: ThemeLayout, source: unknown): ThemeLayout {
  const a = readLayoutAdjust(source);
  const offset = layout.format === "lower-third" ? a.layoutOffsetY : 0;
  // "Background follows the text" is a lower-third option; full screen always gets the plain colour.
  const picked = readLayoutBackdrop(source);
  if (layout.format !== "lower-third") picked.fitText = false;
  // "Off" means no background at all, in both formats: only the words, on a transparent page.
  const bgOff = picked.kind === "off";
  const backdrop = layout.format === "fullscreen" && !bgOff && !picked.fitText ? picked : null;
  const backdropChanged = backdrop !== null && !isLayoutBackdropDefault(backdrop);
  // Lower thirds: the card / bar is the background. A colour, picture or video fills it.
  const ltBackdrop = layout.format === "lower-third" ? picked : null;
  const ltFill = ltBackdrop !== null && (ltBackdrop.kind === "color" || ltBackdrop.kind === "image" || ltBackdrop.kind === "video");
  const showTitle = readLayoutShowTitle(source);
  // Switch on = the theme's default (heading shown); switch off = hidden.
  const nextShowHeading = showTitle === undefined ? layout.showHeading : showTitle ? undefined : false;
  const titleChanged = nextShowHeading !== layout.showHeading;
  const textStyle = readLayoutTextStyle(source);
  const styleChanged = textStyle.bold !== undefined || textStyle.italic !== undefined;
  const headingAlign = readLayoutHeadingAlign(source);
  const textAlign = readLayoutTextAlign(source);
  if (a.layoutTextScale === 100 && a.layoutRefScale === 100 && a.layoutLineHeight === 100 && offset === 0 && !backdropChanged && !bgOff && !ltFill && picked.kind !== "color" && !titleChanged && !styleChanged && !headingAlign && !textAlign) return layout;
  const textK = a.layoutTextScale / 100;
  const refK = a.layoutRefScale / 100;
  const lineK = a.layoutLineHeight / 100;
  const layers = layout.layers.map((layer) => {
    let next = layer;
    if (layer.type === "text" && hasTokens(layer.content)) {
      const isVerse = isVerseTextPattern(layer.content);
      const k = isVerse ? textK : refK;
      // Line spacing only matters for the verse / lyric / note body (the renderer's default is 1.3).
      const lk = isVerse ? lineK : 1;
      const styled = isVerse && styleChanged;
      const aligned = isVerse && textAlign !== undefined && layer.style.align !== textAlign;
      if (k !== 1 || lk !== 1 || styled || aligned) {
        const style = { ...layer.style };
        if (aligned) style.align = textAlign;
        if (styled) {
          if (textStyle.bold !== undefined) style.fontWeight = textStyle.bold ? Math.max(LAYOUT_BOLD_WEIGHT, style.fontWeight ?? 0) : LAYOUT_REGULAR_WEIGHT;
          if (textStyle.italic !== undefined) style.italic = textStyle.italic;
        }
        if (k !== 1) {
          if (typeof style.fontSize === "number") style.fontSize = Math.round(style.fontSize * k);
          if (typeof style.minFontSize === "number") style.minFontSize = Math.round(style.minFontSize * k);
          // A line cap would shrink bigger verse text back to the old size, so it grows with the text.
          if (isVerse && k > 1 && typeof style.maxLines === "number") style.maxLines = Math.ceil(style.maxLines * k);
        }
        if (lk !== 1) style.lineHeight = Math.round((style.lineHeight || 1.3) * lk * 100) / 100;
        next = { ...next, style };
      }
    }
    if (offset && !layer.parentId) next = { ...next, y: layer.y + offset };
    return next;
  });
  // Full screen, a picked colour: the colour is the whole background, so the theme's own
  // panels, cards and frames go too (only the words stay), just like Off.
  const stripped = bgOff
    ? stripLayoutBackground(layers)
    : picked.kind === "color"
      ? plainColourLayers(layers, layout.format, picked)
      : ltFill && ltBackdrop ? applyLowerThirdBackdrop(layers, ltBackdrop) : layers;
  const grown = growVerseBoxes(stripped, textK * lineK, nextShowHeading !== false);
  const aligned = headingAlign ? alignHeading(grown, layout, headingAlign) : grown;
  const finalLayers = backdropChanged && backdrop ? applyBackdrop(aligned, backdrop) : aligned;
  const out: ThemeLayout = { ...layout, layers: finalLayers };
  if (titleChanged) {
    if (nextShowHeading === undefined) delete out.showHeading;
    else out.showHeading = nextShowHeading;
  }
  return out;
}
