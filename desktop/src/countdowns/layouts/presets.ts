/**
 * presets.ts — ready-made countdown designs. Each one is a plain ThemeLayout (kind "countdown"),
 * so the same layer editor as Themes can change anything. One design works for countdowns,
 * count-ups, clocks and rundown timers: the layers just read tokens ({tm}, {mm}, {title}…).
 *
 * Sample text is placeholder only — users type their own title / subtitle.
 */
import type { LayerStyle, ThemeLayout } from "../../themes/layout/types";
import type { RundownTimerKind } from "../rundownTypes";
import { anim, box, countdownLayout, line, outlineShadow, text } from "./dsl";

export interface CountdownPresetSample {
  kind: RundownTimerKind;
  /** Seconds shown in the gallery / editor preview. */
  value: number;
  durationSeconds: number;
  warnYellowSeconds: number;
  warnRedSeconds: number;
  title: string;
  subtitle: string;
}

export interface CountdownPreset {
  id: string;
  name: string;
  description: string;
  /** Main colour for gallery chips. */
  accent: string;
  layout: ThemeLayout;
  sample: CountdownPresetSample;
}

const W = 1920;
const H = 1080;
const CX = W / 2;
const CY = H / 2;

const sample = (over: Partial<CountdownPresetSample> = {}): CountdownPresetSample => ({
  kind: "countdown",
  value: 298,
  durationSeconds: 300,
  warnYellowSeconds: 60,
  warnRedSeconds: 15,
  title: "Welcome",
  subtitle: "Until we begin",
  ...over,
});

// ── 0 · Minimal black (the default) ────────────────────────────────────────
function minimalBlack(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, { fill: "#000000" }, { in: anim("none", 0), out: anim("none", 0) }),
    text("time", "{sign}{time}", CX, CY, 1500, 460, {
      fontFamily: "Bebas Neue", fontWeight: 400, fontSize: 420, letterSpacing: 10, color: "#ececec", roughen: 2,
    }, { name: "Timer", in: anim("fade", 600) }),
    text("subtitle", "{subtitle}", CX, CY + 300, 1400, 70, {
      fontFamily: "Bebas Neue", fontWeight: 400, fontSize: 56, letterSpacing: 10, color: "rgba(236,236,236,0.6)", textTransform: "uppercase",
    }, { name: "Subtitle", in: anim("fade", 500, 300) }),
  ]);
}

// ── 1 · Flip clock ─────────────────────────────────────────────────────────
function flipClock(): ThemeLayout {
  const units: Array<[string, string, string]> = [
    ["days", "{dd}", "DAYS"],
    ["hours", "{hh}", "HOURS"],
    ["mins", "{mm}", "MIN"],
    ["secs", "{ss}", "SEC"],
  ];
  const cardW = 270;
  const cardH = 320;
  const step = 330;
  const x0 = CX - (step * 3) / 2;
  const layers = [
    box("bg", CX, CY, W, H, {
      gradient: { type: "radial", stops: [{ color: "#3a3a3f", at: 0 }, { color: "#1b1b1f", at: 100 }] },
    }, { in: anim("none", 0), out: anim("none", 0) }),
    text("title", "{title}", CX, 230, 1500, 120, {
      fontFamily: "Montserrat", fontWeight: 800, fontSize: 92, letterSpacing: 18, color: "#f3f3f3", textTransform: "uppercase",
    }, { in: anim("slide-down", 600, 100) }),
  ];
  units.forEach(([id, token, label], i) => {
    const x = x0 + step * i;
    layers.push(
      box(`${id}-card`, x, 560, cardW, cardH, {
        radius: 22,
        shadow: "0 18px 40px rgba(0,0,0,0.55)",
        gradient: {
          type: "linear",
          angle: 180,
          stops: [
            { color: "#4a4a50", at: 0 },
            { color: "#34343a", at: 49.5 },
            { color: "#222226", at: 50.5 },
            { color: "#2c2c31", at: 100 },
          ],
        },
      }, { in: anim("pop", 500, 150 + i * 90) }),
      text(`${id}-num`, token, x, 560, cardW - 20, cardH - 40, {
        fontFamily: "Montserrat", fontWeight: 800, fontSize: 210, color: "#f5f5f5", flip: true,
      }, { in: anim("fade", 400, 350 + i * 90) }),
      line(`${id}-split`, x, 560, cardW, 5, "#0e0e10", { in: anim("none", 0), out: anim("none", 0) }),
      text(`${id}-label`, label, x, 770, cardW, 60, {
        fontFamily: "Montserrat", fontWeight: 700, fontSize: 38, letterSpacing: 8, color: "#b9b9c2",
      }, { in: anim("fade", 400, 450 + i * 90) }),
    );
  });
  return countdownLayout(layers);
}

