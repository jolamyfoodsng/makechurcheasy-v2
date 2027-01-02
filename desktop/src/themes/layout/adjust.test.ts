import { SPLIT_CHAPTER } from "./presets";
import { describe, expect, it } from "vitest";
import { applyLayoutAdjust, isLayoutAdjustDefault, layoutDesignFontSizes, layoutHeadingAlignOf, layoutTextAlignOf, layoutVerseStyle, pickLayoutAdjust, readLayoutAdjust, readLayoutBackdrop, resolveBackdropMediaUrl } from "./adjust";
import type { LayerAnimation, ThemeLayout } from "./types";

// Every layer needs an "in" and an "out" animation; these tests don't care which.
const NO_ANIM = { preset: "none", duration: 0, delay: 0, easing: "out-cubic" } as const satisfies LayerAnimation;
const anim = { in: NO_ANIM, out: NO_ANIM };

const LT: ThemeLayout = {
  version: 1,
  format: "lower-third",
  swap: "content",
  layers: [
    { id: "band", name: "Band", type: "box", anchor: "top-left", x: 0, y: 800, w: 1920, h: 200, style: {}, ...anim },
    { id: "verse", name: "Verse", type: "text", parentId: "band", content: "{text}", anchor: "top-left", x: 20, y: 20, w: 1800, h: 150, style: { fontSize: 50, minFontSize: 24 }, ...anim },
    { id: "ref", name: "Reference", type: "text", content: "{reference}", anchor: "top-left", x: 40, y: 760, w: 600, h: "auto", style: { fontSize: 30 }, ...anim },
    { id: "fixed", name: "Fixed", type: "text", content: "LIVE", anchor: "top-left", x: 0, y: 0, w: 100, h: "auto", style: { fontSize: 20 }, ...anim },
  ],
};

describe("layout adjust", () => {
  it("returns the same layout when nothing is changed", () => {
    expect(applyLayoutAdjust(LT, {})).toBe(LT);
    expect(isLayoutAdjustDefault({})).toBe(true);
  });

  it("scales verse and reference separately and leaves fixed text alone", () => {
    const out = applyLayoutAdjust(LT, { layoutTextScale: 150, layoutRefScale: 200 });
    const by = (id: string) => out.layers.find((l) => l.id === id)!;
    expect(by("verse").style.fontSize).toBe(75);
    expect(by("verse").style.minFontSize).toBe(36);
    expect(by("ref").style.fontSize).toBe(60);
    expect(by("fixed").style.fontSize).toBe(20);
  });

  it("reads the sizes set in the theme editor, so the Dock can show the real size", () => {
    expect(layoutDesignFontSizes(LT)).toEqual({ text: 50, reference: 30 });
    expect(layoutDesignFontSizes(null)).toEqual({ text: undefined, reference: undefined });
    // The Dock's 95% of the editor's 50 px is the 48 px the overlay draws.
    const out = applyLayoutAdjust(LT, { layoutTextScale: 95 });
    expect(out.layers.find((l) => l.id === "verse")!.style.fontSize).toBe(Math.round(50 * 0.95));
  });

  it("moves only top-level layers of a lower third", () => {
    const out = applyLayoutAdjust(LT, { layoutOffsetY: -100 });
    expect(out.layers.find((l) => l.id === "band")!.y).toBe(700);
    expect(out.layers.find((l) => l.id === "verse")!.y).toBe(20);
    const fs = applyLayoutAdjust({ ...LT, format: "fullscreen" }, { layoutOffsetY: -100 });
    expect(fs.layers.find((l) => l.id === "band")!.y).toBe(800);
  });

  it("clamps values and only picks the fields that are set", () => {
    expect(readLayoutAdjust({ layoutTextScale: 999, layoutOffsetY: -9999 })).toEqual({
      layoutTextScale: 200,
      layoutRefScale: 100,
      layoutLineHeight: 100,
      layoutOffsetY: -400,
    });
    expect(pickLayoutAdjust({ fontSize: 40, layoutRefScale: 120 })).toEqual({ layoutRefScale: 120 });
  });
});

