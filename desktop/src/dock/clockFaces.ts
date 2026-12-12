/**
 * clockFaces.ts — the Time tab's clock templates, drawn as one SVG scene.
 *
 * The same function draws the Dock preview, the template thumbnails and the OBS
 * output (bundled into public/theme-renderer.js for time-overlay.html), so what
 * the operator picks is exactly what goes live. The scene is a 1920×1080 canvas:
 * full screen centres the clock; lower third puts a compact card in a corner.
 *
 * Pure string building, no DOM: it is cheap to redraw once a second.
 */

export type ClockTemplateId =
  | "classic-wall"
  | "dark-dial"
  | "minimal-ring"
  | "sunburst"
  | "minute-dashes"
  | "station"
  | "bold-digital";

export interface ClockTemplate {
  id: ClockTemplateId;
  name: string;
  kind: "analog" | "digital";
}

export const CLOCK_TEMPLATES: ClockTemplate[] = [
  { id: "classic-wall", name: "Classic", kind: "analog" },
  { id: "station", name: "Station", kind: "analog" },
  { id: "dark-dial", name: "Dark dial", kind: "analog" },
  { id: "minimal-ring", name: "Ring", kind: "analog" },
  { id: "minute-dashes", name: "Dashes", kind: "analog" },
  { id: "sunburst", name: "Sunburst", kind: "analog" },
  { id: "bold-digital", name: "Bold digital", kind: "digital" },
];

export const CLOCK_TEMPLATE_IDS = CLOCK_TEMPLATES.map((template) => template.id);

export function isSvgClockTheme(theme: unknown): theme is ClockTemplateId {
  return typeof theme === "string" && (CLOCK_TEMPLATE_IDS as string[]).includes(theme);
}

export interface ClockSceneOptions {
  theme: ClockTemplateId;
  mode: "fullscreen" | "lower-third";
  placement?: string;
  label?: string;
  /** Text colour; also the line colour of the outline dials (Ring, Dashes, Sunburst). */
  color?: string;
  /** No card / backdrop behind the clock. */
  transparent?: boolean;
  /** Fill colour for the card/backdrop when `transparent` is false. Missing = theme's own default. */
  backgroundColor?: string;
  hour12?: boolean;
  showSeconds?: boolean;
  showDate?: boolean;
  now: Date | number;
  /** Lower third only: show just the quarter of the screen the card sits in (small previews). */
  zoomToCard?: boolean;
}

const W = 1920;
const H = 1080;
const FONT = "Inter, 'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif";
const RED = "#d93025";

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
}

function safeColor(value: unknown, fallback = "#ffffff"): string {
  return typeof value === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value.trim()) ? value.trim() : fallback;
}

export function formatClockTime(now: Date, hour12 = true, showSeconds = true): string {
  const options: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit", hour12 };
  if (showSeconds) options.second = "2-digit";
  return new Intl.DateTimeFormat(undefined, options).format(now);
}

export function formatClockDate(now: Date): string {
  return new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(now);
}

/** Rough text width for laying out the lower-third card (SVG can't measure without a DOM). */
function textWidth(text: string, size: number, spacing = 0): number {
  let units = 0;
  for (const ch of text) {
    if (ch === ":" || ch === "." || ch === ",") units += 0.32;
    else if (ch === " ") units += 0.3;
    else if (/[0-9]/.test(ch)) units += 0.66;
    else if (/[MW]/.test(ch)) units += 0.94;
    else if (/[A-Z]/.test(ch)) units += 0.74;
    else units += 0.58;
  }
  // Err on the wide side: a card a little too wide looks fine, text spilling out does not.
  return units * size * 1.05 + spacing * Math.max(0, text.length - 1);
}

// ── Dials (drawn at radius 100 around 0,0) ──

interface Angles { hour: number; minute: number; second: number }

function anglesOf(now: Date): Angles {
  const s = now.getSeconds();
  const m = now.getMinutes() + s / 60;
  const h = (now.getHours() % 12) + m / 60;
  return { hour: h * 30, minute: m * 6, second: s * 6 };
}