// ── 3 · Seven-segment on coral ─────────────────────────────────────────────
function segmentCoral(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, {
      gradient: { type: "linear", angle: 160, stops: [{ color: "#ff7a6b", at: 0 }, { color: "#f2503f", at: 100 }] },
    }, { in: anim("none", 0), out: anim("none", 0) }),
    text("title", "{title}", CX, 250, 1400, 90, {
      fontFamily: "Montserrat", fontWeight: 700, fontSize: 56, letterSpacing: 12, color: "rgba(255,255,255,0.92)", textTransform: "uppercase",
    }),
    text("time", "{sign}{tm}", CX, 560, 1500, 400, {
      color: "#ffffff",
      segment: { thickness: 13, gap: 2.6, spacing: 20, slant: 0, offColor: "#ffffff", offOpacity: 0.1 },
    }, { in: anim("scale", 600, 200) }),
    text("subtitle", "{subtitle}", CX, 840, 1400, 80, {
      fontFamily: "Montserrat", fontWeight: 600, fontSize: 40, letterSpacing: 8, color: "rgba(255,255,255,0.9)", textTransform: "uppercase",
    }),
  ]);
}

// ── 4 · Red LED on white ───────────────────────────────────────────────────
function ledWhite(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, {
      gradient: { type: "linear", angle: 180, stops: [{ color: "#ffffff", at: 0 }, { color: "#ececf0", at: 100 }] },
    }, { in: anim("none", 0), out: anim("none", 0) }),
    text("title", "{title}", CX, 280, 1400, 80, {
      fontFamily: "Montserrat", fontWeight: 700, fontSize: 46, letterSpacing: 12, color: "#3a3a42", textTransform: "uppercase",
    }),
    text("time", "{sign}{tmm}", CX, 540, 1700, 360, {
      color: "#e11d2e",
      segment: { thickness: 12, gap: 2.4, spacing: 22, slant: 7, offColor: "#e11d2e", offOpacity: 0.08, glow: 2 },
    }, { in: anim("scale", 600, 200) }),
    text("subtitle", "{subtitle}", CX, 800, 1400, 70, {
      fontFamily: "Montserrat", fontWeight: 500, fontSize: 36, letterSpacing: 8, color: "#6b6b76", textTransform: "uppercase",
    }),
  ]);
}

// ── 5 · Glowing LED, six digits ────────────────────────────────────────────
function ledGlow(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, {
      gradient: { type: "radial", stops: [{ color: "#1d0709", at: 0 }, { color: "#050203", at: 100 }] },
    }, { in: anim("none", 0), out: anim("none", 0) }),
    text("title", "{title}", CX, 280, 1400, 80, {
      fontFamily: "Orbitron", fontWeight: 700, fontSize: 46, letterSpacing: 14, color: "#ff5560", textTransform: "uppercase",
    }),
    text("time", "{sign}{tmm}", CX, 560, 1760, 380, {
      color: "#ff2a3a",
      segment: { thickness: 11, gap: 2.2, spacing: 20, slant: 0, offColor: "#ff2a3a", offOpacity: 0.1, glow: 14 },
    }, { in: anim("fade", 700, 200), loop: { preset: "pulse", duration: 3600 } }),
    text("subtitle", "{subtitle}", CX, 830, 1400, 70, {
      fontFamily: "Orbitron", fontWeight: 500, fontSize: 30, letterSpacing: 10, color: "rgba(255,120,130,0.8)", textTransform: "uppercase",
    }),
  ]);
}

// ── 6 · Retro parchment ────────────────────────────────────────────────────
function retroParchment(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, {
      gradient: { type: "radial", stops: [{ color: "#f3e7c9", at: 0 }, { color: "#d8c295", at: 100 }] },
    }, { in: anim("none", 0), out: anim("none", 0) }),
    box("frame", CX, CY, 1560, 760, { borderWidth: 6, borderColor: "#7a1410", radius: 10 }, { in: anim("grow-x", 700) }),
    box("frame-inner", CX, CY, 1520, 720, { borderWidth: 2, borderColor: "#7a1410", radius: 6 }, { in: anim("grow-x", 700, 120) }),
    text("title", "{title}", CX, 330, 1300, 90, {
      fontFamily: "Cinzel", fontWeight: 700, fontSize: 56, letterSpacing: 12, color: "#7a1410", textTransform: "uppercase",
    }),
    text("time", "{sign}{tm}", CX, 570, 1300, 330, {
      color: "#8a1712",
      segment: { thickness: 13, gap: 2.4, spacing: 20, slant: 4, offColor: "#8a1712", offOpacity: 0.07 },
    }, { in: anim("scale", 600, 200) }),
    text("subtitle", "{subtitle}", CX, 790, 1300, 70, {
      fontFamily: "Cinzel", fontWeight: 600, fontSize: 38, letterSpacing: 8, color: "#7a1410", textTransform: "uppercase",
    }),
  ]);
}

// ── 7 · Bold outline on purple ─────────────────────────────────────────────
function outlinePurple(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, {
      gradient: { type: "linear", angle: 150, stops: [{ color: "#7c3aed", at: 0 }, { color: "#4c1d95", at: 100 }] },
    }, { in: anim("none", 0), out: anim("none", 0) }),
    box("card", CX, CY, 1240, 620, { fill: "#ffffff", radius: 70, shadow: "0 30px 80px rgba(20,0,60,0.45)" }, { in: anim("pop", 600) }),
    text("title", "{title}", CX, 330, 1000, 70, {
      fontFamily: "Montserrat", fontWeight: 700, fontSize: 40, letterSpacing: 10, color: "#6d28d9", textTransform: "uppercase",
    }),
    text("time", "{sign}{tm}", CX, 560, 1100, 320, {
      fontFamily: "Montserrat", fontWeight: 900, fontSize: 280, color: "#ffffff", textShadow: outlineShadow("#6d28d9", 6),
    }, { in: anim("scale", 600, 250) }),
    text("subtitle", "{subtitle}", CX, 770, 1000, 60, {
      fontFamily: "Montserrat", fontWeight: 600, fontSize: 34, letterSpacing: 8, color: "#6d28d9", textTransform: "uppercase",
    }),
  ]);
}

