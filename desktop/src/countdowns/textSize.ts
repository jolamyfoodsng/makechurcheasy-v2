/**
 * textSize.ts — the "Text size" choice on a countdown (Normal / Large / Extra large).
 *
 * A layer design is enlarged as one piece until it reaches the screen edges. If that is not enough
 * (a ring or a frame that already fills the screen), the digits grow into the free space around
 * them and a ring gets bigger and thinner. Nothing leaves the screen, and the layout stays plain
 * data, so the preview and the output draw exactly the same thing.
 */
import type { LayerStyle, ThemeLayer, ThemeLayout } from "../themes/layout/types";
import type { CountdownTextSize } from "./types";

export const COUNTDOWN_TEXT_SIZES: CountdownTextSize[] = ["normal", "large", "xlarge"];

/** How much bigger the text aims to be. */
export const TEXT_SIZE_SCALE: Record<CountdownTextSize, number> = { normal: 1, large: 1.25, xlarge: 1.5 };

export function isCountdownTextSize(value: unknown): value is CountdownTextSize {
  return typeof value === "string" && (COUNTDOWN_TEXT_SIZES as string[]).includes(value);
}

const W = 1920;
const H = 1080;
const MARGIN_X = 30;
const MARGIN_Y = 36;
/** Space kept between the digits (or a ring) and the words above and below. */
const GAP = 16;

/** Tokens that show the running time. */
const TIME_TOKEN = /\{(time|tm|tmm|ts|mt|mm|ss|hh|dd|fmt|fss|ff)\}/;

export interface Rect { left: number; top: number; right: number; bottom: number }

export const isTime = (l: ThemeLayer) => l.type === "text" && TIME_TOKEN.test(l.content ?? "");
export const isBackdrop = (l: ThemeLayer) => l.type !== "text" && !l.parentId && l.w >= W * 0.95 && l.h !== "auto" && l.h >= H * 0.95;
const heightOf = (l: ThemeLayer) => (l.h === "auto" ? (l.style.fontSize ?? 40) * (l.style.lineHeight ?? 1.3) : l.h);

export function boxOf(l: ThemeLayer): Rect {
  const h = heightOf(l);
  const left = l.anchor.endsWith("left") ? l.x : l.anchor.endsWith("right") ? l.x - l.w : l.x - l.w / 2;
  const top = l.anchor.startsWith("top") ? l.y : l.anchor.startsWith("bottom") ? l.y - h : l.y - h / 2;
  return { left, top, right: left + l.w, bottom: top + h };
}

/** The part of a layer that can really be seen: one-line text is shorter than its box. */
export function visibleBox(l: ThemeLayer): Rect {
  const r = boxOf(l);
  if (l.type !== "text" || l.style.segment || !l.style.nowrap || !l.style.fontSize) return r;
  const h = Math.min(r.bottom - r.top, l.style.fontSize);
  const mid = (r.top + r.bottom) / 2;
  return { ...r, top: mid - h / 2, bottom: mid + h / 2 };
}

/** A one-line text in the middle of the screen has a wide empty box; it can be narrowed instead of holding the design back. */
const canNarrow = (l: ThemeLayer) => l.type === "text" && !l.parentId && l.style.nowrap === true && l.anchor === "center" && Math.abs(l.x - W / 2) < 2;

const scalePx = (css: string | undefined, k: number) =>
  css?.replace(/(-?\d*\.?\d+)px/g, (_, n: string) => `${+(Number(n) * k).toFixed(2)}px`);

function scaleStyle(s: LayerStyle, k: number): LayerStyle {
  const out: LayerStyle = { ...s };
  for (const key of ["fontSize", "minFontSize", "letterSpacing", "radius", "borderWidth"] as const) {
    const v = s[key];
    if (typeof v === "number") out[key] = v * k;
  }
  if (s.padding) out.padding = s.padding.map((v) => v * k) as LayerStyle["padding"];
  if (s.shadow) out.shadow = scalePx(s.shadow, k);
  if (s.textShadow) out.textShadow = scalePx(s.textShadow, k);
  if (s.stripes) out.stripes = { on: s.stripes.on * k, off: s.stripes.off * k };
  if (s.segment?.glow) out.segment = { ...s.segment, glow: s.segment.glow * k };
  return out;
}

