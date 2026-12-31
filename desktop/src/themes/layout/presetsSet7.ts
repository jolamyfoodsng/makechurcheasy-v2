/**
 * Seventh reference set (Dec 2026): "Royal Purple" — from Tayo's Saviours Assembly "Now Ministering" graphic.
 * A textured violet backdrop with soft light ribbons (public/theme-backgrounds/royal-purple-fullscreen.webp,
 * made by scripts/make-royal-purple-texture.py), the church logo at the top, the reference in tall yellow capitals and the verse in cream-white Montserrat.
 *
 * The logo is a plain layer, so a church changes it in the theme editor.
 * The lower third (ROYAL_PURPLE_LT) is a purple band with the reference on a yellow tab.
 */
import type { LayerAnimation, ThemeLayout } from "./types";

const anim = (preset: LayerAnimation["preset"], duration: number, delay = 0, extra: Partial<LayerAnimation> = {}): LayerAnimation => ({
  preset, duration, delay, easing: "out-expo", ...extra,
});

const PURPLE = "#4d0b80";
const YELLOW = "#ffde00";
const CREAM = "#fff6c4";
export const ROYAL_PURPLE_FULLSCREEN_TEXTURE = "/theme-backgrounds/royal-purple-fullscreen.webp";
export const ROYAL_PURPLE_BAND_TEXTURE = "/theme-backgrounds/royal-purple-band.webp";
export const ROYAL_PURPLE_LOGO = "/theme-backgrounds/revayah/saviours-assembly.png";

export const ROYAL_PURPLE_FS: ThemeLayout = {
  version: 1,
  format: "fullscreen",
  swap: "content",
  layers: [
    {
      id: "bg", name: "Purple background", type: "box", anchor: "top-left", x: 0, y: 0, w: 1920, h: 1080,
      style: { fill: PURPLE, src: ROYAL_PURPLE_FULLSCREEN_TEXTURE, fit: "cover" },
      in: anim("fade", 500), out: anim("fade", 400, 220),
    },
    {
      id: "logo", name: "Church logo", type: "image", anchor: "top-center", x: 960, y: 52, w: 340, h: 144,
      style: { src: ROYAL_PURPLE_LOGO, fit: "contain" },
      in: anim("fade", 500, 200), out: anim("fade", 220),
    },
    {
      id: "label", name: "Reference", type: "text", heading: true, content: "{reference}", anchor: "top-center", x: 960, y: 226, w: 1760, h: "auto",
      style: {
        fontFamily: "Oswald", fontSize: 148, minFontSize: 72, fontWeight: 700, lineHeight: 1.28, align: "center",
        color: YELLOW, textTransform: "uppercase", textShadow: "0 6px 18px rgba(20,0,40,0.45)", maxLines: 1,
      },
      in: anim("pop", 520, 320), out: anim("fade", 200),
    },
    {
      id: "verse", name: "Verse", type: "text", content: "{text}", anchor: "top-center", x: 960, y: 450, w: 1640, h: 540,
      style: {
        fontFamily: "Montserrat", fontSize: 80, minFontSize: 38, fontWeight: 700, lineHeight: 1.26, align: "center", verticalAlign: "middle",
        color: "#ffffff", textShadow: "0 4px 14px rgba(20,0,40,0.5)", verseNumberColor: YELLOW, emphasisColor: CREAM,
      },
      in: anim("line-rise", 520, 460, { stagger: 70 }), out: anim("fade", 240),
    },
  ],
};

const BAND_X = 40;
const BAND_Y = 796;
const BAND_W = 1840;
const BAND_H = 250;

export const ROYAL_PURPLE_LT: ThemeLayout = {
  version: 1,
  format: "lower-third",
  swap: "content",
  layers: [
    {
      id: "band", name: "Purple band", type: "box", anchor: "top-left", x: BAND_X, y: BAND_Y, w: BAND_W, h: BAND_H,
      style: { fill: PURPLE, src: ROYAL_PURPLE_BAND_TEXTURE, fit: "cover", radius: 6, shadow: "0 10px 28px rgba(0,0,0,0.4)" },
      in: anim("wipe-right", 600, 80), out: anim("fade", 320, 160),
    },
    {
      id: "label", name: "Reference tab", type: "text", heading: true, content: "{reference}", anchor: "bottom-left",
      x: BAND_X + 48, y: BAND_Y + 30, w: 1200, h: "auto",
      style: {
        hug: true, fill: YELLOW, padding: [8, 30, 8, 30], radius: 4, fontFamily: "Oswald", fontSize: 46, minFontSize: 28, fontWeight: 700,
        color: "#35055c", textTransform: "uppercase", maxLines: 1,
      },
      in: anim("slide-down", 420, 0, { distance: 16 }), out: anim("fade", 200),
    },
    {
      id: "verse", name: "Verse", type: "text", parentId: "band", content: "{text}", anchor: "top-left", x: 60, y: 46, w: BAND_W - 400, h: BAND_H - 62,
      style: {
        fontFamily: "Montserrat", fontSize: 48, minFontSize: 28, fontWeight: 700, lineHeight: 1.22, align: "left", verticalAlign: "middle",
        color: "#ffffff", textShadow: "0 3px 8px rgba(20,0,40,0.55)", verseNumberColor: YELLOW, emphasisColor: CREAM,
      },
      in: anim("line-rise", 480, 380, { stagger: 60 }), out: anim("fade", 220),
    },
    {
      id: "logo", name: "Church logo", type: "image", parentId: "band", anchor: "middle-right", x: BAND_W - 40, y: BAND_H / 2, w: 244, h: 104,
      style: { src: ROYAL_PURPLE_LOGO, fit: "contain" },
      in: anim("fade", 500, 400), out: anim("fade", 200),
    },
  ],
};

export const SET7_PRESETS: Array<{ id: string; name: string; layout: ThemeLayout; companion: ThemeLayout }> = [
  { id: "preset-royal-purple-word", name: "Royal Purple Word", layout: ROYAL_PURPLE_FS, companion: ROYAL_PURPLE_LT },
];