// ── 8 · StageTimer style ───────────────────────────────────────────────────
function stageTimer(): ThemeLayout {
  const trackW = 1500;
  return countdownLayout([
    box("bg", CX, CY, W, H, { fill: "#08080a" }, { in: anim("none", 0), out: anim("none", 0) }),
    text("title", "{name}", 210, 130, 900, 80, {
      fontFamily: "Inter", fontWeight: 600, fontSize: 46, color: "#8d8d98", align: "left",
    }, { anchor: "top-left", in: anim("fade", 400) }),
    text("time", "{sign}{tm}", CX, 520, 1700, 520, {
      fontFamily: "Inter", fontWeight: 800, fontSize: 440, color: "#ffffff", letterSpacing: -6,
    }, { in: anim("fade", 500, 100) }),
    box("track", CX, 860, trackW, 34, { fill: "#222228", radius: 17 }, { in: anim("grow-x", 600, 200) }),
    box("zones", 0, 0, trackW, 34, {
      radius: 17, progress: "zones", warnColors: { green: "#22c55e", yellow: "#f59e0b", red: "#ef4444" },
    }, { anchor: "top-left", parentId: "track", opacity: 0.4, in: anim("none", 0), out: anim("none", 0) }),
    box("elapsed", 0, 0, trackW, 34, {
      radius: 17, progress: "elapsed", warn: "fill", warnColors: { green: "#22c55e", yellow: "#f59e0b", red: "#ef4444" },
    }, { anchor: "top-left", parentId: "track", in: anim("none", 0), out: anim("none", 0) }),
    text("subtitle", "{speaker}", CX, 960, 1500, 60, {
      fontFamily: "Inter", fontWeight: 500, fontSize: 38, color: "#9a9aa6",
    }),
  ]);
}

// ── 9 · Welcome card ────────────────────────────────
function welcomeCard(bg: { stops: Array<{ color: string; at: number }>; angle?: number; type?: "linear" | "radial" }, accent: string): ThemeLayout {
  const layers = [
    box("bg", CX, CY, W, H, { gradient: { type: bg.type ?? "linear", angle: bg.angle ?? 160, stops: bg.stops } }, {
      in: anim("none", 0), out: anim("none", 0),
    }),
  ];
  layers.push(
    box("card", CX, CY, 1180, 640, {
      fill: "rgba(10,10,20,0.55)", radius: 36, borderWidth: 2, borderColor: "rgba(255,255,255,0.18)",
      backdropBlur: 0, shadow: "0 30px 90px rgba(0,0,0,0.5)",
    }, { in: anim("pop", 600) }),
    text("title", "{title}", CX, 340, 1000, 110, {
      fontFamily: "Montserrat", fontWeight: 800, fontSize: 88, letterSpacing: 14, color: "#ffffff", textTransform: "uppercase",
    }, { in: anim("slide-down", 500, 250) }),
    line("rule", CX, 420, 220, 6, accent, { in: anim("grow-x", 500, 350) }),
    text("time", "{sign}{tm}", CX, 575, 1000, 260, {
      fontFamily: "Montserrat", fontWeight: 900, fontSize: 230, color: accent, warn: "text",
      warnColors: { green: accent, yellow: "#facc15", red: "#ff5a5a" },
    }, { in: anim("scale", 600, 400) }),
    text("subtitle", "{subtitle}", CX, 780, 1000, 80, {
      fontFamily: "Montserrat", fontWeight: 600, fontSize: 46, letterSpacing: 10, color: "rgba(255,255,255,0.92)", textTransform: "uppercase",
    }, { in: anim("fade", 500, 550) }),
  );
  return countdownLayout(layers);
}

// ── 12 · Brush script in a double circle ───────────────────────────────────
function brushCircle(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, {
      gradient: { type: "linear", angle: 170, stops: [{ color: "#1d2a3a", at: 0 }, { color: "#0c1119", at: 100 }] },
    }, { in: anim("none", 0), out: anim("none", 0) }),
    box("shade", CX, CY, W, H, { fill: "rgba(0,0,0,0.28)" }, { in: anim("none", 0), out: anim("none", 0) }),
    box("ring-outer", CX, CY, 940, 940, { radius: 9999, borderWidth: 6, borderColor: "#ffffff" }, { in: anim("pop", 650) }),
    box("ring-inner", CX, CY, 872, 872, { radius: 9999, borderWidth: 3, borderColor: "rgba(255,255,255,0.8)" }, { in: anim("pop", 650, 100) }),
    // The script leans past its own box, so the box stays well inside the inner ring (872 across).
    text("time", "{sign}{tm}", CX, CY - 12, 620, 400, {
      fontFamily: "Kaushan Script", fontWeight: 400, fontSize: 330, color: "#ffffff", textShadow: "0 6px 30px rgba(0,0,0,0.5)",
    }, { in: anim("scale", 600, 300) }),
    text("subtitle", "{subtitle}", CX, CY + 282, 600, 76, {
      fontFamily: "Montserrat", fontWeight: 600, fontSize: 42, letterSpacing: 13, color: "rgba(255,255,255,0.9)", textTransform: "uppercase",
    }, { in: anim("fade", 500, 500) }),
    text("title", "{title}", CX, CY - 334, 600, 76, {
      fontFamily: "Montserrat", fontWeight: 700, fontSize: 44, letterSpacing: 15, color: "rgba(255,255,255,0.95)", textTransform: "uppercase",
    }, { in: anim("fade", 500, 500) }),
  ]);
}