function polar(r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [+(r * Math.cos(a)).toFixed(2), +(r * Math.sin(a)).toFixed(2)];
}

function tick(r1: number, r2: number, deg: number, width: number, color: string): string {
  const [x1, y1] = polar(r1, deg);
  const [x2, y2] = polar(r2, deg);
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
}

function hand(deg: number, length: number, width: number, color: string, tail = 0): string {
  return `<line x1="0" y1="${tail}" x2="0" y2="${-length}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" transform="rotate(${deg.toFixed(2)})"/>`;
}

function taperedHand(deg: number, tail: number, length: number, base: number, tip: number, color: string): string {
  const points = `${-base / 2},${tail} ${base / 2},${tail} ${tip / 2},${-length} ${-tip / 2},${-length}`;
  return `<polygon points="${points}" fill="${color}" transform="rotate(${deg.toFixed(2)})"/>`;
}

function numbers(r: number, size: number, color: string, weight = 600): string {
  let out = "";
  for (let n = 1; n <= 12; n++) {
    const [x, y] = polar(r, n * 30);
    out += `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="middle" dominant-baseline="central">${n}</text>`;
  }
  return out;
}

function dialBody(theme: ClockTemplateId, a: Angles, color: string, showSeconds: boolean): string {
  let out = "";
  switch (theme) {
    case "classic-wall": {
      out += `<circle r="100" fill="#232326"/><circle r="92" fill="#f6f6f4"/>`;
      for (let i = 0; i < 60; i++) {
        out += i % 5 === 0 ? tick(78, 88, i * 6, 3, "#1d1d1f") : tick(84, 88, i * 6, 1, "#4a4a4d");
      }
      out += numbers(67, 16, "#1d1d1f");
      out += hand(a.hour, 46, 6.5, "#1d1d1f", 10) + hand(a.minute, 72, 4.2, "#1d1d1f", 12);
      if (showSeconds) out += hand(a.second, 80, 1.4, RED, 16);
      out += `<circle r="5" fill="#1d1d1f"/><circle r="2.2" fill="${showSeconds ? RED : "#1d1d1f"}"/>`;
      break;
    }
    case "dark-dial": {
      out += `<circle r="99" fill="#141416" stroke="#d4d4d8" stroke-width="2.5"/>`;
      for (let i = 0; i < 60; i++) {
        out += i % 5 === 0 ? tick(80, 90, i * 6, 2.6, "#f4f4f5") : tick(86, 90, i * 6, 1, "#8e8e93");
      }
      out += numbers(68, 15, "#f4f4f5", 500);
      out += hand(a.hour, 46, 6, "#f4f4f5", 10) + hand(a.minute, 72, 4, "#f4f4f5", 12);
      if (showSeconds) out += hand(a.second, 82, 1.4, "#ef4444", 16);
      out += `<circle r="4.5" fill="#f4f4f5"/>`;
      break;
    }
    case "station": {
      out += `<circle r="100" fill="#151517"/><circle r="91" fill="#fafafa"/>`;
      for (let i = 0; i < 60; i++) {
        out += i % 5 === 0 ? tick(62, 84, i * 6, 6.5, "#151517") : tick(79, 84, i * 6, 2, "#151517");
      }
      out += taperedHand(a.hour, 14, 52, 9, 6.5, "#151517") + taperedHand(a.minute, 16, 80, 7, 4.5, "#151517");
      if (showSeconds) {
        out += `<g transform="rotate(${a.second.toFixed(2)})"><line x1="0" y1="24" x2="0" y2="-66" stroke="${RED}" stroke-width="2.2" stroke-linecap="round"/><circle cy="20" r="5.5" fill="${RED}"/></g>`;
      }
      out += `<circle r="3.5" fill="${showSeconds ? RED : "#151517"}"/>`;
      break;
    }
    case "minimal-ring": {
      out += `<circle r="95" fill="none" stroke="${color}" stroke-width="4.5"/>`;
      for (let i = 0; i < 12; i++) out += tick(78, 87, i * 30, 3.6, color);
      out += hand(a.hour, 46, 6.5, color) + hand(a.minute, 70, 4.2, color);
      if (showSeconds) out += `<g opacity="0.85">${hand(a.second, 80, 1.6, color, 12)}</g>`;
      out += `<circle r="4.5" fill="${color}"/>`;
      break;
    }
    case "minute-dashes": {
      for (let i = 0; i < 60; i++) out += i % 5 === 0 ? tick(82, 98, i * 6, 3.4, color) : tick(91, 98, i * 6, 1.6, color);
      out += hand(a.hour, 46, 6, color) + hand(a.minute, 68, 3.8, color);
      if (showSeconds) out += hand(a.second, 78, 1.4, color, 12);
      out += `<circle r="4.5" fill="${color}"/>`;
      break;
    }
    case "sunburst": {
      for (let i = 0; i < 12; i++) out += tick(i % 3 === 0 ? 66 : 76, 99, i * 30, 2.4, color);
      out += hand(a.hour, 44, 3.4, color) + hand(a.minute, 64, 2.2, color);
      if (showSeconds) out += hand(a.second, 72, 1, color, 10);
      out += `<circle r="4.5" fill="${color}"/>`;
      break;
    }
    default:
      break;
  }
  return out;
}