const FS: ThemeLayout = {
  version: 1,
  format: "fullscreen",
  swap: "content",
  layers: [
    { id: "bg", name: "Background", type: "box", anchor: "top-left", x: 0, y: 0, w: 1920, h: 1080, style: { fill: "#123456" }, ...anim },
    { id: "glow", name: "Glow", type: "box", anchor: "center", x: 960, y: 540, w: 600, h: 600, style: { fill: "#fff" }, ...anim },
    { id: "verse", name: "Verse", type: "text", content: "{text}", anchor: "center", x: 960, y: 540, w: 1500, h: 600, style: { fontSize: 80 }, ...anim },
  ],
};

describe("layout backdrop (Dock background for full-screen layer themes)", () => {
  it("changes nothing for the theme's own background without darkness", () => {
    expect(applyLayoutAdjust(FS, { backgroundType: "theme" })).toBe(FS);
    expect(applyLayoutAdjust(FS, {})).toBe(FS);
  });

  it("replaces the full-canvas background layer with the picked image", () => {
    const out = applyLayoutAdjust(FS, { backgroundType: "image", backgroundImage: "/uploads/church.jpg" });
    expect(out.layers[0].id).toBe("mce-backdrop");
    expect(out.layers[0].type).toBe("image");
    expect(out.layers[0].style.src).toBe("/uploads/church.jpg");
    expect(out.layers.find((l) => l.id === "bg")!.hidden).toBe(true);
    expect(out.layers.find((l) => l.id === "glow")!.hidden).toBeUndefined();
    expect(out.layers.find((l) => l.id === "verse")!.hidden).toBeUndefined();
  });

  it("plays a picked video, and a colour or gradient", () => {
    const video = applyLayoutAdjust(FS, { backgroundType: "video", backgroundVideo: "/uploads/loop.mp4" });
    expect(video.layers[0].style.videoSrc).toBe("/uploads/loop.mp4");
    const solid = applyLayoutAdjust(FS, { backgroundType: "color", backgroundColor: "#ff0000" });
    expect(solid.layers[0].style.fill).toBe("#ff0000");
    const grad = applyLayoutAdjust(FS, { backgroundType: "color", backgroundColor: "#ff0000", backgroundColorEnd: "#000000", bgGradientAngle: 90 });
    expect(grad.layers[0].style.gradient?.stops.map((st) => st.color)).toEqual(["#ff0000", "#000000"]);
    expect(grad.layers[0].style.gradient?.angle).toBe(90);
  });

  it("Off hides the theme's background and adds nothing", () => {
    const out = applyLayoutAdjust(FS, { backgroundType: "off", layoutBackdropDarkness: 50 });
    expect(out.layers.length).toBe(FS.layers.length);
    expect(out.layers.find((l) => l.id === "bg")!.hidden).toBe(true);
    // Smaller decorative boxes are part of the background too: only the words are left.
    expect(out.layers.find((l) => l.id === "glow")!.hidden).toBe(true);
    expect(out.layers.find((l) => l.id === "verse")!.hidden).toBeUndefined();
  });

  it("Off also removes inset cards and panels, keeping the words inside them", () => {
    const CARD: ThemeLayout = {
      version: 1,
      format: "fullscreen",
      swap: "content",
      layers: [
        { id: "card", name: "Card", type: "box", anchor: "center", x: 960, y: 540, w: 1640, h: 880, style: { fill: "#ffffff", backdropBlur: 12, shadow: "0 10px 30px #000", borderWidth: 2 }, ...anim },
        { id: "frame", name: "Frame", type: "box", anchor: "center", x: 960, y: 540, w: 1715, h: 956, style: { fill: "#f4f2ec" }, ...anim },
        { id: "logo", name: "Logo", type: "image", anchor: "top-left", x: 40, y: 40, w: 200, h: 100, style: { src: "/uploads/logo.png" }, ...anim },
        { id: "verse", name: "Verse", type: "text", parentId: "card", content: "{text}", anchor: "center", x: 820, y: 440, w: 1400, h: 600, style: { fontSize: 80 }, ...anim },
      ],
    };
    const out = applyLayoutAdjust(CARD, { backgroundType: "off" });
    const by = (id: string) => out.layers.find((l) => l.id === id)!;
    expect(by("frame").hidden).toBe(true);
    expect(by("logo").hidden).toBe(true);
    expect(by("card").hidden).toBeUndefined();
    expect(by("card").style.fill).toBe("transparent");
    expect(by("card").style.backdropBlur).toBeUndefined();
    expect(by("card").style.shadow).toBeUndefined();
    expect(by("card").style.borderWidth).toBeUndefined();
    expect(by("verse").hidden).toBeUndefined();
    // With a background picked, the card stays as the theme drew it.
    expect(applyLayoutAdjust(CARD, { backgroundType: "theme" })).toBe(CARD);
  });

  it("Colour (full screen) drops the theme's cards and panels and fills the page with the colour", () => {
    const CARD: ThemeLayout = {
      version: 1,
      format: "fullscreen",
      swap: "content",
      layers: [
        { id: "card", name: "Card", type: "box", anchor: "center", x: 960, y: 540, w: 1640, h: 880, style: { fill: "#ffffff", shadow: "0 10px 30px #000" }, ...anim },
        { id: "frame", name: "Frame", type: "box", anchor: "center", x: 960, y: 540, w: 1715, h: 956, style: { fill: "#f4f2ec" }, ...anim },
        { id: "verse", name: "Verse", type: "text", parentId: "card", content: "{text}", anchor: "center", x: 820, y: 440, w: 1400, h: 600, style: { fontSize: 80 }, ...anim },
      ],
    };
    const out = applyLayoutAdjust(CARD, { backgroundType: "color", backgroundColor: "#123456" });
    const by = (id: string) => out.layers.find((l) => l.id === id)!;
    expect(by("frame").hidden).toBe(true);
    expect(by("card").hidden).toBe(true);
    // Plain: the words are centred, un-parented, in white on the dark colour.
    expect(by("verse").hidden).toBeUndefined();
    expect(by("verse").parentId).toBeUndefined();
    expect(by("verse").x).toBe(960);
    expect(by("verse").style.align).toBe("center");
    expect(by("verse").style.color).toBe("#ffffff");
    expect(out.layers[0].id).toBe("mce-backdrop");
    expect(out.layers[0].style.fill).toBe("#123456");
  });

  it("Colour drops the pill behind the reference, so white words never sit on a white pill", () => {
    const PILL: ThemeLayout = {
      version: 1,
      format: "fullscreen",
      swap: "content",
      layers: [
        { id: "reference", name: "Reference", type: "text", content: "{reference}", anchor: "top-center", x: 960, y: 112, w: 1200, h: "auto", style: { hug: true, fill: "#ffffff", radius: 999, padding: [12, 34, 12, 34], fontSize: 38, color: "#2b0f5c", maxLines: 1 }, ...anim },
        { id: "verse", name: "Verse", type: "text", content: "{text}", anchor: "top-center", x: 960, y: 220, w: 1800, h: 688, style: { fontSize: 93 }, ...anim },
      ],
    };
    const out = applyLayoutAdjust(PILL, { backgroundType: "color", backgroundColor: "#000000", backgroundColorEnd: "#141d40" });
    const reference = out.layers.find((l) => l.id === "reference")!;
    expect(reference.hidden).toBeUndefined();
    expect(reference.style.color).toBe("#ffffff");
    expect(reference.style.fill).toBeUndefined();
    expect(reference.style.padding).toBeUndefined();
  });

  it("darkness sits right above the theme's own background, below the rest", () => {
    const out = applyLayoutAdjust(FS, { layoutBackdropDarkness: 40 });
    expect(out.layers.map((l) => l.id)).toEqual(["bg", "mce-backdrop-dim", "glow", "verse"]);
    expect(out.layers[1].opacity).toBeCloseTo(0.4);
    expect(out.layers[1].style.fill).toBe("#000000");
  });

  it("darkness goes above a picked background", () => {
    const out = applyLayoutAdjust(FS, { backgroundType: "image", backgroundImage: "/uploads/a.jpg", layoutBackdropDarkness: 60 });
    expect(out.layers.map((l) => l.id).slice(0, 3)).toEqual(["mce-backdrop", "mce-backdrop-dim", "bg"]);
  });

  it("never adds a full-screen background to a lower third (the colour fills its card instead)", () => {
    const out = applyLayoutAdjust(LT, { backgroundType: "color", backgroundColor: "#f00", layoutBackdropDarkness: 80 });
    expect(out.layers.some((l) => l.id.startsWith("mce-backdrop"))).toBe(false);
    expect(out.layers.find((l) => l.id === "band")?.style.fill).toBe("#f00");
  });

  it("falls back to the theme when the picked media is missing or unusable", () => {
    expect(readLayoutBackdrop({ backgroundType: "image", backgroundImage: "" }).kind).toBe("theme");
    expect(readLayoutBackdrop({ backgroundType: "image", backgroundImage: "__FROM_CSS__" }).kind).toBe("theme");
    expect(resolveBackdropMediaUrl("file:///Users/me/Media/loop.mp4")).toBe("/uploads/loop.mp4");
    expect(resolveBackdropMediaUrl("uploads/a b.jpg")).toBe("/uploads/a b.jpg");
    expect(resolveBackdropMediaUrl("https://cdn.example.com/a.mp4")).toBe("https://cdn.example.com/a.mp4");
  });
});