// ── Flip clock, light ──────────────────────────────────────────────────────
function flipClockLight(): ThemeLayout {
  // The dark Flip Clock's twin, built for a white church screen: three units
  // only (days / hours / minutes), the way the printed flip clocks read.
  const units: Array<[string, string, string]> = [
    ["days", "{dd}", "DAYS"],
    ["hours", "{hh}", "HOURS"],
    ["mins", "{mm}", "MINUTES"],
  ];
  const cardW = 330;
  const cardH = 360;
  const step = 470;
  const x0 = CX - step;
  const layers = [
    box("bg", CX, CY, W, H, { fill: "#ffffff" }, { in: anim("none", 0), out: anim("none", 0) }),
    text("title", "{title}", CX, 180, 1500, 110, {
      fontFamily: "Montserrat", fontWeight: 800, fontSize: 76, letterSpacing: 16, color: "#1c1c1e", textTransform: "uppercase",
    }, { in: anim("slide-down", 600, 100) }),
  ];
  units.forEach(([id, token, label], i) => {
    const x = x0 + step * i;
    layers.push(
      box(`${id}-card`, x, CY, cardW, cardH, {
        radius: 26,
        shadow: "0 14px 30px rgba(0,0,0,0.16)",
        gradient: {
          type: "linear",
          angle: 180,
          stops: [
            { color: "#ffffff", at: 0 },
            { color: "#f4f4f5", at: 49.5 },
            { color: "#e4e4e7", at: 50.5 },
            { color: "#f7f7f8", at: 100 },
          ],
        },
      }, { in: anim("pop", 500, 150 + i * 90) }),
      text(`${id}-num`, token, x, CY, cardW - 24, cardH - 44, {
        fontFamily: "Montserrat", fontWeight: 800, fontSize: 250, color: "#232326", flip: true,
      }, { in: anim("fade", 400, 350 + i * 90) }),
      // The hinge: a hairline across the fold with a cap at each end, which is
      // what makes a flip clock read as one even while it is standing still.
      line(`${id}-split`, x, CY, cardW, 4, "#9a9aa2", { in: anim("none", 0), out: anim("none", 0) }),
      box(`${id}-pin-l`, x - cardW / 2, CY, 26, 44, { radius: 6, fill: "#c9c9d0" }, { in: anim("none", 0), out: anim("none", 0) }),
      box(`${id}-pin-r`, x + cardW / 2, CY, 26, 44, { radius: 6, fill: "#c9c9d0" }, { in: anim("none", 0), out: anim("none", 0) }),
      text(`${id}-label`, label, x, CY + 265, cardW + 80, 64, {
        fontFamily: "Montserrat", fontWeight: 700, fontSize: 42, letterSpacing: 6, color: "#1c1c1e",
      }, { in: anim("fade", 400, 450 + i * 90) }),
    );
  });
  return countdownLayout(layers);
}

// ── Circle, teal ───────────────────────────────────────────────────────────
function circleTeal(): ThemeLayout {
  // The ring empties as the clock runs: it sweeps anticlockwise from a full
  // circle down to nothing, over a faint track so the full circle still reads.
  const ring = "#17505c";
  const bokeh = (id: string, x: number, y: number, d: number, a: number) =>
    box(id, x, y, d, d, { radius: 9999, fill: `rgba(255,255,255,${a})` }, { in: anim("fade", 700), out: anim("none", 0) });
  return countdownLayout([
    box("bg", CX, CY, W, H, {
      gradient: { type: "radial", stops: [{ color: "#f2f4f4", at: 0 }, { color: "#dfe4e4", at: 100 }] },
    }, { in: anim("none", 0), out: anim("none", 0) }),
    bokeh("b1", 300, 240, 260, 0.55),
    bokeh("b2", 1640, 300, 200, 0.45),
    bokeh("b3", 250, 860, 300, 0.5),
    bokeh("b4", 1700, 840, 240, 0.42),
    bokeh("b5", 980, 150, 150, 0.38),
    box("ring", CX, CY, 760, 760, {
      radius: 9999, borderWidth: 46, borderColor: ring,
      progress: "arc-remaining", arcTrack: "rgba(23,80,92,0.14)",
    }, { in: anim("pop", 650) }),
    text("time", "{sign}{tm}", CX, CY, 560, 300, {
      fontFamily: "Montserrat", fontWeight: 700, fontSize: 250, color: ring,
    }, { in: anim("scale", 600, 250) }),
    text("title", "{title}", CX, CY - 470, 1200, 90, {
      fontFamily: "Montserrat", fontWeight: 700, fontSize: 52, letterSpacing: 14, color: ring, textTransform: "uppercase",
    }, { in: anim("fade", 500, 450) }),
    text("subtitle", "{subtitle}", CX, CY + 470, 1200, 80, {
      fontFamily: "Montserrat", fontWeight: 600, fontSize: 40, letterSpacing: 10, color: "rgba(23,80,92,0.75)", textTransform: "uppercase",
    }, { in: anim("fade", 500, 500) }),
  ]);
}

