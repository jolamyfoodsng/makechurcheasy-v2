/**
 * overtime.ts — how a countdown design looks below zero: red digits, a full red bar and an
 * OVERTIME label over the time. It works on any layer design and returns plain layout data, so the
 * Dock preview and the real output draw exactly the same thing.
 *
 * timeUpLayout() is the other look: big blinking words in the middle with the overtime under them.
 *
 * Apply it after layoutAtTextSize(). The colours are literal because this is output, not app UI.
 */
import type { LayerStyle, ThemeLayer, ThemeLayout } from "../themes/layout/types";
import { boxOf, isBackdrop, isTime, scaleAround, type Rect } from "./textSize";
import { NONE } from "./layouts/dsl";

export const DEFAULT_OVERTIME_LABEL = "OVERTIME";
export const DEFAULT_TIME_UP_LABEL = "TIME'S UP";

/** Brightest first; the first one that can be read on the design's own background is used. */
const REDS = ["#ff4d4d", "#c81e1e", "#7f1212"];
const LABEL_FILL = "#3d0c0f";
const LABEL_TEXT = "#ff5c5c";
const LABEL_H = 136;
const GAP = 34;
const EDGE = 28;
/** Room for the minus in front of designs that draw minutes and seconds apart. */
const SIGN_ROOM = 110;

type Rgb = [number, number, number];

function parseColor(css: string | undefined): Rgb | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(css?.trim() ?? "")?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
  }
  const parts = /^rgba?\(([^)]+)\)$/i.exec(css?.trim() ?? "")?.[1].split(/[\s,/]+/).map(Number);
  if (!parts || parts.length < 3 || parts.some(Number.isNaN) || (parts[3] ?? 1) < 0.6) return null;
  return parts.slice(0, 3) as Rgb;
}