function dial(theme: ClockTemplateId, cx: number, cy: number, diameter: number, a: Angles, color: string, showSeconds: boolean, shadow: boolean): string {
  const scale = (diameter / 200).toFixed(4);
  const filter = shadow ? ` filter="url(#mce-clock-shadow)"` : "";
  return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${scale})"${filter}>${dialBody(theme, a, color, showSeconds)}</g>`;
}

// ── Scene ──

function textEl(x: number, y: number, text: string, size: number, opts: { weight?: number; color: string; anchor?: string; spacing?: number; shadow?: boolean; opacity?: number }): string {
  const spacing = opts.spacing ? ` letter-spacing="${opts.spacing}"` : "";
  const filter = opts.shadow ? ` filter="url(#mce-clock-shadow)"` : "";
  const opacity = opts.opacity != null && opts.opacity < 1 ? ` opacity="${opts.opacity}"` : "";
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" font-weight="${opts.weight ?? 700}" fill="${opts.color}" text-anchor="${opts.anchor ?? "start"}" dominant-baseline="central" style="font-variant-numeric:tabular-nums"${spacing}${filter}${opacity}>${esc(text)}</text>`;
}

function corner(placement: string | undefined): { right: boolean; top: boolean } {
  switch (placement) {
    case "top-left": return { right: false, top: true };
    case "top-right": return { right: true, top: true };
    case "right":
    case "bottom-right": return { right: true, top: false };
    default: return { right: false, top: false };
  }
}