// ── 13 · Red stamp on parchment ────────────────────────────────────────────
function stamp(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, {
      gradient: { type: "radial", stops: [{ color: "#f1e4c4", at: 0 }, { color: "#cdb685", at: 100 }] },
    }, { in: anim("none", 0), out: anim("none", 0) }),
    box("stamp-frame", CX, CY, 1180, 560, { borderWidth: 14, borderColor: "#b3261e", radius: 18 }, { rotation: -4, opacity: 0.92, in: anim("scale", 450) }),
    box("stamp-frame-inner", CX, CY, 1120, 500, { borderWidth: 4, borderColor: "#b3261e", radius: 12 }, { rotation: -4, opacity: 0.92, in: anim("scale", 450, 80) }),
    text("title", "{title}", CX, 372, 900, 100, {
      fontFamily: "Anton", fontWeight: 400, fontSize: 78, letterSpacing: 10, color: "#b3261e", textTransform: "uppercase", roughen: 3,
    }, { rotation: -4, opacity: 0.92, in: anim("fade", 400, 250) }),
    text("time", "{sign}{tm}", CX, 560, 1000, 340, {
      fontFamily: "Anton", fontWeight: 400, fontSize: 320, color: "#b3261e", roughen: 3, warn: "text",
      warnColors: { green: "#b3261e", yellow: "#c26a00", red: "#e11d2e" },
    }, { rotation: -4, opacity: 0.92, in: anim("scale", 450, 250) }),
    text("subtitle", "{subtitle}", CX, 750, 900, 70, {
      fontFamily: "Anton", fontWeight: 400, fontSize: 50, letterSpacing: 10, color: "#b3261e", textTransform: "uppercase", roughen: 3,
    }, { rotation: -4, opacity: 0.92, in: anim("fade", 400, 400) }),
  ]);
}

// ── 14 · Split panel (black grid + angled colour panel) ────────────────────
// Headline words typed between asterisks take the accent colour: "*Starting* soon".
// ── Top and bottom text ────────────────────────────────────────────────────
// Every design below leaves room for a line above and a line below the timer. They read the
// Top text / Bottom text boxes in the Dock editor ({title} / {subtitle}) and vanish when left
// empty, so a design looks the way it was drawn until someone types in them.
const topText = (y: number, style: LayerStyle) =>
  text("title", "{title}", CX, y, 1500, 110, style, { name: "Top text", in: anim("fade", 500, 300) });
const bottomText = (y: number, style: LayerStyle) =>
  text("subtitle", "{subtitle}", CX, y, 1500, 110, style, { name: "Bottom text", in: anim("fade", 500, 400) });

const still = { in: anim("none", 0), out: anim("none", 0) };

// ── Blue ring: an arc that is used up, a bold number inside ────────────────
function ringBlue(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, { fill: "#000000" }, still),
    box("ring", CX, CY, 734, 734, { dial: { kind: "ring", color: "#0090fd", thickness: 19.5, direction: "cw" } }, {
      name: "Ring", in: anim("fade", 500),
    }),
    text("time", "{sign}{ts}", CX, CY, 440, 300, {
      fontFamily: "Montserrat", fontWeight: 800, fontSize: 210, lineHeight: 1, color: "#ffffff",
    }, { name: "Timer", in: anim("fade", 500, 200) }),
    topText(96, { fontFamily: "Montserrat", fontWeight: 600, fontSize: 50, letterSpacing: 12, color: "#ffffff", textTransform: "uppercase" }),
    bottomText(986, { fontFamily: "Montserrat", fontWeight: 600, fontSize: 44, letterSpacing: 10, color: "rgba(255,255,255,0.8)", textTransform: "uppercase" }),
  ]);
}

// ── White tick dial: sixty ticks that shrink away one a second ─────────────
function dialWhite(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, { fill: "#000000" }, still),
    box("dial", CX, CY, 738, 738, {
      dial: { kind: "ticks", color: "#fcfcfc", count: 60, thickness: 2, length: 19.7, round: true, direction: "cw", holdMs: 330, fadeMs: 570 },
    }, { name: "Ticks", in: anim("fade", 500) }),
    text("time", "{sign}{ts}", CX, CY, 420, 320, {
      fontFamily: "Barlow Condensed", fontWeight: 300, fontSize: 290, lineHeight: 1, color: "#ffffff",
    }, { name: "Timer", in: anim("fade", 500, 200) }),
    topText(92, { fontFamily: "Barlow Condensed", fontWeight: 400, fontSize: 60, letterSpacing: 14, color: "#ffffff", textTransform: "uppercase" }),
    bottomText(988, { fontFamily: "Barlow Condensed", fontWeight: 400, fontSize: 54, letterSpacing: 12, color: "rgba(255,255,255,0.75)", textTransform: "uppercase" }),
  ]);
}