describe("layout adjust: line height and title", () => {
  const TITLED: ThemeLayout = {
    ...LT,
    layers: LT.layers.map((l) => (l.id === "verse" ? { ...l, style: { ...l.style, lineHeight: 1.2 } } : l)),
  };

  it("scales only the verse line spacing (default 1.3 when the theme sets none)", () => {
    const out = applyLayoutAdjust(TITLED, { layoutLineHeight: 150 });
    const by = (id: string) => out.layers.find((l) => l.id === id)!;
    expect(by("verse").style.lineHeight).toBe(1.8);
    expect(by("ref").style.lineHeight).toBeUndefined();
    expect(applyLayoutAdjust(LT, { layoutLineHeight: 100 })).toBe(LT);
    expect(applyLayoutAdjust(LT, { layoutLineHeight: 80 }).layers.find((l) => l.id === "verse")!.style.lineHeight).toBe(1.04);
  });

  it("hides and restores the title with Show title", () => {
    expect(applyLayoutAdjust(LT, { layoutShowTitle: false }).showHeading).toBe(false);
    const hiddenInTheme: ThemeLayout = { ...LT, showHeading: false };
    expect(applyLayoutAdjust(hiddenInTheme, { layoutShowTitle: true }).showHeading).toBeUndefined();
    expect(applyLayoutAdjust(hiddenInTheme, {})).toBe(hiddenInTheme);
    expect(applyLayoutAdjust(LT, { layoutShowTitle: true })).toBe(LT);
  });

  it("picks the new fields and treats them as changes", () => {
    expect(pickLayoutAdjust({ layoutLineHeight: 120, layoutShowTitle: false })).toEqual({ layoutLineHeight: 120, layoutShowTitle: false });
    expect(isLayoutAdjustDefault({ layoutLineHeight: 120 })).toBe(false);
    expect(isLayoutAdjustDefault({ layoutShowTitle: false })).toBe(false);
  });
});

