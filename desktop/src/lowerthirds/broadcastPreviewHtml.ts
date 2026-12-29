/**
 * broadcastPreviewHtml.ts
 *
 * Provides shared preview HTML generators for Broadcast Graphics and lower-third straps.
 * Supports kinetic animations, GSAP, variable injection, and responsive scaling.
 */

import { formatTickerClock, hasTickerClock, TICKER_CLOCK_SCRIPT } from "../data/tickerClock";
import { KINETIC_LOWER_THIRD_THEMES } from "./kineticThemes";
import type { TickerTheme } from "../data/tickerThemes";
import { getSettings as getMVSettings } from "../multiview/mvStore";
import { generateTickerHTML, type TickerThemeConfig } from "../components/modules/tickerThemes";
import { resolveOverlayAssetUrl } from "../services/overlayUrl";
import { substituteStyledVariables } from "./textStyle";

export interface BroadcastTheme {
  id: string;
  name: string;
  description?: string;
  category?: string;
  icon?: string;
  accentColor?: string;
  tags?: string[];
  variables?: Array<Record<string, unknown>>;
  html?: string;
  css?: string;
  fontImports?: string[];
  animation?: Record<string, unknown>;
  [key: string]: unknown;
}

export const TRUSTED_SCRIPTED_THEME_HTML = new Map<string, string>(
  KINETIC_LOWER_THIRD_THEMES.map((theme): [string, string] => [theme.id, theme.html]),
);

export function isKineticObsTheme(theme: BroadcastTheme): boolean {
  return typeof theme.html === "string" && theme.html.includes("kx-root");
}

/**
 * Admin-published graphics: the theme HTML is built by graphicPackages.ts (a .kx-root carrying
 * the package as base64 data); the scripts that run are the app's own bundled runtime.
 */
function isGeneratedPackageTheme(theme: BroadcastTheme): boolean {
  const html = typeof theme.html === "string" ? theme.html : "";
  return /^lt-pkg-[\w-]+$/.test(theme.id)
    && html.startsWith('<div class="kx-root" data-kx="pkg-')
    && !/<script|<iframe|<object|<embed|javascript:|\son[a-z]+\s*=/i.test(html);
}

/**
 * Motion (kinetic) graphics are only data attributes on a .kx-root; the scripts that draw
 * them are the app's own bundled runtime. Saved/customised copies get a new theme id, so
 * they are recognised by their markup rather than by id.
 */
function isScriptFreeKineticTheme(theme: BroadcastTheme): boolean {
  const html = typeof theme.html === "string" ? theme.html.trim() : "";
  return html.startsWith('<div class="kx-root"')
    && !/<script|<iframe|<object|<embed|<link|javascript:|\son[a-z]+\s*=/i.test(html);
}

export function obsPreviewSandbox(theme: BroadcastTheme): string {
  const trusted = typeof theme.html === "string"
    && (
      TRUSTED_SCRIPTED_THEME_HTML.get(theme.id) === theme.html
      || isGeneratedPackageTheme(theme)
      || isScriptFreeKineticTheme(theme)
    );
  return trusted ? "allow-same-origin allow-scripts" : "allow-same-origin";
}

/** Pick a backdrop that contrasts with a kinetic strap's text colour */
export function kineticPreviewBackdrop(theme: BroadcastTheme, customBackdrop?: string): string {
  if (customBackdrop) return customBackdrop;
  const vars = (theme.variables || []) as Array<Record<string, unknown>>;
  // Motion straps carry kxColor; graphics with dark name text (e.g. "Name + Theme") carry a "Name colour".
  const colourVar =
    vars.find((v) => v.key === "kxColor") ||
    vars.find((v) => v.type === "color" && /^name colou?r$/i.test(String(v.label || "")));
  const hex = String(colourVar?.defaultValue ?? "#ffffff").replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return "#1c2230";
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.55 ? "#1c2230" : "#e9e8e4";
}