// ── Green tick dial with an LCD number: a hundred and twenty fine ticks ────
function dialGreen(): ThemeLayout {
  const green = "#8bfb52";
  return countdownLayout([
    box("bg", CX, CY, W, H, { fill: "#000000" }, still),
    box("dial", CX, CY, 727, 727, {
      dial: { kind: "ticks", color: green, count: 120, thickness: 0.9, length: 18.9, direction: "ccw", holdMs: 300, fadeMs: 300, taper: true },
    }, { name: "Ticks", in: anim("fade", 500) }),
    text("time", "{sign}{ts}", CX, CY, 300, 210, {
      color: green,
      segment: { thickness: 13, gap: 2, spacing: 22, digitWidth: 42, offOpacity: 0 },
    }, { name: "Timer", in: anim("fade", 500, 200) }),
    topText(92, { fontFamily: "Orbitron", fontWeight: 600, fontSize: 44, letterSpacing: 12, color: green, textTransform: "uppercase" }),
    bottomText(988, { fontFamily: "Orbitron", fontWeight: 500, fontSize: 38, letterSpacing: 10, color: "rgba(139,251,82,0.75)", textTransform: "uppercase" }),
  ]);
}

// ── Black LCD on white, with a ticked strip that fills from the middle ─────
function lcdBar(): ThemeLayout {
  return countdownLayout([
    box("bg", CX, CY, W, H, { fill: "#fdfdfd" }, still),
    text("time", "{sign}{mt}:{ss}", CX, 540, 940, 255, {
      color: "#000000",
      segment: { thickness: 12, gap: 2.4, spacing: 38, digitWidth: 64, colonSpacing: 1, colonShape: "square", offColor: "#000000", offOpacity: 0.06 },
    }, { name: "Timer", in: anim("fade", 500, 200) }),
    // 5.5px lit, 8.2px dark, like the strip in the original; it grows outwards from the centre as time passes.
    box("strip", CX, 746, 830, 17, {
      fill: "#000000", progress: "elapsed", barFrom: "center", stripes: { on: 5.5, off: 8.2 },
    }, { name: "Progress strip", in: anim("fade", 500, 300) }),
    topText(290, { fontFamily: "Montserrat", fontWeight: 600, fontSize: 48, letterSpacing: 12, color: "#222222", textTransform: "uppercase" }),
    bottomText(890, { fontFamily: "Montserrat", fontWeight: 500, fontSize: 42, letterSpacing: 10, color: "#4a4a4a", textTransform: "uppercase" }),
  ]);
}

// ── Timecode: minutes, seconds and the frames running past ─────────────────
function timecodeBold(): ThemeLayout {
  const ink = "#fefcff";
  const digits: LayerStyle = { fontFamily: "Bebas Neue", fontWeight: 400, fontSize: 385, lineHeight: 1, color: ink };
  const dot = (id: string, x: number, y: number) =>
    box(id, x, y, 70, 70, { fill: ink, radius: 9999 }, { name: "Colon dot", in: anim("fade", 500, 250) });
  return countdownLayout([
    box("bg", CX, CY, W, H, { fill: "#000000" }, still),
    topText(353, { fontFamily: "Montserrat", fontWeight: 500, fontSize: 82, letterSpacing: 1, color: ink, textTransform: "uppercase" }),
    text("minutes", "{fmt}", 484, 604, 330, 400, digits, { name: "Minutes", in: anim("fade", 500, 200) }),
    dot("colon-1a", 725, 540),
    dot("colon-1b", 725, 670),
    text("seconds", "{fss}", 962, 604, 330, 400, digits, { name: "Seconds", in: anim("fade", 500, 200) }),
    dot("colon-2a", 1203, 540),
    dot("colon-2b", 1203, 670),
    text("frames", "{ff}", 1440, 604, 330, 400, { ...digits, subsecond: true }, { name: "Frames", in: anim("fade", 500, 200) }),
    bottomText(880, { fontFamily: "Montserrat", fontWeight: 500, fontSize: 56, letterSpacing: 8, color: "rgba(254,252,255,0.8)", textTransform: "uppercase" }),
  ]);
}