/** Resizes everything except the backdrop as one piece, around a point that stays where it is. */
export function scaleAround(layers: ThemeLayer[], k: number, cx: number, cy: number): ThemeLayer[] {
  return layers.map((l) => isBackdrop(l) ? l : {
    ...l,
    x: l.parentId ? l.x * k : (l.x - cx) * k + cx,
    y: l.parentId ? l.y * k : (l.y - cy) * k + cy,
    w: l.w * k,
    h: l.h === "auto" ? "auto" : l.h * k,
    style: scaleStyle(l.style, k),
  });
}

/** Enlarges everything except the backdrop as one piece. Returns how far it could go. */
function zoomTogether(layers: ThemeLayer[], wanted: number): { layers: ThemeLayer[]; zoom: number } {
  const front = layers.filter((l) => !isBackdrop(l) && !l.parentId && !l.hidden);
  if (!front.length) return { layers, zoom: 1 };
  const boxes = front.map(visibleBox);
  const top = Math.min(...boxes.map((b) => b.top));
  const bottom = Math.max(...boxes.map((b) => b.bottom));
  const wide = front.filter((l) => !canNarrow(l)).map(boxOf);
  const left = wide.length ? Math.min(...wide.map((b) => b.left)) : W / 2;
  const right = wide.length ? Math.max(...wide.map((b) => b.right)) : W / 2;
  const zoom = Math.max(1, Math.min(
    wanted,
    (H - MARGIN_Y * 2) / Math.max(1, bottom - top),
    (W - MARGIN_X * 2) / Math.max(1, right - left),
  ));
  if (zoom <= 1.001) return { layers, zoom: 1 };

  // Grow from the middle of the screen, then slide back in if one side would go over the edge.
  const shift = (lo: number, hi: number, size: number, margin: number) => {
    const a = (lo - size / 2) * zoom + size / 2;
    const b = (hi - size / 2) * zoom + size / 2;
    return a < margin ? margin - a : b > size - margin ? size - margin - b : 0;
  };
  const dx = wide.length ? shift(left, right, W, MARGIN_X) : 0;
  const dy = shift(top, bottom, H, MARGIN_Y);

  return {
    zoom,
    layers: layers.map((l) => {
      if (isBackdrop(l)) return l;
      const next: ThemeLayer = {
        ...l,
        x: l.parentId ? l.x * zoom : (l.x - W / 2) * zoom + W / 2 + dx,
        y: l.parentId ? l.y * zoom : (l.y - H / 2) * zoom + H / 2 + dy,
        w: l.w * zoom,
        h: l.h === "auto" ? "auto" : l.h * zoom,
        style: scaleStyle(l.style, zoom),
      };
      if (canNarrow(l)) next.w = Math.min(next.w, W - MARGIN_X * 2 - Math.abs(next.x - W / 2) * 2);
      return next;
    }),
  };
}