export interface PreviewHtmlOptions {
  loop?: boolean;
  /** A thumbnail: holds the finished design completely still until told to play. */
  hover?: boolean;
  /** Thumbnail only: zoom in on the graphic, so a small strap can be read on a card. */
  crop?: boolean;
  /** Show the finished design straight away instead of playing the entrance (while editing). */
  startHeld?: boolean;
  /** Show the graphic at this screen position (e.g. "bottom-left"); default is the middle. */
  position?: string;
  customVariables?: Record<string, string>;
  backdrop?: string;
}

/** The theme's markup with its text, colours and text styles filled in. */
export function buildThemePreviewBody(theme: BroadcastTheme, customVariables?: Record<string, string>): string {
  const values: Record<string, string> = {};
  for (const v of theme.variables ?? []) {
    const varDef = v as Record<string, unknown>;
    if (typeof varDef.key === "string") values[varDef.key] = (varDef.defaultValue as string) ?? "";
  }
  // Saved graphics listed in the Dock carry their text styles beside the variables.
  Object.assign(values, theme.defaultTextStyles as Record<string, string> | undefined, customVariables);
  // Fills {{key}} and applies each text's style (letter case, size, weight…).
  return substituteStyledVariables(theme.html ?? "", values).split("{{state}}").join("in");
}

/**
 * Stops CSS animations part-way through while <html> has the "mce-still" class, so a thumbnail
 * costs nothing. The page removes the class while the pointer is over the card (LazyPreviewFrame).
 */
const STILL_CSS = "html.mce-still *, html.mce-still *::before, html.mce-still *::after { animation-play-state: paused !important; animation-delay: -6s !important; }";

/** Make a ticker or plain HTML preview a still thumbnail. */
export function stillPreviewHtml(html: string): string {
  if (!html) return "";
  return html
    .replace(/<html(?![^>]*\bclass=)([^>]*)>/i, '<html class="mce-still"$1>')
    .replace(/<\/head>/i, `<style>${STILL_CSS}</style></head>`);
}

/**
 * Builds preview iframe HTML for Broadcast Graphics.
 */