// ── Tech clock: wide digits, a colon that breathes ─────────────────────────
function techPulse(): ThemeLayout {
  const ink = "#ebe9ec";
  const digits: LayerStyle = { fontFamily: "Rajdhani", fontWeight: 700, fontSize: 330, lineHeight: 1, color: ink, letterSpacing: 4 };
  const dot = (id: string, y: number) =>
    box(id, CX, y, 24, 24, { fill: ink }, { name: "Colon dot", in: anim("fade", 500, 250) });
  const a = dot("colon-a", 492);
  const b = dot("colon-b", 590);
  a.style.blink = true;
  b.style.blink = true;
  return countdownLayout([
    box("bg", CX, CY, W, H, { fill: "#000000" }, still),
    topText(250, { fontFamily: "Rajdhani", fontWeight: 600, fontSize: 56, letterSpacing: 16, color: "rgba(235,233,236,0.85)", textTransform: "uppercase" }),
    text("minutes", "{sign}{mt}", 647, 540, 420, 400, digits, { name: "Minutes", in: anim("fade", 500, 200) }),
    a,
    b,
    text("seconds", "{ss}", 1273, 540, 420, 400, digits, { name: "Seconds", in: anim("fade", 500, 200) }),
    bottomText(830, { fontFamily: "Rajdhani", fontWeight: 600, fontSize: 52, letterSpacing: 14, color: "rgba(235,233,236,0.7)", textTransform: "uppercase" }),
  ]);
}

// ── Cyan digital: glowing LCD digits over HOUR / MINS / SECS ───────────────
function lcdCyan(): ThemeLayout {
  const cyan = "#29fcfb";
  const seg = { thickness: 12, gap: 2.2, spacing: 23, digitWidth: 59, offColor: cyan, offOpacity: 0.05, glow: 9 };
  const group = (id: string, token: string, x: number) =>
    text(id, token, x, 484, 378, 284, { color: cyan, segment: seg }, { name: id, in: anim("fade", 500, 200) });
  const square = (id: string, x: number, y: number) =>
    box(id, x, y, 31, 31, { fill: cyan, shadow: `0 0 16px ${cyan}` }, { name: "Colon dot", in: anim("fade", 500, 250) });
  const label = (id: string, word: string, x: number) =>
    text(id, word, x, 764, 420, 120, {
      fontFamily: "Rajdhani", fontWeight: 700, fontSize: 118, lineHeight: 1, color: cyan, textShadow: `0 0 14px rgba(41,252,251,0.6)`,
    }, { name: word, in: anim("fade", 500, 400) });
  return countdownLayout([
    box("bg", CX, CY, W, H, {
      gradient: { type: "radial", stops: [{ color: "#07302c", at: 0 }, { color: "#02201c", at: 55 }, { color: "#000b0b", at: 100 }] },
    }, still),
    topText(190, { fontFamily: "Rajdhani", fontWeight: 600, fontSize: 60, letterSpacing: 16, color: cyan, textTransform: "uppercase" }),
    group("hours", "{hh}", 423),
    square("colon-1a", 692, 420),
    square("colon-1b", 692, 548),
    group("minutes", "{mm}", 957),
    square("colon-2a", 1223, 420),
    square("colon-2b", 1223, 548),
    group("seconds", "{ss}", 1494),
    label("label-hour", "HOUR", 448),
    label("label-mins", "MINS", 982),
    label("label-secs", "SECS", 1505),
    bottomText(930, { fontFamily: "Rajdhani", fontWeight: 600, fontSize: 52, letterSpacing: 14, color: "rgba(41,252,251,0.75)", textTransform: "uppercase" }),
  ]);
}

/**
 * Designs that used to ship and have been taken out. Countdowns already saved
 * from one are retired on sight, so a removed design does not linger in a
 * church's list long after it left the picker.
 */
export const RETIRED_PRESET_IDS: ReadonlySet<string> = new Set(["red-blocks", "split-panel"]);