describe("layout adjust: verse box grows with bigger text", () => {
  const GROW: ThemeLayout = {
    version: 1,
    format: "fullscreen",
    swap: "content",
    layers: [
      { id: "bg", name: "Background", type: "box", anchor: "top-left", x: 0, y: 0, w: 1920, h: 1080, style: { fill: "#123456" }, ...anim },
      { id: "ref", name: "Reference", type: "text", content: "{reference}", anchor: "top-center", x: 960, y: 200, w: 1200, h: 60, style: { fontSize: 40 }, ...anim },
      { id: "verse", name: "Verse", type: "text", content: "{text}", anchor: "top-center", x: 960, y: 300, w: 1400, h: 400, style: { fontSize: 60 }, ...anim },
      { id: "tr", name: "Translation", type: "text", content: "{translation}", anchor: "top-right", x: 1660, y: 900, w: 200, h: 40, style: { fontSize: 24 }, ...anim },
    ],
  };
  const verseOf = (l: ThemeLayout) => l.layers.find((x) => x.id === "verse")!;

  it("does not move the box at 100%", () => {
    expect(verseOf(applyLayoutAdjust(GROW, { layoutLineHeight: 100 }))).toBe(verseOf(GROW));
  });

  it("grows into the free space but never over a showing reference or translation", () => {
    const v = verseOf(applyLayoutAdjust(GROW, { layoutTextScale: 125 }));
    // Wants 400 * (1.5625 - 1) = 225px; only 16 above and 176 below are free of the heading text.
    expect(v.y).toBe(284);
    expect(v.h).toBe(592);
    expect(v.x).toBe(960);
    expect(v.w).toBe(1400);
  });

  it("with the title off, grows up to the screen edge", () => {
    const v = verseOf(applyLayoutAdjust(GROW, { layoutTextScale: 200, layoutShowTitle: false }));
    expect(v.y).toBe(40);
    expect(v.y + (v.h as number)).toBe(1040);
  });

  it("counts bigger line spacing too", () => {
    expect(verseOf(applyLayoutAdjust(GROW, { layoutLineHeight: 125 })).h).toBe(592);
  });

  it("raises a line cap with the text so it is not shrunk back", () => {
    const capped = { ...GROW, layers: GROW.layers.map((l) => (l.id === "verse" ? { ...l, h: "auto" as const, style: { ...l.style, maxLines: 4 } } : l)) };
    expect(verseOf(applyLayoutAdjust(capped, { layoutTextScale: 150 })).style.maxLines).toBe(6);
  });

  it("stays inside its card in a lower third", () => {
    const v = verseOf(applyLayoutAdjust(LT, { layoutTextScale: 200 }));
    // Band is 200 tall; the verse sat 20 from its top and 30 from its bottom.
    expect(v.y).toBe(20);
    expect(v.h).toBe(160);
  });

  it("leaves auto-height and smaller text alone", () => {
    expect(verseOf(applyLayoutAdjust(GROW, { layoutTextScale: 80 })).h).toBe(400);
    const auto = { ...GROW, layers: GROW.layers.map((l) => (l.id === "verse" ? { ...l, h: "auto" as const } : l)) };
    expect(verseOf(applyLayoutAdjust(auto, { layoutTextScale: 150 })).h).toBe("auto");
  });
});