/** Lets a single big timer grow into the space around it. */
function growTimer(layers: ThemeLayer[], wanted: number): ThemeLayer[] {
  const timers = layers.filter((l) => isTime(l) && !l.hidden);
  if (timers.length !== 1 || timers[0].parentId || timers[0].h === "auto" || timers[0].anchor !== "center") return layers;
  const timer = timers[0];
  const { x: cx, y: cy } = timer;
  const own = boxOf(timer);

  const dial = layers.find((l) => l.style.dial && Math.abs(l.x - cx) < 4 && Math.abs(l.y - cy) < 4);
  // Half the height that is free before the next thing above or below (words, a bar, the screen edge).
  let half = Math.min(cy, H - cy) - MARGIN_Y;
  for (const l of layers) {
    if (l === timer || l === dial || l.parentId || l.hidden || isBackdrop(l)) continue;
    const b = visibleBox(l);
    if (b.right <= own.left || b.left >= own.right) continue;
    if (b.bottom <= cy) half = Math.min(half, cy - b.bottom - GAP);
    else if (b.top >= cy) half = Math.min(half, b.top - cy - GAP);
  }

  if (dial?.style.dial) {
    const style = dial.style.dial;
    const depth = style.kind === "ring" ? style.thickness ?? 19 : style.length ?? 19;
    const bigger = Math.max(1, Math.min(wanted, (half * 2) / dial.w));
    const depthKept = Math.max(0.45, 1 - (wanted / bigger - 1) * 1.6);
    const inner = (100 - depth * depthKept * 2) / (100 - depth * 2);
    const k = Math.min(wanted, bigger * inner);
    return layers.map((l) => {
      if (l === dial) {
        return {
          ...l,
          w: l.w * bigger,
          h: l.h === "auto" ? "auto" : l.h * bigger,
          style: { ...l.style, dial: { ...style, ...(style.kind === "ring" ? { thickness: depth * depthKept } : { length: depth * depthKept }) } },
        };
      }
      return l === timer ? { ...l, w: l.w * k, h: (l.h as number) * k, style: scaleStyle(l.style, k) } : l;
    });
  }

  // Stay inside the card, frame or circle the digits sit in.
  let maxW = W - MARGIN_X * 2 - Math.abs(cx - W / 2) * 2;
  for (const l of layers) {
    if (l.type === "text" || l.parentId || l.hidden || isBackdrop(l)) continue;
    const b = boxOf(l);
    if (b.top < cy && b.bottom > cy && b.left < cx && b.right > cx) maxW = Math.min(maxW, (b.right - b.left) * 0.94);
  }
  const height = own.bottom - own.top;
  const nextH = Math.max(height, Math.min(height * wanted, half * 2));
  return layers.map((l) => l === timer
    ? {
      ...l,
      w: Math.max(l.w, Math.min(l.w * wanted, maxW)),
      h: nextH,
      // Digits have no tails, so a tight line lets them use the height of their box.
      style: { ...scaleStyle(l.style, wanted), lineHeight: Math.min(l.style.lineHeight ?? 1.3, 1) },
    }
    : l);
}

/** Width of an LED hours:minutes:seconds display against its height. */
const LED_HMS_RATIO = 4.4;

/**
 * Wide designs run out of room before Extra large. Large then takes half of the room there is, so
 * the two choices never look the same.
 */
function largeStep(layout: ThemeLayout): number {
  const { large, xlarge } = TEXT_SIZE_SCALE;
  const led = layout.layers.find((l) => l.style.segment && !l.parentId && l.h !== "auto" && l.content?.includes("{tmm}"));
  const parts = layout.layers.filter((l) => isTime(l) && !l.hidden).length;
  const room = led
    ? (W - MARGIN_X * 2) / Math.min(led.w, heightOf(led) * LED_HMS_RATIO)
    // Hours, minutes and seconds drawn apart can only grow with the whole design.
    : parts > 1 ? zoomTogether(layout.layers, xlarge).zoom : xlarge;
  return Math.min(large, 1 + Math.max(0.04, room - 1) / 2);
}

const cache = new WeakMap<ThemeLayout, Partial<Record<CountdownTextSize, ThemeLayout>>>();

/** The design at the chosen text size. "normal" (or nothing chosen) returns the design itself. */
export function layoutAtTextSize(layout: ThemeLayout, size: CountdownTextSize | undefined): ThemeLayout {
  const wanted = size === "large" ? largeStep(layout) : size ? TEXT_SIZE_SCALE[size] ?? 1 : 1;
  if (!size || wanted <= 1) return layout;
  const known = cache.get(layout) ?? {};
  const hit = known[size];
  if (hit) return hit;
  const { layers, zoom } = zoomTogether(layout.layers, wanted);
  const rest = wanted / zoom;
  const result: ThemeLayout = { ...layout, layers: rest > 1.02 ? growTimer(layers, rest) : layers };
  known[size] = result;
  cache.set(layout, known);
  return result;
}