export function buildThemePreviewHtml(
  theme: BroadcastTheme,
  options: PreviewHtmlOptions = {},
): string {
  if (!theme.html || !theme.css) return "";
  const html = buildThemePreviewBody(theme, options.customVariables);

  if (isKineticObsTheme(theme)) {
    const kineticFontLinks = (Array.isArray(theme.fontImports) ? theme.fontImports : [])
      .filter((url): url is string => typeof url === "string")
      .map((url) => `<link rel="stylesheet" href="${url}">`)
      .join("\n");

    const bg = kineticPreviewBackdrop(theme, options.backdrop);

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; }
#kx-canvas { position: absolute; left: 0; top: 0; width: 1440px; height: 810px; transform-origin: 0 0; }
#kx-place { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
#kx-place > .kx-root { width: auto; padding: 0; }
${theme.css}
html, body { background: ${bg} !important; }
</style>
<script src="/kinetic/gsap.min.js"></script>
${kineticFontLinks}
<script src="/kinetic/kinetic-lower-thirds.js?v=6"></script>
<script src="/kinetic/subscribe-lower-thirds.js?v=1"></script>
<script src="/kinetic/church-lower-thirds.js?v=5"></script>
<script src="/kinetic/sunday-lower-thirds.js?v=3"></script>
<script src="/kinetic/stream-lower-thirds.js?v=2"></script>
<script src="/kinetic/mce-graphic-packages.js?v=4"></script>
</head>
<body>
<div id="kx-canvas"><div id="kx-place">${html}</div></div>
<script>
(function () {
  var canvas = document.getElementById("kx-canvas"), placeEl = document.getElementById("kx-place");
  var loop = ${options.loop ? "true" : "false"};
  // Thumbnails and the editor hold still; the editor moves again after Animate in or out.
  var quiet = ${options.hover || options.startHeld ? "true" : "false"}, animated = false;
  var crop = ${options.crop ? "true" : "false"};
  var position = ${JSON.stringify(/^[a-z-]*$/.test(options.position ?? "") ? options.position ?? "" : "")};
  var W = 1440, H = 810, focusBox = null, beat = 0, timer = 0;
  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight, b = focusBox;
    var scale = Math.min(vw / W, vh / H), cx = W / 2, cy = H / 2;
    // Zoom in on a strap; a full-screen design already fills the card.
    if (b) { scale = Math.max(scale, Math.min(vw * 0.86 / b.w, vh * 0.56 / b.h)); cx = b.x + b.w / 2; cy = b.y + b.h / 2; }
    canvas.style.transform = "translate(" + (vw / 2 - cx * scale) + "px," + (vh / 2 - cy * scale) + "px) scale(" + scale + ")";
  }
  /* Where the design is actually painted, in canvas pixels. */
  function painted() {
    var k = canvas.getBoundingClientRect().width / W || 1, o = canvas.getBoundingClientRect(), out = null;
    function clip(r, c) { return { l: Math.max(r.l, c.l), t: Math.max(r.t, c.t), r: Math.min(r.r, c.r), b: Math.min(r.b, c.b) }; }
    function box(el) { var r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }
    function clear(c) { return !c || c === "transparent" || /rgba?\\([^)]*,\\s*0(\\.0+)?\\)$/.test(c); }
    (function walk(el, limit) {
      var cs = getComputedStyle(el);
      if (cs.display === "none" || parseFloat(cs.opacity) < 0.05) return;
      var r = box(el), seen = clip(r, limit), i, n;
      if (cs.visibility !== "hidden" && seen.r - seen.l > 1 && seen.b - seen.t > 1) {
        var ink = /^(img|svg|canvas|video)$/i.test(el.tagName) || !clear(cs.backgroundColor) || cs.backgroundImage !== "none"
          || (parseFloat(cs.borderTopWidth) > 0 && !clear(cs.borderTopColor));
        for (i = 0; !ink && i < el.childNodes.length; i++) { n = el.childNodes[i]; ink = n.nodeType === 3 && /\\S/.test(n.nodeValue); }
        if (ink) out = out ? { l: Math.min(out.l, seen.l), t: Math.min(out.t, seen.t), r: Math.max(out.r, seen.r), b: Math.max(out.b, seen.b) } : seen;
      }
      if (/^svg$/i.test(el.tagName)) return;
      if (cs.overflow !== "visible") limit = seen;
      for (i = 0; i < el.children.length; i++) walk(el.children[i], limit);
    })(placeEl, { l: o.left, t: o.top, r: o.left + W * k, b: o.top + H * k });
    return out && { x: (out.l - o.left) / k, y: (out.t - o.top) / k, w: (out.r - out.l) / k, h: (out.b - out.t) / k };
  }
  /* Settle the framing (thumbnail) or the screen position (editor) from the finished design. */
  function arrange() {
    placeEl.style.transform = "";
    var b = crop || position ? painted() : null;
    focusBox = crop && b ? b : null;
    if (position && b) {
      var m = 48, full = b.w > W * 0.92 && b.h > H * 0.8;
      var x = b.w > W * 0.92 ? b.x : /left/.test(position) ? m : /right/.test(position) ? W - m - b.w : (W - b.w) / 2;
      var y = /^top/.test(position) ? m : /^bottom/.test(position) ? H - m - b.h : (H - b.h) / 2;
      if (!full) placeEl.style.transform = "translate(" + (x - b.x) + "px," + (y - b.y) + "px)";
    }
    fit();
  }
  /* A still thumbnail runs nothing at all: no timer, no endless loops. */
  function wake() {
    if (!window.gsap) return;
    gsap.ticker.wake(); gsap.globalTimeline.resume();
    if (!beat) beat = setInterval(function () { gsap.ticker.tick(); }, 33);
  }
  function rest() {
    clearInterval(beat); beat = 0;
    if (window.gsap) { gsap.globalTimeline.pause(); gsap.ticker.sleep(); }
  }
  function hold() { clearTimeout(timer); if (window.MCEKinetic) window.MCEKinetic.run(canvas, "hold"); }
  function play() {
    if (!window.MCEKinetic) return;
    wake(); hold(); arrange();
    var inMs = window.MCEKinetic.run(canvas, "in");
    timer = setTimeout(loop ? function () {
      var outMs = window.MCEKinetic.run(canvas, "out");
      timer = setTimeout(play, outMs + 600);
    } : still, inMs + (loop ? 2200 : 100));
  }
  function still() { wake(); hold(); arrange(); if (quiet && !animated) rest(); }
  window.addEventListener("resize", fit);
  window.addEventListener("message", function (e) {
    if (e.source !== window.parent || !e.data || !window.MCEKinetic) return;
    if (e.data.type === "mce-kx-play") play();
    else if (e.data.type === "mce-kx-stop") still();
    else if (e.data.type === "mce-kx-in") { loop = false; animated = true; play(); }
    else if (e.data.type === "mce-kx-out") { loop = false; animated = true; clearTimeout(timer); wake(); window.MCEKinetic.run(canvas, "out"); }
    else if (e.data.type === "mce-kx-update" && typeof e.data.html === "string") {
      // New words or colours while editing: swap them in without reloading or replaying.
      placeEl.innerHTML = e.data.html;
      position = String(e.data.position || "");
      animated = false;
      still();
    }
  });
  fit();
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(${options.hover || options.startHeld ? "still" : "play"});
})();
</script>
</body>
</html>`;
  }

  const rawFontImports = theme.fontImports;
  const fontImports = Array.isArray(rawFontImports)
    ? rawFontImports
        .filter((url): url is string => typeof url === "string")
        .map((url) => `<link rel="stylesheet" href="${url}">`)
        .join("\n")
    : "";

  const page = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${fontImports}
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 100%; height: 100%; overflow: hidden; background: transparent; }
body { min-width: 200px; transform-origin: top left; text-align: left; }
${theme.css}
</style>
</head>
<body>
${html}
</body>
</html>`;
  return options.hover ? stillPreviewHtml(page) : page;
}