describe("layout backdrop: lower-third card", () => {
  const card = (out: ThemeLayout) => out.layers.find((l) => l.id === "band")!;

  it("a picked colour fills the card that holds the words", () => {
    const out = applyLayoutAdjust(LT, { backgroundType: "color", backgroundColor: "#123456" });
    expect(card(out).style.fill).toBe("#123456");
    expect(card(out).hidden).toBeFalsy();
    // The words are centred in the strip, in a readable colour.
    const verse = out.layers.find((l) => l.id === "verse")!;
    expect(verse.style.align).toBe("center");
    expect(verse.style.color).toBe("#ffffff");
    expect(verse.parentId).toBeUndefined();
    // Every other panel, line and logo of the theme is gone.
    expect(out.layers.filter((l) => l.type !== "text" && !l.hidden).map((l) => l.id)).toEqual(["band"]);
  });

  it("a picked picture or video covers the card", () => {
    const pic = applyLayoutAdjust(LT, { backgroundType: "image", backgroundImage: "/uploads/hills.jpg", layoutBackdropDarkness: 40 });
    expect(card(pic).style).toMatchObject({ src: "/uploads/hills.jpg", fit: "cover", dim: 40 });
    const vid = applyLayoutAdjust(LT, { backgroundType: "video", backgroundVideo: "/uploads/loop.mp4" });
    expect(card(vid).style).toMatchObject({ videoSrc: "/uploads/loop.mp4", fit: "cover" });
  });

  it("keeps the theme's own card when the background is the theme's", () => {
    expect(applyLayoutAdjust(LT, { backgroundType: "theme", backgroundColor: "#123456" })).toBe(LT);
  });

  it("uses the file path when a large picture was replaced by a marker", () => {
    const b = readLayoutBackdrop({ backgroundType: "image", backgroundImage: "__FROM_CSS__", backgroundImageFilePath: "/uploads/big.jpg" });
    expect(b.kind).toBe("image");
    expect(b.image).toBe("/uploads/big.jpg");
  });
});