function surfaceColor(style: LayerStyle): Rgb | null {
  const stops = style.gradient?.stops.map((s) => parseColor(s.color)).filter((c): c is Rgb => !!c) ?? [];
  if (stops.length) return [0, 1, 2].map((i) => stops.reduce((sum, c) => sum + c[i], 0) / stops.length) as Rgb;
  return parseColor(style.fill);
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The colour the digits sit on: the last filled box drawn behind them. */
function colorBehind(layers: ThemeLayer[], cx: number, cy: number): Rgb | null {
  let found: Rgb | null = null;
  for (const l of layers) {
    if (l.type !== "box" || l.hidden || l.parentId || (l.opacity ?? 1) < 0.6) continue;
    const b = boxOf(l);
    // A thin split line or a bar behind the digits is not their background.
    if (b.left > cx || b.right < cx || b.top > cy || b.bottom < cy || b.bottom - b.top < 60) continue;
    found = surfaceColor(l.style) ?? found;
  }
  return found;
}

function redOn(background: Rgb | null): string {
  if (!background) return REDS[0];
  return REDS.find((red) => contrast(parseColor(red)!, background) >= 3) ?? REDS[REDS.length - 1];
}

/** The digits themselves: a line of text is taller than what is drawn in it. */
function glyphBox(l: ThemeLayer): Rect {
  const b = boxOf(l);
  if (l.style.segment || !l.style.fontSize) return b;
  const half = Math.min((b.bottom - b.top) / 2, l.style.fontSize * 0.37);
  const mid = (b.top + b.bottom) / 2;
  return { ...b, top: mid - half, bottom: mid + half };
}

const overlaps = (a: Rect, b: Rect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** The card a pair of digits sits on, in designs that draw hours, minutes and seconds apart. */
const cardOf = (layers: ThemeLayer[], digits: Rect) =>
  layers.find((l) => l.type === "box" && !isBackdrop(l) && !l.parentId && !l.hidden && overlaps(boxOf(l), digits) && boxOf(l).right - boxOf(l).left < 600);

/** Where the first pair of digits (or its card) starts. */
function leftOf(layers: ThemeLayer[], first: ThemeLayer): number {
  const card = cardOf(layers, glyphBox(first));
  return Math.min(boxOf(first).left, card ? boxOf(card).left : Infinity);
}

const firstOf = (times: ThemeLayer[]) => times.reduce((a, b) => (boxOf(a).left <= boxOf(b).left ? a : b));

/** Large split designs reach both screen edges: make them a little smaller, so the minus fits. */
function withSignRoom(layout: ThemeLayout): ThemeLayout {
  const times = layout.layers.filter((l) => isTime(l) && !l.hidden && !l.parentId);
  if (times.length < 2) return layout;
  const left = leftOf(layout.layers, firstOf(times));
  const need = SIGN_ROOM + EDGE + 2;
  if (left >= need) return layout;
  const right = Math.max(...times.map((l) => boxOf(l).right));
  return { ...layout, layers: scaleAround(layout.layers, (right - need) / (right - left), right, 540) };
}

function build(design: ThemeLayout, label: string): ThemeLayout {
  const layout = withSignRoom(design);
  const times = layout.layers.filter((l) => isTime(l) && !l.hidden && !l.parentId);
  const boxes = times.map((l) => {
    const digits = glyphBox(l);
    // Flip cards: the label goes above the card, not on it.
    const card = times.length > 1 ? cardOf(layout.layers, digits) : undefined;
    return card ? { ...digits, top: Math.min(digits.top, boxOf(card).top) } : digits;
  });
  const area: Rect = boxes.length
    ? {
      left: Math.min(...boxes.map((b) => b.left)),
      right: Math.max(...boxes.map((b) => b.right)),
      top: Math.min(...boxes.map((b) => b.top)),
      bottom: Math.max(...boxes.map((b) => b.bottom)),
    }
    : { left: 460, right: 1460, top: 400, bottom: 680 };
  const cx = (area.left + area.right) / 2;
  const red = redOn(colorBehind(layout.layers, times[0]?.x ?? cx, (area.top + area.bottom) / 2));

  const labelW = Math.min(1200, 90 + [...label].length * 64);
  const labelTop = Math.max(EDGE, area.top - GAP - LABEL_H);
  const labelBox: Rect = { left: cx - labelW / 2, right: cx + labelW / 2, top: labelTop, bottom: labelTop + LABEL_H };
  // Digits that already reach the top of the screen get a little smaller to make room.
  const single = times.length === 1 && times[0].h !== "auto" && times[0].anchor === "center" ? times[0] : null;
  const digitsTop = Math.max(area.top, labelBox.bottom + 20);
  const shrink = single && digitsTop > area.top ? (area.bottom - digitsTop) / (area.bottom - area.top) : 1;

  const layers = layout.layers.map((l): ThemeLayer => {
    if (isTime(l) || (l.type === "text" && /^[\s:.]+$/.test(l.content ?? ""))) {
      const style: LayerStyle = { ...l.style, color: red, warn: undefined };
      if (style.segment) style.segment = { ...style.segment, offColor: red };
      // The minus makes the line longer: keep it clear of the box edge, where slanted digits get cut off.
      if (times.length === 1 && !style.segment && !style.padding) style.padding = [0, 88, 0, 44];
      let next: ThemeLayer = { ...l, style };
      // Split designs (minutes and seconds apart) get their own minus sign below.
      if (times.length > 1) next.content = l.content?.replace("{sign}", "");
      else if (isTime(l) && !l.content?.includes("{sign}")) next.content = `{sign}${l.content}`;
      if (l === single && shrink < 1) {
        next = {
          ...next,
          y: (digitsTop + area.bottom) / 2,
          h: (l.h as number) * shrink,
          style: { ...style, ...(style.fontSize ? { fontSize: style.fontSize * shrink } : {}) },
        };
      }
      return next;
    }
    if (l.style.progress === "elapsed" || l.style.progress === "remaining") {
      return { ...l, style: { ...l.style, progress: "elapsed", warn: undefined, gradient: undefined, fill: red } };
    }
    // The label takes the place of a title that sits where it goes.
    if (l.type === "text" && !l.parentId && !isBackdrop(l) && overlaps(boxOf(l), labelBox)) return { ...l, hidden: true };
    return l;
  });

  if (times.length > 1) {
    const first = firstOf(times);
    const left = leftOf(layout.layers, first);
    layers.push({
      id: "mce-overtime-sign", name: "Minus", type: "box", anchor: "center",
      x: left - SIGN_ROOM / 2 - 8, y: first.y, w: 70, h: 22,
      style: { fill: redOn(colorBehind(layout.layers, left - SIGN_ROOM / 2, first.y)) }, in: NONE, out: NONE,
    });
  }

  const place = { anchor: "center" as const, x: cx, y: labelTop + LABEL_H / 2, w: labelW, h: LABEL_H, in: NONE, out: NONE };
  layers.push(
    { id: "mce-overtime-box", name: "Overtime box", type: "box", ...place, style: { fill: LABEL_FILL, radius: 16 } },
    {
      id: "mce-overtime-label", name: "Overtime label", type: "text", content: label, ...place,
      style: { fontFamily: "Inter", fontWeight: 800, fontSize: 92, letterSpacing: 4, color: LABEL_TEXT, align: "center", verticalAlign: "middle", nowrap: true },
    },
  );
  return { ...layout, layers };
}

const cache = new WeakMap<ThemeLayout, { label: string; result: ThemeLayout }>();

/** The design as it looks in overtime. */
export function overtimeLayout(layout: ThemeLayout, label = DEFAULT_OVERTIME_LABEL): ThemeLayout {
  const hit = cache.get(layout);
  if (hit?.label === label) return hit.result;
  const result = build(layout, label);
  cache.set(layout, { label, result });
  return result;
}

// ── Time up ────────────────────────────────────────────────────────────────

const STAGE: Rect = { left: 0, top: 0, right: 1920, bottom: 1080 };
/** Rings and ticks are used up at 00:00, so only plain cards, frames and circles hold the words. */
const isFrame = (l: ThemeLayer, cx: number, cy: number) => {
  if (l.type !== "box" || l.parentId || isBackdrop(l) || l.style.dial || l.style.progress || l.w < 600) return false;
  const b = boxOf(l);
  return b.left < cx && b.right > cx && b.top < cy && b.bottom > cy && b.bottom - b.top >= 360;
};
/** Soft see-through shapes that belong to the background. */
const isSoftShape = (l: ThemeLayer) => l.type === "box" && !l.style.dial && !l.style.progress && !l.style.gradient && !l.style.borderWidth && !!l.style.fill && !parseColor(l.style.fill);

function buildTimeUp(layout: ThemeLayout, label: string): ThemeLayout {
  const visible = layout.layers.filter((l) => !l.hidden);
  const time = visible.find((l) => isTime(l) && !l.parentId);
  const cx0 = time && visible.filter(isTime).length === 1 ? (boxOf(time).left + boxOf(time).right) / 2 : 960;
  const frames = visible.filter((l) => isFrame(l, cx0, 540));
  const frame = [...frames].sort((a, b) => a.w - b.w)[0];
  const area = frame ? boxOf(frame) : STAGE;
  const width = area.right - area.left;
  const height = area.bottom - area.top;
  const round = !!frame && (frame.style.radius ?? 0) >= width / 2;
  const cx = (area.left + area.right) / 2;
  const cy = (area.top + area.bottom) / 2;

  // The design's own lettering. Segment digits cannot spell words: its other text lends them a font.
  const segment = time?.style.segment;
  const words = segment || !time ? visible.find((l) => l.type === "text" && l.style.fontFamily) : time;
  const w = width * (frame ? 0.84 : 0.9);
  const size = Math.min(height * (round ? 0.26 : 0.4), w / (Math.max(4, [...label].length) * 0.62));
  const labelH = size * 1.2;
  // Long wording gets smaller; the time under it stays easy to read.
  const countH = Math.max(size * 0.78, height * 0.17);
  const gap = Math.min(40, height * 0.035);
  const top = cy - (labelH + gap + countH) / 2;
  const block: Rect = { left: cx - w / 2, right: cx + w / 2, top, bottom: top + labelH + gap + countH };
  const red = redOn(colorBehind(layout.layers, cx, cy));
  const tilt = time?.rotation ?? 0;
  const at = (y: number, h: number) => ({
    anchor: "center" as const, x: cx - Math.sin((tilt * Math.PI) / 180) * (y - cy), y, w, h, rotation: tilt, opacity: time?.opacity, in: NONE, out: NONE,
  });
  const lettering: LayerStyle = {
    fontFamily: words?.style.fontFamily ?? "Inter", fontWeight: segment ? 800 : words?.style.fontWeight ?? 800, roughen: words?.style.roughen,
    // Slanted lettering leans out of its line, where it would be cut off.
    padding: [0, size * 0.12, 0, size * 0.12],
    color: red, lineHeight: 1, align: "center", verticalAlign: "middle", nowrap: true,
  };

  // An empty track without its bar means nothing.
  const isTrack = (l: ThemeLayer) => layout.layers.some((c) => c.parentId === l.id && c.style.progress);
  const kept = layout.layers.filter((l) => isBackdrop(l) || frames.includes(l) || isSoftShape(l)
    || ((l.type === "box" || l.type === "image") && !l.hidden && !l.parentId && !l.style.dial && !l.style.progress && !isTrack(l) && !overlaps(boxOf(l), block)));
  return {
    ...layout,
    layers: [
      ...kept,
      { id: "mce-time-up", name: "Time up", type: "text", content: label, ...at(top + labelH / 2, labelH), style: { ...lettering, fontSize: size, minFontSize: 24, blink: true } },
      {
        id: "mce-time-up-count", name: "Overtime", type: "text", content: "{sign}{tm}", ...at(top + labelH + gap + countH / 2, countH),
        style: segment ? { color: red, segment: { ...segment, offOpacity: 0 } } : { ...lettering, fontSize: countH * 0.86, minFontSize: 24 },
      },
    ],
  };
}

const timeUpCache = new WeakMap<ThemeLayout, { label: string; result: ThemeLayout }>();

/** The design from 00:00 on with "Time up" chosen: the words blink, the overtime counts under them. */
export function timeUpLayout(layout: ThemeLayout, label = DEFAULT_TIME_UP_LABEL): ThemeLayout {
  const hit = timeUpCache.get(layout);
  if (hit?.label === label) return hit.result;
  const result = buildTimeUp(layout, label);
  timeUpCache.set(layout, { label, result });
  return result;
}