/** The whole 1920×1080 scene as an SVG string (fills its container, letterboxed). */
export function renderClockScene(opts: ClockSceneOptions): string {
  const now = opts.now instanceof Date ? opts.now : new Date(opts.now);
  const theme = isSvgClockTheme(opts.theme) ? opts.theme : "classic-wall";
  const template = CLOCK_TEMPLATES.find((t) => t.id === theme)!;
  const color = safeColor(opts.color);
  const transparent = opts.transparent !== false;
  const showSeconds = opts.showSeconds !== false;
  const label = (opts.label ?? "").trim().toUpperCase();
  const time = formatClockTime(now, opts.hour12 !== false, showSeconds);
  const date = opts.showDate ? formatClockDate(now) : "";
  const a = anglesOf(now);

  let body = "";
  let viewBox = `0 0 ${W} ${H}`;
  if (opts.mode === "fullscreen") {
    if (!transparent) body += `<rect width="${W}" height="${H}" fill="${safeColor(opts.backgroundColor, "#0c0c0e")}"/>`;
    if (template.kind === "analog") {
      const d = label || date ? 600 : 680;
      const cy = H / 2 + (label ? 34 : 0) - (date ? 34 : 0);
      if (label) body += textEl(W / 2, cy - d / 2 - 64, label, 46, { color, anchor: "middle", spacing: 8, shadow: transparent });
      body += dial(theme, W / 2, cy, d, a, color, showSeconds, transparent);
      if (date) body += textEl(W / 2, cy + d / 2 + 64, date, 44, { weight: 600, color, anchor: "middle", shadow: transparent, opacity: 0.9 });
    } else {
      const size = textWidth(time, 250) > W - 200 ? Math.floor(250 * (W - 200) / textWidth(time, 250)) : 250;
      if (label) body += textEl(W / 2, H / 2 - size * 0.62 - 20, label, 50, { color, anchor: "middle", spacing: 10, shadow: transparent });
      body += textEl(W / 2, H / 2, time, size, { weight: 800, color, anchor: "middle", spacing: -4, shadow: transparent });
      if (date) body += textEl(W / 2, H / 2 + size * 0.62 + 20, date, 46, { weight: 600, color, anchor: "middle", shadow: transparent, opacity: 0.9 });
    }
  } else {
    const pad = 20;
    const margin = 64;
    const analog = template.kind === "analog";
    const dialSize = 132;
    const gap = analog ? 22 : 0;
    const timeSize = analog ? 64 : 70;
    const lines: Array<{ text: string; size: number; weight: number; spacing: number; opacity: number }> = [];
    if (label) lines.push({ text: label, size: 24, weight: 700, spacing: 3, opacity: 0.8 });
    lines.push({ text: time, size: timeSize, weight: 800, spacing: -1, opacity: 1 });
    if (date) lines.push({ text: date, size: 26, weight: 600, spacing: 0, opacity: 0.85 });
    const lineHeights = lines.map((l) => l.size * 1.18);
    const textH = lineHeights.reduce((sum, h) => sum + h, 0);
    const textW = Math.max(...lines.map((l) => textWidth(l.text, l.size, l.spacing)));
    const accent = analog ? 0 : 6;
    const cardH = Math.max(analog ? dialSize : 0, textH) + pad * 2;
    const cardW = accent + pad + (analog ? dialSize + gap : 0) + textW + pad;
    const pos = corner(opts.placement);
    const x = pos.right ? W - margin - cardW : margin;
    const y = pos.top ? margin : H - margin - cardH;
    if (opts.zoomToCard) {
      // The quarter of the screen the card sits in, so a small preview still shows its corner.
      const vw = Math.max(W / 2, cardW + margin * 2);
      const vh = vw * (9 / 16);
      viewBox = `${pos.right ? W - vw : 0} ${pos.top ? 0 : H - vh} ${vw} ${vh.toFixed(1)}`;
    }
    if (!transparent) {
      body += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cardW.toFixed(1)}" height="${cardH.toFixed(1)}" rx="8" fill="${safeColor(opts.backgroundColor, "#0e0e10")}" fill-opacity="0.9" stroke="#ffffff" stroke-opacity="0.12"/>`;
      if (accent) body += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${accent}" height="${cardH.toFixed(1)}" rx="2" fill="${color}"/>`;
    }
    let cursor = x + accent + pad;
    if (analog) {
      body += dial(theme, cursor + dialSize / 2, y + cardH / 2, dialSize, a, color, showSeconds, transparent);
      cursor += dialSize + gap;
    }
    let ly = y + cardH / 2 - textH / 2;
    lines.forEach((line, i) => {
      body += textEl(cursor, ly + lineHeights[i] / 2, line.text, line.size, { weight: line.weight, color, spacing: line.spacing, shadow: transparent, opacity: line.opacity });
      ly += lineHeights[i];
    });
  }

  const defs = transparent
    ? `<defs><filter id="mce-clock-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="7" flood-color="#000000" flood-opacity="0.75"/></filter></defs>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" font-family="${FONT}">${defs}${body}</svg>`;
}