export const COUNTDOWN_PRESETS: CountdownPreset[] = [
  {
    id: "minimal-black",
    name: "Minimal Black",
    description: "Large worn white digits on plain black.",
    accent: "#000000",
    layout: minimalBlack(),
    sample: sample({ value: 300, durationSeconds: 300, title: "", subtitle: "" }),
  },
  {
    id: "flip-clock",
    name: "Flip Clock",
    description: "Days, hours, minutes and seconds on flipping cards.",
    accent: "#3a3a3f",
    layout: flipClock(),
    sample: sample({ value: 2 * 86400 + 3 * 3600 + 4 * 60 + 5, durationSeconds: 0, warnYellowSeconds: 0, warnRedSeconds: 0, title: "Coming Soon", subtitle: "" }),
  },
  {
    id: "flip-clock-light",
    name: "Flip Clock Light",
    description: "Days, hours and minutes on white flipping cards.",
    accent: "#232326",
    layout: flipClockLight(),
    sample: sample({ value: 3 * 86400 + 20 * 3600 + 15 * 60, durationSeconds: 0, warnYellowSeconds: 0, warnRedSeconds: 0, title: "Starting soon", subtitle: "" }),
  },
  {
    id: "circle-teal",
    name: "Teal Circle",
    description: "Time inside a thick teal ring on a soft light background.",
    accent: "#17505c",
    layout: circleTeal(),
    sample: sample({ value: 57, durationSeconds: 60, warnYellowSeconds: 0, warnRedSeconds: 0, title: "Starting soon", subtitle: "" }),
  },
  {
    id: "segment-coral",
    name: "7-Segment Coral",
    description: "White seven-segment digits on coral.",
    accent: "#f2503f",
    layout: segmentCoral(),
    sample: sample({ value: 599, durationSeconds: 600, title: "Countdown", subtitle: "Until we begin" }),
  },
  {
    id: "led-white",
    name: "Red LED on White",
    description: "Clean LED readout with unlit segments showing.",
    accent: "#e11d2e",
    layout: ledWhite(),
    sample: sample({ value: 595, durationSeconds: 600, title: "Countdown", subtitle: "Until we begin" }),
  },
  {
    id: "led-glow",
    name: "Glowing LED",
    description: "Six glowing red digits on black.",
    accent: "#ff2a3a",
    layout: ledGlow(),
    sample: sample({ value: 595, durationSeconds: 600, title: "Countdown", subtitle: "Until we begin" }),
  },
  {
    id: "retro-parchment",
    name: "Retro Parchment",
    description: "Dark red segments inside a framed parchment.",
    accent: "#8a1712",
    layout: retroParchment(),
    sample: sample({ value: 297, durationSeconds: 300, title: "Countdown", subtitle: "Until we begin" }),
  },
  {
    id: "outline-purple",
    name: "Purple Outline",
    description: "Bold outlined digits in a white rounded card.",
    accent: "#6d28d9",
    layout: outlinePurple(),
    sample: sample({ value: 297, durationSeconds: 300, title: "Starting in", subtitle: "" }),
  },
  {
    id: "stage-timer",
    name: "Stage Timer",
    description: "Huge white digits with a green / amber / red progress bar.",
    accent: "#22c55e",
    layout: stageTimer(),
    sample: sample({ value: 298, durationSeconds: 300, title: "Timer 1", subtitle: "Speaker name" }),
  },
  {
    id: "welcome-crimson",
    name: "Welcome · Crimson",
    description: "Welcome card on a deep crimson background.",
    accent: "#ffd27a",
    layout: welcomeCard({ stops: [{ color: "#8a1228", at: 0 }, { color: "#2a0610", at: 100 }] }, "#ffd27a"),
    sample: sample(),
  },
  {
    id: "brush-circle",
    name: "Brush Circle",
    description: "Hand-lettered time inside a double circle.",
    accent: "#ffffff",
    layout: brushCircle(),
    sample: sample({ value: 299, durationSeconds: 300, title: "Starting in", subtitle: "Minutes" }),
  },
  {
    id: "stamp",
    name: "Rubber Stamp",
    description: "Distressed red stamp on parchment.",
    accent: "#b3261e",
    layout: stamp(),
    sample: sample({ value: 300, durationSeconds: 300, title: "Time left", subtitle: "Minutes" }),
  },
  {
    id: "ring-blue",
    name: "Blue Ring",
    description: "A bold number in a blue ring that is used up as time runs out.",
    accent: "#0090fd",
    layout: ringBlue(),
    sample: sample({ value: 57, durationSeconds: 60, warnYellowSeconds: 0, warnRedSeconds: 0, title: "Starting soon", subtitle: "" }),
  },
  {
    id: "dial-white",
    name: "Tick Dial",
    description: "Sixty white ticks that shrink away one by one around a thin number.",
    accent: "#fcfcfc",
    layout: dialWhite(),
    sample: sample({ value: 53, durationSeconds: 60, warnYellowSeconds: 0, warnRedSeconds: 0, title: "Starting soon", subtitle: "" }),
  },
  {
    id: "dial-green",
    name: "Green Tick Dial",
    description: "A hundred and twenty fine green ticks around an LCD number.",
    accent: "#8bfb52",
    layout: dialGreen(),
    sample: sample({ value: 47, durationSeconds: 60, warnYellowSeconds: 0, warnRedSeconds: 0, title: "Starting soon", subtitle: "" }),
  },
  {
    id: "lcd-bar",
    name: "LCD Progress",
    description: "Black LCD digits on white with a ticked strip that fills from the middle.",
    accent: "#000000",
    layout: lcdBar(),
    sample: sample({ value: 150, durationSeconds: 300, warnYellowSeconds: 0, warnRedSeconds: 0, title: "Starting soon", subtitle: "" }),
  },
  {
    id: "timecode-bold",
    name: "Timecode Clock",
    description: "Tall white digits with the frames running past, over a line of text.",
    accent: "#fefcff",
    layout: timecodeBold(),
    sample: sample({ value: 292, durationSeconds: 300, warnYellowSeconds: 0, warnRedSeconds: 0, title: "Starting soon", subtitle: "" }),
  },
  {
    id: "tech-pulse",
    name: "Tech Clock",
    description: "Wide techno digits with a colon that fades in and out.",
    accent: "#ebe9ec",
    layout: techPulse(),
    sample: sample({ value: 1780, durationSeconds: 1800, warnYellowSeconds: 0, warnRedSeconds: 0, title: "", subtitle: "" }),
  },
  {
    id: "lcd-cyan",
    name: "Cyan Digital",
    description: "Glowing cyan LCD hours, minutes and seconds with their labels.",
    accent: "#29fcfb",
    layout: lcdCyan(),
    sample: sample({ value: 3500, durationSeconds: 3600, warnYellowSeconds: 0, warnRedSeconds: 0, title: "", subtitle: "" }),
  },
];

export function countdownPresetById(id: string | undefined | null): CountdownPreset | undefined {
  return COUNTDOWN_PRESETS.find((p) => p.id === id);
}

export const DEFAULT_COUNTDOWN_PRESET_ID = "minimal-black";