describe("layout adjust: verse box growth", () => {
  // The Bible full-screen theme pushed to OBS: an auto-height reference above a fixed verse box.
  const FULL: ThemeLayout = {
    version: 1,
    format: "fullscreen",
    layers: [
      { id: "bg", name: "Background", type: "box", x: 0, y: 0, w: 1920, h: 1080, anchor: "top-left", style: { fill: "#11053b" } },
      { id: "reference", name: "Reference", type: "text", content: "{reference}", x: 960, y: 210, w: 1500, h: "auto", anchor: "top-center", style: { fontSize: 72, maxLines: 1, hug: true, padding: [10, 28, 8, 40] } },
      { id: "verse", name: "Verse", type: "text", content: "{text}", x: 960, y: 360, w: 1600, h: 560, anchor: "top-center", style: { fontSize: 80, lineHeight: 1.22, minFontSize: 38 } },
    ],
  } as ThemeLayout;

  it("keeps a finite place for the verse when the line spacing grows it", () => {
    const verse = applyLayoutAdjust(FULL, { layoutLineHeight: 105 }).layers.find((l) => l.id === "verse")!;
    expect(verse.y).toBe(346);
    // 105% spacing wraps onto more lines, so the box grows by about factor² (560 → 617), not linearly.
    expect(verse.h).toBe(617);
  });

  it("leaves the verse where it was rather than giving it no place", () => {
    const broken = { ...FULL, layers: FULL.layers.map((l) => (l.id === "reference" ? { ...l, y: Number.NaN } : l)) } as ThemeLayout;
    const verse = applyLayoutAdjust(broken, { layoutLineHeight: 105 }).layers.find((l) => l.id === "verse")!;
    expect(Number.isFinite(verse.y)).toBe(true);
    expect(Number.isFinite(verse.h as number)).toBe(true);
  });
});

describe("layout adjust: bold and italic", () => {
  const by = (layout: ThemeLayout, id: string) => layout.layers.find((l) => l.id === id)!;

  it("changes only the verse text and leaves the reference alone", () => {
    const out = applyLayoutAdjust(LT, { layoutBold: true, layoutItalic: true });
    expect(by(out, "verse").style.fontWeight).toBe(700);
    expect(by(out, "verse").style.italic).toBe(true);
    expect(by(out, "ref").style.fontWeight).toBeUndefined();
    expect(by(out, "ref").style.italic).toBeUndefined();
  });

  it("turns bold and italic off when the operator says so", () => {
    const heavy: ThemeLayout = {
      ...LT,
      layers: LT.layers.map((l) => (l.id === "verse" ? { ...l, style: { ...l.style, fontWeight: 900, italic: true } } : l)),
    };
    const out = applyLayoutAdjust(heavy, { layoutBold: false, layoutItalic: false });
    expect(by(out, "verse").style.fontWeight).toBe(400);
    expect(by(out, "verse").style.italic).toBe(false);
  });

  it("keeps a heavier design weight when bold is turned on", () => {
    const heavy: ThemeLayout = {
      ...LT,
      layers: LT.layers.map((l) => (l.id === "verse" ? { ...l, style: { ...l.style, fontWeight: 900 } } : l)),
    };
    expect(by(applyLayoutAdjust(heavy, { layoutBold: true }), "verse").style.fontWeight).toBe(900);
  });

  it("works together with size, and counts as a change", () => {
    const out = applyLayoutAdjust(LT, { layoutTextScale: 150, layoutBold: true });
    expect(by(out, "verse").style.fontSize).toBe(75);
    expect(by(out, "verse").style.fontWeight).toBe(700);
    expect(isLayoutAdjustDefault({ layoutBold: false })).toBe(false);
    expect(pickLayoutAdjust({ layoutBold: true, layoutItalic: false })).toEqual({ layoutBold: true, layoutItalic: false });
  });

  it("shows how the theme is designed before anything is chosen", () => {
    expect(layoutVerseStyle(LT)).toEqual({ bold: false, italic: false });
    const heavy: ThemeLayout = {
      ...LT,
      layers: LT.layers.map((l) => (l.id === "verse" ? { ...l, style: { ...l.style, fontWeight: 800, italic: true } } : l)),
    };
    expect(layoutVerseStyle(heavy)).toEqual({ bold: true, italic: true });
  });
});