export function buildTickerPreviewHtml(ticker: TickerTheme): string {
  let html = ticker.html;
  const resolvedValues: Record<string, string> = {
    badge: ticker.badge,
    tickerText: ticker.tickerText,
    speed: ticker.speed,
    clock: formatTickerClock(),
  };
  for (const [key, value] of Object.entries(resolvedValues)) {
    const escaped = value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    html = html.split(`{{${key}}}`).join(escaped);
  }
  const rawFontImports = ticker.fontImports;
  const fontImports = Array.isArray(rawFontImports)
    ? rawFontImports
        .filter((url): url is string => typeof url === "string")
        .map((url) => `<link rel="stylesheet" href="${url}">`)
        .join("\n")
    : "";
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${fontImports}
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 100%; height: 100%; overflow: hidden; background: transparent; }
body { min-width: 200px; transform-origin: top left; text-align: left; display: flex; align-items: flex-end; }
${ticker.css}
</style>
</head>
<body>
${html}
${hasTickerClock(html) ? TICKER_CLOCK_SCRIPT : ""}
</body>
</html>`;
}

export function buildDockTickerPreviewHtml(
  dockTheme: TickerThemeConfig,
  sampleMessages: string[],
): string {
  const branding = getMVSettings();
  return generateTickerHTML(
    dockTheme,
    dockTheme.defaultColors,
    dockTheme.defaultHeading,
    sampleMessages,
    50,
    "bottom",
    true,
    false,
    resolveOverlayAssetUrl(branding.brandLogoPath),
    branding.churchName || "MakeChurchEazy",
  );
}