describe("layout adjust: heading alignment", () => {
  // Lyric box at x 120–1620; a hugged label tab sits on its left edge.
  const TAB: ThemeLayout = {
    version: 1,
    format: "lower-third",
    swap: "content",
    layers: [
      { id: "verse", name: "Verse", type: "text", content: "{text}", anchor: "top-left", x: 120, y: 820, w: 1500, h: 150, style: { fontSize: 44 }, ...anim },
      { id: "label", name: "Label", type: "text", content: "{reference}", anchor: "bottom-left", x: 120, y: 810, w: 900, h: "auto", style: { hug: true, fill: "#1b1550", fontSize: 24, textTransform: "uppercase" }, ...anim },
    ],
  };
  const label = (layout: ThemeLayout) => layout.layers.find((l) => l.id === "label")!;

  it("reads where the theme puts the heading", () => {
    expect(layoutHeadingAlignOf(TAB)).toBe("left");
    expect(layoutHeadingAlignOf(LT)).toBe("left");
  });

  it("lines the heading up with the centre or right of the lyrics", () => {
    const centre = label(applyLayoutAdjust(TAB, { layoutHeadingAlign: "center" }));
    expect(centre).toMatchObject({ anchor: "bottom-center", x: 870, y: 810 });
    expect(centre.style.align).toBe("center");
    const right = label(applyLayoutAdjust(TAB, { layoutHeadingAlign: "right" }));
    expect(right).toMatchObject({ anchor: "bottom-right", x: 1620 });
    expect(right.style.align).toBe("right");
    const left = label(applyLayoutAdjust(TAB, { layoutHeadingAlign: "left" }));
    expect(left).toMatchObject({ anchor: "bottom-left", x: 120 });
  });

  it("leaves the lyrics where they are", () => {
    const out = applyLayoutAdjust(TAB, { layoutHeadingAlign: "right" });
    expect(out.layers.find((l) => l.id === "verse")).toEqual(TAB.layers[0]);
  });

  it("moves a heading made of several labels together", () => {
    const two: ThemeLayout = {
      ...TAB,
      layers: [
        TAB.layers[0],
        { id: "a", name: "A", type: "text", heading: true, content: "{title}", anchor: "top-left", x: 120, y: 760, w: 300, h: "auto", style: { fontSize: 24 }, ...anim },
        { id: "b", name: "B", type: "text", heading: true, content: "{subtitle}", anchor: "top-left", x: 440, y: 760, w: 200, h: "auto", style: { fontSize: 24 }, ...anim },
      ],
    };
    const out = applyLayoutAdjust(two, { layoutHeadingAlign: "right" });
    // The pair spans 120–640; its right edge moves to the lyrics' right edge (1620).
    expect(out.layers.find((l) => l.id === "a")!.x).toBe(1100);
    expect(out.layers.find((l) => l.id === "b")!.x).toBe(1420);
  });

  it("puts the Bible reference on one straight line when the background is a colour", () => {
    const out = applyLayoutAdjust(SPLIT_CHAPTER, { backgroundType: "color", backgroundColor: "#8b1a1a" });
    const shown = out.layers.filter((l) => !l.hidden && l.type === "text" && l.content !== "{text}");
    expect(shown).toHaveLength(1);
    expect(shown[0].content).toBe("{reference}");
    expect(shown[0].style.maxLines).toBe(1);
    for (const id of ["chapter-verse", "book", "translation"]) {
      const layer = out.layers.find((l) => l.id === id)!;
      expect(layer.hidden === true || layer.content === "{reference}").toBe(true);
    }
  });

  it("adds padding around each line when the background follows the text", () => {
    const out = applyLayoutAdjust(TAB, { backgroundType: "color", backgroundColor: "#000000", layoutBackdropFitText: true, layoutBackdropPadding: 50 });
    const filled = out.layers.filter((l) => l.style.lineFill);
    expect(filled.length).toBeGreaterThan(0);
    expect(filled.every((l) => l.style.lineFillPadding === 50)).toBe(true);
    const none = applyLayoutAdjust(TAB, { backgroundType: "color", backgroundColor: "#000000", layoutBackdropFitText: true });
    expect(none.layers.every((l) => l.style.lineFillPadding === undefined)).toBe(true);
  });

  it("centres a heading inside its own side panel, not over the verse", () => {
    const out = applyLayoutAdjust(SPLIT_CHAPTER, { layoutHeadingAlign: "center" });
    for (const id of ["chapter-verse", "book", "translation"]) {
      const layer = out.layers.find((l) => l.id === id)!;
      expect(layer.anchor).toMatch(/center$/);
      expect(layer.x).toBe(310); // the middle of the 620px left panel
      expect(layer.style.align).toBe("center");
    }
  });

  it("is stored with the other quick settings and counts as a change", () => {
    expect(pickLayoutAdjust({ layoutHeadingAlign: "center", other: 1 })).toEqual({ layoutHeadingAlign: "center" });
    expect(pickLayoutAdjust({ layoutHeadingAlign: "middle" })).toEqual({});
    expect(isLayoutAdjustDefault({ layoutHeadingAlign: "right" })).toBe(false);
    expect(applyLayoutAdjust(TAB, {})).toBe(TAB);
  });

  describe("text alignment", () => {
    const verse = (layout: ThemeLayout) => layout.layers.find((l) => l.id === "verse")!;

    it("reads how the theme aligns its words", () => {
      expect(layoutTextAlignOf(TAB)).toBe(TAB.layers[0].style.align === "center" || TAB.layers[0].style.align === "right" ? TAB.layers[0].style.align : "left");
      expect(layoutTextAlignOf(null)).toBe("left");
    });

    it("lines the lyrics up left, centre or right and leaves the heading alone", () => {
      for (const align of ["left", "center", "right"] as const) {
        const out = applyLayoutAdjust(TAB, { layoutTextAlign: align });
        expect(verse(out).style.align).toBe(align);
        expect(verse(out).x).toBe(verse(TAB).x);
        expect(label(out)).toEqual(label(TAB));
      }
    });

    it("works together with the heading alignment", () => {
      const out = applyLayoutAdjust(TAB, { layoutTextAlign: "right", layoutHeadingAlign: "right" });
      expect(verse(out).style.align).toBe("right");
      expect(label(out).style.align).toBe("right");
    });

    it("is stored with the other quick settings and counts as a change", () => {
      expect(pickLayoutAdjust({ layoutTextAlign: "center", other: 1 })).toEqual({ layoutTextAlign: "center" });
      expect(pickLayoutAdjust({ layoutTextAlign: "justify" })).toEqual({});
      expect(isLayoutAdjustDefault({ layoutTextAlign: "left" })).toBe(false);
    });
  });
});

describe("Colour, background follows the text", () => {
  const FIT: ThemeLayout = {
    version: 1,
    format: "lower-third",
    swap: "content",
    layers: [
      { id: "band", name: "Band", type: "box", anchor: "bottom-center", x: 960, y: 1000, w: 1700, h: 200, style: { fill: "#222" }, ...anim },
      { id: "verse", name: "Verse", type: "text", parentId: "band", content: "{text}", anchor: "center", x: 850, y: 100, w: 1500, h: 140, style: { fontSize: 44 }, ...anim },
    ],
  };
  it("lower third: no strip, each line carries the colour", () => {
    const out = applyLayoutAdjust(FIT, { backgroundType: "color", backgroundColor: "#000000", layoutBackdropFitText: true });
    expect(out.layers.find((l) => l.id === "band")!.hidden).toBe(true);
    expect(out.layers.find((l) => l.id === "verse")!.style.lineFill).toBe("#000000");
  });
  it("without the option the strip is coloured and lines have no fill", () => {
    const out = applyLayoutAdjust(FIT, { backgroundType: "color", backgroundColor: "#000000" });
    expect(out.layers.find((l) => l.id === "band")!.style.fill).toBe("#000000");
    expect(out.layers.find((l) => l.id === "verse")!.style.lineFill).toBeUndefined();
  });
  it("full screen ignores the option: the screen still gets the plain colour", () => {
    const fs: ThemeLayout = { ...FIT, format: "fullscreen" };
    const out = applyLayoutAdjust(fs, { backgroundType: "color", backgroundColor: "#000000", layoutBackdropFitText: true });
    expect(out.layers.some((l) => l.id === "mce-backdrop")).toBe(true);
    expect(out.layers.find((l) => l.id === "verse")!.style.lineFill).toBeUndefined();
  });
});
