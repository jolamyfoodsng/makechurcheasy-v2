/**
 * screenModel.ts — a Multi-View screen a church builds itself: its own graphics, a camera, and
 * dynamic fields that fill themselves with the live verse, lyric or note.
 *
 * Boxes are in 1920×1080 pixels, like every other Multi-View layout. `items` runs back to front.
 */

import { loadDockPreferenceList, saveDockPreferenceList } from "../../services/dockPreferenceStorage";

export const SCREEN_W = 1920;
export const SCREEN_H = 1080;
const GRID = 10;
const MIN_W = 20;
const MIN_H = 4;

export type FieldSource = "worship" | "bible" | "notes";
export type BuiltInField =
  | "worship-title" | "worship-lyrics" | "worship-section"
  | "bible-text" | "bible-reference" | "bible-version" | "bible-reference-version"
  | "notes-heading" | "notes-text" | "notes-footer";
/** A field the church made itself, such as Speaker Name. Its words are typed in the Dock. */
export type CustomFieldId = `custom:${string}`;
export type FieldId = BuiltInField | CustomFieldId;
export const isCustomField = (field: string): field is CustomFieldId => field.startsWith("custom:");

export interface FieldInfo {
  source: FieldSource | "custom";
  label: string;
  sample: string;
  size: number;
  color: string;
  weight: number;
  width: number;
  height: number;
}

const GOLD = "#F3C969";
const WHITE = "#FFFFFF";

export const FIELDS: Record<BuiltInField, FieldInfo> = {
  "worship-title": { source: "worship", label: "Song title", sample: "Amazing Grace", size: 34, color: GOLD, weight: 700, width: 800, height: 60 },
  "worship-lyrics": { source: "worship", label: "Lyrics", sample: "Amazing grace! how sweet the sound,\nthat saved a wretch like me!", size: 54, color: WHITE, weight: 700, width: 1400, height: 160 },
  "worship-section": { source: "worship", label: "Song section", sample: "Verse 1", size: 30, color: GOLD, weight: 600, width: 300, height: 60 },
  "bible-text": { source: "bible", label: "Verse text", sample: "Serve the LORD with gladness: come before his presence with singing.", size: 42, color: WHITE, weight: 700, width: 900, height: 180 },
  "bible-reference": { source: "bible", label: "Reference", sample: "Psalm 100:2", size: 36, color: GOLD, weight: 700, width: 600, height: 60 },
  "bible-version": { source: "bible", label: "Version", sample: "KJV", size: 30, color: GOLD, weight: 700, width: 200, height: 60 },
  "bible-reference-version": { source: "bible", label: "Reference and version", sample: "Psalm 100:2 (KJV)", size: 36, color: GOLD, weight: 700, width: 700, height: 60 },
  "notes-heading": { source: "notes", label: "Heading", sample: "Prayer for our city", size: 40, color: GOLD, weight: 700, width: 900, height: 70 },
  "notes-text": { source: "notes", label: "Text", sample: "Lord, give us courage to love our neighbours.", size: 50, color: WHITE, weight: 700, width: 1200, height: 160 },
  "notes-footer": { source: "notes", label: "Footer", sample: "1 Timothy 2:1–2", size: 40, color: GOLD, weight: 700, width: 900, height: 70 },
};

export const FIELD_IDS = Object.keys(FIELDS) as BuiltInField[];

/** What a field is, whether it is built in or the church's own. */
export function fieldInfo(item: Pick<FieldItem, "field" | "name" | "sample">): FieldInfo {
  if (!isCustomField(item.field)) return FIELDS[item.field];
  return { source: "custom", label: item.name || "Field", sample: item.sample || item.name || "Field", size: 56, color: WHITE, weight: 700, width: 900, height: 110 };
}

export interface Box { x: number; y: number; width: number; height: number }
export type TextAlign = "left" | "center" | "right";
export type LineSide = "none" | "left" | "right" | "top" | "bottom";

/** "Only show this while the field has words" (or has none). */
export interface ShowWhen { field: FieldId; is: "filled" | "empty" }
export type AnimationKind = "fade" | "slide" | "zoom";
export type AnimationSide = "left" | "right" | "top" | "bottom";
export type AnimationEase = "ease-out" | "ease-in" | "ease-in-out" | "linear" | "bounce";
export interface ItemAnimation { kind: AnimationKind; side: AnimationSide; /** Seconds. */ duration: number; delay: number; ease: AnimationEase }
/** Gentle movement that goes on for as long as the layer shows. */
export type IdleKind = "float" | "drift" | "pulse" | "sway" | "spin";
export interface IdleMotion { kind: IdleKind; /** Seconds for one round. */ seconds: number; /** How far it moves, 1 to 100. */ amount: number }
export interface Animated { enter?: ItemAnimation; exit?: ItemAnimation }

interface ItemBase extends Box, Animated {
  id: string;
  /** The church's own name for this layer. */
  name?: string;
  groupId?: string;
  hidden?: boolean;
  locked?: boolean;
  /** In percent. */
  opacity?: number;
  idle?: IdleMotion;
  showWhen?: ShowWhen;
}
/** Layers that move, hide and animate together. Its layers are always next to each other. */
export interface ScreenGroup extends Animated { id: string; name: string; hidden?: boolean; locked?: boolean; showWhen?: ShowWhen }

/** Which part of a picture shows in its box. */
export interface PictureFraming { /** 1 is the whole picture filling its box. */ zoom?: number; /** 0 to 1. */ focalX?: number; focalY?: number; flipX?: boolean; flipY?: boolean }
export interface BorderLook { color: string; width: number }

export const WORD_FONTS = {
  app: "Normal", montserrat: "Montserrat", anton: "Anton", inter: "Inter", worksans: "Work Sans", oswald: "Oswald", bebas: "Bebas Neue",
  barlow: "Barlow Condensed", playfair: "Playfair Display", cinzel: "Cinzel", garamond: "EB Garamond", dancing: "Dancing Script", vibes: "Great Vibes",
} as const;
export type WordFont = keyof typeof WORD_FONTS;
/** How words are drawn. Everything here is optional, so screens saved before it existed look the same. */
export interface WordLook {
  font?: WordFont;
  weight?: number;
  upper?: boolean;
  /** Letter width in percent: 60 makes tall, narrow letters. */
  stretch?: number;
  lineHeight?: number;
  /** Space between letters, in pixels. */
  spacing?: number;
  italic?: boolean;
  /** Degrees. */
  rotate?: number;
  /** Off: the words keep their size even when they do not fit. */
  autoFit?: boolean;
  /** Long words never become smaller than this. */
  minSize?: number;
  /** Words start at the top of their box instead of its middle. */
  top?: boolean;
  /** Colour of the words written between *stars*. */
  highlight?: string;
}
export interface FieldItem extends ItemBase, WordLook {
  kind: "field";
  field: FieldId;
  /** The largest the words may be. Long words shrink to fit the box. */
  size: number;
  align: TextAlign;
  color: string;
  /** With no words: keep the graphic behind them, or hide it too. */
  whenEmpty: "keep" | "hide";
  /** Words shown in the preview instead of the usual sample. */
  sample?: string;
  /** Custom fields: the preview words also show in OBS until others are typed in the Dock. */
  starts?: boolean;
  /** Typed in a box with several lines. */
  long?: boolean;
  /** The screen cannot be shown before this has words. */
  required?: boolean;
  /** Lyrics: lines shown at once. 0 or nothing shows them all. */
  maxLines?: number;
  /** Lyrics with more lines than that: shown in parts, or all of them, smaller. */
  overflow?: "next" | "shrink";
}
/** "length" counts down from `minutes` once the screen is live; "clock" counts to a time of day, such as 09:00. */
export interface CountdownLook { mode: "length" | "clock"; minutes: number; at: string; /** Words shown at zero, instead of 00:00. */ done?: string }
/** Words that stay the same, such as a heading or a web address. Long words shrink to fit the box. */
export interface TextItem extends ItemBase, WordLook { kind: "text"; text: string; size: number; align: TextAlign; color: string; /** A place for the church's own logo, used when it has one. */ logo?: boolean; /** Shows time left instead of `text`. */ countdown?: CountdownLook }
export type PanelShape = "rect" | "circle" | "line" | "triangle" | "ring" | "star" | "burst" | "swoosh" | "torn" | "dots" | "slant" | "ribbon";
export interface PanelItem extends ItemBase {
  kind: "panel"; label: string; fill: string; line: string; lineSide: LineSide;
  shape?: PanelShape; radius?: number; border?: BorderLook; shadow?: boolean;
  /** Degrees. */
  rotate?: number;
  /** How thick a ring is, in pixels. */
  thick?: number;
  /** Looks like paper. */
  paper?: boolean;
}
export interface StoredPicture { mediaId: string; url: string; diskFileName?: string; filePath?: string }
export interface MediaBoxItem extends ItemBase, PictureFraming, StoredPicture {
  kind: "image" | "video";
  label: string;
  /** Width divided by height of the file itself. */
  ratio?: number;
  fit: "cover" | "contain";
  /** Videos play again from the start unless this is false. */
  loop?: boolean;
  /** Videos are silent unless this is false. */
  muted?: boolean;
  /** 0 to 100. */
  volume?: number;
  /** Start the video again each time the screen goes live. */
  restart?: boolean;
}
export type CameraMask = "rect" | "circle" | "angled" | "custom";
export interface CameraItem extends ItemBase, PictureFraming {
  kind: "camera";
  /** An OBS scene or source. Empty: chosen in the Dock. */
  scene: string;
  fit?: "cover" | "contain";
  mask?: CameraMask;
  radius?: number;
  /** Angled: how far the sides lean, as a part of the width. Below 0 leans the other way. */
  slant?: number;
  /** Custom: the corners, each 0 to 1 across and down the box. */
  points?: Array<[number, number]>;
  /** Custom: a picture whose see-through parts are cut away. Used instead of the corners. */
  maskImage?: StoredPicture;
  border?: BorderLook;
  /** Shown while the camera gives no picture. */
  fallback?: StoredPicture;
}
/** A page uploaded in the admin dashboard, which draws its own words (see designs/uploadedDesigns.ts). */
export interface PageItem extends ItemBase { kind: "page"; page: string; /** The plan the admin chose for it. */ plan: ScreenPlan; words: Array<{ key: string; field: FieldId; sample?: string }> }
export type ScreenItem = PageItem | FieldItem | TextItem | PanelItem | MediaBoxItem | CameraItem;
export type NewItem = ScreenItem extends infer T ? (T extends ScreenItem ? Omit<T, "id"> : never) : never;

/** What is drawn: everything undo, history and templates work on. */
export interface ScreenDesign { items: ScreenItem[]; groups?: ScreenGroup[] }
export interface MultiviewScreen extends ScreenDesign { id: string; name: string; updatedAt: string; /** The OBS scene it was sent to from the app. */ obsScene?: string; /** An uploaded design that is no longer offered. */ retired?: boolean }

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `s-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const withId = (item: NewItem): ScreenItem => ({ ...item, id: newId() }) as ScreenItem;

export function fieldItem(field: FieldId, box?: Partial<Box>, more?: Partial<Pick<FieldItem, "size" | "align" | "color" | "sample" | "name" | "enter" | "idle">> & WordLook): NewItem {
  const info = fieldInfo({ field, ...more });
  const width = box?.width ?? info.width;
  const height = box?.height ?? info.height;
  return {
    ...more,
    kind: "field", field, width, height,
    x: box?.x ?? Math.round((SCREEN_W - width) / 2),
    y: box?.y ?? Math.round((SCREEN_H - height) / 2),
    size: more?.size ?? info.size,
    align: more?.align ?? "left",
    color: more?.color ?? info.color,
    whenEmpty: "keep",
  };
}

export function textItem(text: string, box: Box, more?: Partial<Pick<TextItem, "size" | "align" | "color" | "logo" | "countdown" | "enter" | "idle">> & WordLook): NewItem {
  return { kind: "text", text, size: 60, align: "center", color: WHITE, weight: 800, ...more, ...box };
}

// ── Starting layouts ───────────────────────────────────────────────────────

export type StartingLayoutId = "confession" | "service-countdown" | "this-week" | "live-questions" | "sermon-point" | "hymn" | "giving" | "giving-card" | "empty";

const camera = (box: Box): NewItem => ({ kind: "camera", scene: "", ...box });
const art = (label: string, file: string, box: Box, ratio = 16 / 9): NewItem => ({ kind: "image", label, mediaId: "", url: `/multiview-templates/${file}.webp`, ratio, fit: "contain", ...box });
const shape = (label: string, kind: PanelShape, fill: string, box: Box, more: Partial<PanelItem> = {}): NewItem => ({ kind: "panel", shape: kind, label, fill, line: "#E8B657", lineSide: "none", ...more, ...box });
/** A field of a template, which shows its own words until others are typed in the Dock. Its id stays the same, so a screen made later finds the same words. */
const ownField = (id: string, name: string, sample: string, box: Box, more: Parameters<typeof fieldItem>[2]): NewItem => ({ ...fieldItem(`custom:mce-${id}`, box, { name, sample, ...more }), starts: true } as NewItem);
const arrive = (kind: AnimationKind, delay = 0, side: AnimationSide = "left"): ItemAnimation => ({ kind, side, delay, duration: 0.9, ease: "ease-out" });
const gently = (kind: IdleKind, seconds: number, amount = 20): IdleMotion => ({ kind, seconds, amount });
/** The church's account, the same on every giving screen: typed once, right everywhere. */
const account = (part: "bank" | "number" | "name" | "verse", box: Box, more: Parameters<typeof fieldItem>[2]): NewItem => ownField(`giving-${part}`, {
  bank: "Bank name", number: "Account number", name: "Account name", verse: "Giving verse",
}[part], { bank: "YOUR BANK", number: "0123456789", name: "YOUR CHURCH NAME", verse: "“Honor the Lord with your wealth.” – Proverbs 3:9" }[part], box, { align: "center", ...more });
const logo = (box: Box, size: number): NewItem => textItem("YOUR LOGO", box, { size, weight: 900, font: "montserrat", logo: true });
export const FULL_BOX: Box = { x: 0, y: 0, width: SCREEN_W, height: SCREEN_H };

const PURPLE = "#5C0986", YELLOW = "#FFD84D";
const WINE = "#4A0018", PEACH = "#FBC9A2", RED = "#CF0A16", BLUE = "#0726C9", CREAM = "#FBF1E4", ORANGE = "#FF6A00", NAVY = "#08154A", PINK = "#FF0A6C", SAND = "#FFE9BD";

const LAYOUT_ITEMS: Record<StartingLayoutId, () => NewItem[]> = {
  // The design is one picture with a see-through window, so the camera shows behind it.
  confession: () => [
    camera({ x: 1140, y: 0, width: 780, height: 857 }),
    art("Design", "confession", FULL_BOX),
    textItem("CONFESSION", { x: 72, y: 42, width: 366, height: 72 }, { size: 47, color: PURPLE, font: "montserrat", weight: 900 }),
    logo({ x: 570, y: 42, width: 260, height: 72 }, 30),
    fieldItem("notes-text", { x: 50, y: 150, width: 1080, height: 660 }, {
      size: 53, align: "center", font: "montserrat", weight: 900, upper: true, lineHeight: 1.19, highlight: YELLOW,
      sample: "Father, empower us to *conquer cities for your kingdom.*\nLet territories be reached, souls be saved and lives be transformed through our church in the name of Jesus.\n\nLet the influence of your kingdom spread and your name be glorified in the nations, in Jesus’ name!",
    }),
    fieldItem("bible-text", { x: 200, y: 890, width: 1040, height: 138 }, {
      size: 33, align: "center", font: "montserrat", weight: 700, lineHeight: 1.25,
      sample: "“And saviours shall come up on mount Zion to judge the mount of Esau; and the kingdom shall be the LORD’S.”",
    }),
    fieldItem("bible-reference", { x: 1435, y: 890, width: 420, height: 138 }, { size: 80, align: "center", color: PURPLE, font: "anton", weight: 400, upper: true, sample: "Obadiah 1:21" }),
  ],
  "service-countdown": () => [
    camera(FULL_BOX),
    shape("Colour over camera", "rect", "#5A0A3C", FULL_BOX, { opacity: 46 }),
    shape("Circle", "circle", PEACH, { x: 0, y: 70, width: 940, height: 940 }, { paper: true, enter: arrive("zoom") }),
    shape("Ring", "ring", "#FFD9B0", { x: 70, y: 280, width: 1230, height: 520 }, { rotate: -32, thick: 3, enter: arrive("fade", 0.5) }),
    shape("Star", "star", "#FFDDB3", { x: 950, y: 30, width: 210, height: 210 }, { enter: arrive("zoom", 0.7), idle: gently("pulse", 5, 70) }),
    textItem("SERVICE STARTS IN", { x: 70, y: 290, width: 800, height: 90 }, { size: 62, color: WINE, font: "worksans", weight: 700, spacing: 8, enter: arrive("fade", 0.4), idle: gently("float", 8, 10) }),
    textItem("", { x: 30, y: 330, width: 880, height: 520 }, { size: 372, color: WINE, font: "anton", weight: 400, lineHeight: 1.1, countdown: { mode: "length", minutes: 5, at: "09:00" }, enter: arrive("fade", 0.4) }),
  ],
  "this-week": () => [
    shape("Paper", "rect", "#F8DD7E", FULL_BOX, { paper: true }),
    shape("Red edge", "rect", RED, { x: 76, y: 196, width: 1014, height: 740 }, { enter: arrive("fade", 0.2) }),
    camera({ x: 42, y: 162, width: 1014, height: 740 }),
    textItem("This week", { x: 1148, y: 0, width: 760, height: 330 }, { size: 222, color: RED, font: "anton", weight: 400, lineHeight: 1.1, align: "left", enter: arrive("fade"), idle: gently("float", 8, 10) }),
    ...[["TUE", "6 PM", "Bible Study"], ["FRI", "7 PM", "Prayer Night"], ["SUN", "9 AM", "Celebration Service"]].flatMap(([day, time, event], index): NewItem[] => {
      const y = 336 + index * 209, enter = arrive("fade", 0.3 + index * 0.25), number = index + 1;
      return [
        shape(`Line ${number}`, "line", RED, { x: 1155, y, width: 715, height: 5 }, { enter }),
        ownField(`day-${number}`, `Day ${number}`, day, { x: 1155, y: y + 20, width: 210, height: 66 }, { size: 54, color: RED, font: "worksans", weight: 700, upper: true, enter }),
        ownField(`time-${number}`, `Time ${number}`, time, { x: 1380, y: y + 20, width: 300, height: 66 }, { size: 54, color: RED, font: "worksans", weight: 700, enter }),
        ownField(`event-${number}`, `Event ${number}`, event, { x: 1155, y: y + 88, width: 725, height: 96 }, { size: 74, color: RED, font: "worksans", weight: 500, enter }),
      ];
    }),
  ],
  "live-questions": () => [
    shape("Background", "rect", BLUE, FULL_BOX),
    shape("Brush strokes", "swoosh", CREAM, { x: 0, y: 0, width: 420, height: 224 }, { enter: arrive("slide", 0, "left") }),
    textItem("LIVE QUESTIONS", { x: 360, y: 40, width: 1230, height: 170 }, { size: 138, font: "playfair", weight: 900, lineHeight: 1.1, enter: arrive("fade", 0.2) }),
    shape("Asterisk", "burst", "#FFE600", { x: 1630, y: 42, width: 160, height: 160 }, { enter: arrive("zoom", 0.4), idle: gently("spin", 40) }),
    camera({ x: 22, y: 238, width: 928, height: 552 }),
    camera({ x: 970, y: 238, width: 928, height: 552 }),
    shape("Paper", "rect", CREAM, { x: 0, y: 810, width: 1920, height: 270 }),
    ownField("host", "Host name", "Host", { x: 62, y: 690, width: 840, height: 84 }, { size: 56, font: "playfair", weight: 600, italic: true, enter: arrive("fade", 0.5) }),
    ownField("guest", "Guest name", "Guest", { x: 1010, y: 690, width: 840, height: 84 }, { size: 56, font: "playfair", weight: 600, italic: true, enter: arrive("fade", 0.6) }),
    ownField("question", "Question", "How do I hear God’s voice?", { x: 60, y: 825, width: 1545, height: 240 }, { size: 126, color: BLUE, font: "worksans", weight: 700, lineHeight: 1.05, spacing: -6, enter: arrive("fade", 0.3) }),
    shape("Label box", "rect", CREAM, { x: 1625, y: 908, width: 236, height: 74 }, { border: { color: BLUE, width: 4 }, idle: gently("pulse", 5, 15) }),
    textItem("LIVE Q&A", { x: 1637, y: 912, width: 212, height: 66 }, { size: 40, color: BLUE, font: "worksans", weight: 700, idle: gently("pulse", 5, 15) }),
  ],
  "sermon-point": () => [
    shape("Background", "rect", "#0C0C0C", FULL_BOX, { paper: true }),
    shape("Dots below", "dots", ORANGE, { x: 1160, y: 320, width: 760, height: 760 }, { enter: arrive("fade", 0.2) }),
    shape("Dots above", "dots", ORANGE, { x: 1380, y: 0, width: 540, height: 540 }, { rotate: -90, enter: arrive("fade", 0.4) }),
    { ...camera({ x: 970, y: 110, width: 850, height: 850 }), mask: "circle", border: { color: ORANGE, width: 14 } } as NewItem,
    textItem("SERMON NOTES", { x: 98, y: 76, width: 520, height: 64 }, { size: 44, font: "worksans", weight: 600, spacing: 9, align: "left", enter: arrive("fade") }),
    shape("Line above", "line", ORANGE, { x: 625, y: 105, width: 440, height: 7 }, { enter: arrive("slide", 0.2, "left") }),
    ownField("point", "Point number", "01", { x: 78, y: 130, width: 860, height: 430 }, { size: 430, color: ORANGE, font: "montserrat", weight: 900, italic: true, lineHeight: 1, enter: arrive("slide", 0.2, "left"), idle: gently("float", 8, 12) }),
    fieldItem("notes-text", { x: 95, y: 530, width: 850, height: 280 }, { size: 146, font: "worksans", weight: 700, lineHeight: 0.98, spacing: -6, sample: "Faith comes\nby hearing", enter: arrive("fade", 0.4) }),
    fieldItem("notes-footer", { x: 98, y: 828, width: 850, height: 70 }, { size: 50, color: WHITE, font: "worksans", weight: 600, spacing: 8, upper: true, sample: "Romans 10:17", enter: arrive("fade", 0.6) }),
    shape("Line below", "line", ORANGE, { x: 98, y: 918, width: 270, height: 8 }, { enter: arrive("slide", 0.5, "left"), idle: gently("drift", 9, 25) }),
  ],
  hymn: () => [
    camera({ x: 0, y: 0, width: 1920, height: 790 }),
    shape("Torn paper", "torn", "#F0E4D3", { x: 0, y: 668, width: 1920, height: 412 }, { paper: true, enter: arrive("slide", 0, "bottom") }),
    fieldItem("worship-section", { x: 76, y: 772, width: 290, height: 60 }, { size: 50, color: NAVY, font: "garamond", weight: 800, upper: true, spacing: 1, sample: "Hymn 01", enter: arrive("fade", 0.5) }),
    shape("Line", "line", NAVY, { x: 78, y: 838, width: 112, height: 5 }, { enter: arrive("fade", 0.6), idle: gently("drift", 9, 12) }),
    fieldItem("worship-lyrics", { x: 300, y: 742, width: 1400, height: 318 }, { size: 126, align: "center", color: NAVY, font: "playfair", weight: 900, lineHeight: 1.16, sample: "Holy, holy, holy!\nLord God Almighty!", enter: arrive("fade", 0.5) }),
  ],
  giving: () => [
    shape("Background", "rect", "#5A0A96", FULL_BOX, { paper: true }),
    shape("Dots above", "dots", "#C424D6", { x: 0, y: 0, width: 400, height: 340 }, { rotate: 180, enter: arrive("fade") }),
    shape("Dots below", "dots", "#C424D6", { x: 1400, y: 740, width: 520, height: 340 }, { enter: arrive("fade") }),
    shape("Cream ribbon above", "ribbon", SAND, { x: 900, y: 0, width: 940, height: 215 }, { enter: arrive("slide", 0.2, "right") }),
    shape("Pink ribbon above", "ribbon", PINK, { x: 1064, y: 0, width: 856, height: 246 }, { enter: arrive("slide", 0, "right") }),
    shape("Cream ribbon below", "ribbon", SAND, { x: 0, y: 972, width: 900, height: 108 }, { rotate: 180, enter: arrive("slide", 0.2, "left") }),
    shape("Pink ribbon below", "ribbon", PINK, { x: 0, y: 925, width: 560, height: 128 }, { rotate: 180, enter: arrive("slide", 0, "left") }),
    shape("Account box", "rect", "#25053F", { x: 40, y: 318, width: 1160, height: 490 }, { rotate: -1, enter: arrive("fade", 0.2) }),
    shape("Pink circle", "circle", PINK, { x: 1076, y: 132, width: 834, height: 834 }, { enter: arrive("zoom", 0.2) }),
    { ...camera({ x: 1058, y: 108, width: 826, height: 840 }), mask: "circle", border: { color: SAND, width: 9 } } as NewItem,
    logo({ x: 360, y: 50, width: 440, height: 150 }, 56),
    shape("Heading box", "slant", PINK, { x: 116, y: 222, width: 956, height: 134 }, { rotate: -2.3, shadow: true, enter: arrive("slide", 0.3, "left") }),
    textItem("TITHES & OFFERING", { x: 150, y: 222, width: 888, height: 134 }, { size: 88, font: "montserrat", weight: 900, italic: true, rotate: -2.3, enter: arrive("slide", 0.3, "left") }),
    account("number", { x: 70, y: 364, width: 984, height: 480 }, { size: 300, color: SAND, font: "anton", weight: 400, stretch: 72, lineHeight: 1.05, enter: arrive("zoom", 0.6), idle: gently("pulse", 6, 8) }),
    account("bank", { x: 100, y: 364, width: 980, height: 96 }, { size: 68, font: "montserrat", weight: 900, upper: true, rotate: -1.4, enter: arrive("fade", 0.5) }),
    shape("Name box", "slant", SAND, { x: 94, y: 764, width: 1008, height: 94 }, { rotate: -0.6, shadow: true, enter: arrive("slide", 0.5, "left") }),
    account("name", { x: 126, y: 764, width: 944, height: 94 }, { size: 52, color: "#4B0A6E", font: "worksans", weight: 700, italic: true, upper: true, rotate: -0.6, enter: arrive("slide", 0.5, "left") }),
    account("verse", { x: 94, y: 872, width: 1010, height: 64 }, { size: 38, font: "worksans", weight: 700, italic: true, rotate: -0.4, enter: arrive("fade", 0.8), idle: gently("float", 8, 8) }),
  ],
  "giving-card": () => [
    shape("Background", "rect", "#33003F", FULL_BOX),
    shape("Ribbon", "ribbon", "#6A0C86", { x: 1180, y: 0, width: 740, height: 190 }, { opacity: 30, enter: arrive("fade") }),
    { ...camera({ x: 0, y: 0, width: 1008, height: 1080 }), mask: "custom", points: [[0, 0], [1, 0], [0.818, 1], [0, 1]] } as NewItem,
    shape("Edge", "slant", "#C7169B", { x: 820, y: 0, width: 192, height: 1080 }, { enter: arrive("fade", 0.2) }),
    logo({ x: 1230, y: 90, width: 410, height: 140 }, 52),
    textItem("TITHES & OFFERING", { x: 980, y: 242, width: 910, height: 116 }, { size: 102, font: "worksans", weight: 700, spacing: -3, enter: arrive("fade", 0.2), idle: gently("float", 8, 8) }),
    shape("Card outline", "rect", "#33003F", { x: 962, y: 374, width: 924, height: 510 }, { radius: 72, border: { color: WHITE, width: 7 }, enter: arrive("zoom", 0.3) }),
    shape("Card", "rect", WHITE, { x: 985, y: 397, width: 878, height: 464 }, { radius: 52, enter: arrive("zoom", 0.3) }),
    account("number", { x: 1000, y: 448, width: 848, height: 320 }, { size: 206, color: "#9B0042", font: "anton", weight: 400, stretch: 86, lineHeight: 1.05, enter: arrive("zoom", 0.7), idle: gently("pulse", 6, 8) }),
    account("bank", { x: 1010, y: 412, width: 828, height: 92 }, { size: 68, color: "#0D0A12", font: "worksans", weight: 700, upper: true, enter: arrive("fade", 0.6) }),
    account("name", { x: 1040, y: 714, width: 768, height: 128 }, { size: 56, color: "#17131C", font: "worksans", weight: 700, upper: true, lineHeight: 1, enter: arrive("fade", 0.8) }),
    account("verse", { x: 930, y: 906, width: 960, height: 66 }, { size: 40, font: "worksans", weight: 600, enter: arrive("fade", 1) }),
  ],
  empty: () => [],
};

export const STARTING_LAYOUTS: Array<{ id: StartingLayoutId; label: string }> = [
  { id: "confession", label: "Confession + scripture" },
  { id: "service-countdown", label: "Service countdown" },
  { id: "this-week", label: "This week" },
  { id: "live-questions", label: "Live questions" },
  { id: "sermon-point", label: "Sermon point" },
  { id: "hymn", label: "Hymn lyrics" },
  { id: "giving", label: "Tithes & offering" },
  { id: "giving-card", label: "Tithes & offering card" },
  { id: "empty", label: "Empty" },
];

/** `logoUrl` is the church's own logo; without one the logo spots show words to replace. */
export function startingItems(id: StartingLayoutId, logoUrl = ""): ScreenItem[] {
  return LAYOUT_ITEMS[id]().map((item) => {
    if (item.kind !== "text" || !item.logo || !logoUrl) return withId(item);
    const { x, y, width, height } = item;
    return withId({ kind: "image", label: "Your logo", mediaId: "", url: logoUrl, fit: "contain", x, y, width, height });
  });
}

export function addItem(items: ScreenItem[], item: NewItem): { items: ScreenItem[]; id: string } {
  const added = withId(item);
  return { items: [...items, added], id: added.id };
}

export function itemLabel(item: ScreenItem): string {
  if (item.name) return item.name;
  if (item.kind === "field") return fieldInfo(item).label;
  if (item.kind === "text") return item.countdown ? "Countdown" : item.logo ? "Your logo" : item.text.replace(/[*\n]+/g, " ").trim() || "Text";
  if (item.kind === "page") return "Uploaded design";
  return item.kind === "camera" ? "Camera" : item.label;
}

// ── Moving and sizing ──────────────────────────────────────────────────────

const snap = (value: number) => Math.round(value / GRID) * GRID;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Keeps a box on the screen and big enough to see and grab. */
export function keepOnScreen(box: Box): Box {
  const width = clamp(Math.round(box.width), MIN_W, SCREEN_W);
  const height = clamp(Math.round(box.height), MIN_H, SCREEN_H);
  return { width, height, x: clamp(Math.round(box.x), 0, SCREEN_W - width), y: clamp(Math.round(box.y), 0, SCREEN_H - height) };
}

export function moveBox({ x, y, width, height }: Box, dx: number, dy: number): Box {
  return keepOnScreen({ x: snap(x + dx), y: snap(y + dy), width, height });
}

export type Corner = "nw" | "ne" | "sw" | "se";

/** Pulls one corner; the opposite corner stays where it is. */
export function resizeBox({ x, y, width, height }: Box, corner: Corner, dx: number, dy: number): Box {
  let left = x, top = y, right = x + width, bottom = y + height;
  if (corner.endsWith("w")) left = clamp(snap(left + dx), 0, right - MIN_W);
  else right = clamp(snap(right + dx), left + MIN_W, SCREEN_W);
  if (corner.startsWith("n")) top = clamp(snap(top + dy), 0, bottom - MIN_H);
  else bottom = clamp(snap(bottom + dy), top + MIN_H, SCREEN_H);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** A corner or a side of a box being pulled. */
export type Handle = Corner | "n" | "s" | "e" | "w";

/** Pulls a corner or side to the exact pixel. `ratio` keeps the box's own shape (corners only). */
export function pullBox({ x, y, width, height }: Box, handle: Handle, dx: number, dy: number, ratio = false): Box {
  let left = x, top = y, right = x + width, bottom = y + height;
  if (handle.includes("w")) left = clamp(left + dx, 0, right - MIN_W);
  if (handle.includes("e")) right = clamp(right + dx, left + MIN_W, SCREEN_W);
  if (handle.includes("n")) top = clamp(top + dy, 0, bottom - MIN_H);
  if (handle.includes("s")) bottom = clamp(bottom + dy, top + MIN_H, SCREEN_H);
  if (ratio && handle.length === 2) {
    const scale = Math.max((right - left) / width, (bottom - top) / height);
    const most = Math.min((handle.includes("w") ? x + width : SCREEN_W - x) / width, (handle.includes("n") ? y + height : SCREEN_H - y) / height);
    const [w, h] = [width * Math.min(scale, most), height * Math.min(scale, most)];
    if (handle.includes("w")) left = right - w; else right = left + w;
    if (handle.includes("n")) top = bottom - h; else bottom = top + h;
  }
  return { x: Math.round(left), y: Math.round(top), width: Math.round(right - left), height: Math.round(bottom - top) };
}

export type Spot = "left" | "right" | "top" | "bottom" | "fill";

/** Puts a graphic or camera against an edge. A picture keeps its own shape, so it is not cut off. */
export function placeBox(item: ScreenItem, spot: Spot): Box {
  if (spot === "fill") return { ...FULL_BOX };
  const ratio = item.kind === "image" || item.kind === "video" ? item.ratio : undefined;
  if (spot === "left" || spot === "right") {
    const width = clamp(ratio ? Math.round(SCREEN_H * ratio) : item.kind === "camera" ? 1200 : 720, MIN_W, SCREEN_W);
    return { x: spot === "left" ? 0 : SCREEN_W - width, y: 0, width, height: SCREEN_H };
  }
  const height = clamp(ratio ? Math.round(SCREEN_W / ratio) : item.kind === "camera" ? 830 : 250, MIN_H, SCREEN_H);
  return { x: 0, y: spot === "top" ? 0 : SCREEN_H - height, width: SCREEN_W, height };
}

/** Moves an item one step towards the front (1) or the back (-1). */
export function shiftLayer(items: ScreenItem[], id: string, by: 1 | -1): ScreenItem[] {
  const from = items.findIndex((item) => item.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export { graphicBehind } from "./screenShapes";

// ── Plans ──────────────────────────────────────────────────────────────────

export type ScreenPlan = "basic" | "growth";
const PLAN_ORDER: string[] = ["free", "basic", "growth"];

/** Everything on the screen that is live: each camera, and Bible, worship and notes once each. */
export function livePartCount(items: ScreenItem[]): number {
  // Words typed in the Dock are like fixed text: they are not a live part of their own.
  const sources = new Set(items.flatMap((item) => (item.kind === "field" && !isCustomField(item.field) ? [FIELDS[item.field].source] : [])));
  return sources.size + items.filter((item) => item.kind === "camera").length;
}

/** Multi-View starts on Basic, with up to two live parts. Three or more need Growth. An uploaded design has its own plan. */
export function screenPlan(items: ScreenItem[]): ScreenPlan {
  const page = items.find((item) => item.kind === "page");
  if (page) return page.plan;
  return livePartCount(items) > 2 ? "growth" : "basic";
}

export function planHasScreen(plan: string, items: ScreenItem[]): boolean {
  return PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf(screenPlan(items));
}

/** Starting from a blank screen is on Growth. Screens a church already made stay open on Basic. */
export function planCanBuild(plan: string): boolean {
  return plan === "growth";
}

// ── Saving ─────────────────────────────────────────────────────────────────

export const MULTIVIEW_SCREENS_KEY = "mce-multiview-screens-v1";

function isItem(value: unknown): value is ScreenItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ScreenItem>;
  if (typeof item.id !== "string" || ![item.x, item.y, item.width, item.height].every(Number.isFinite)) return false;
  if (item.kind === "field") return typeof item.field === "string" && (item.field in FIELDS || isCustomField(item.field));
  if (item.kind === "image" || item.kind === "video") return typeof item.url === "string";
  if (item.kind === "text") return typeof item.text === "string";
  return item.kind === "panel" || item.kind === "camera";
}

/** Saved screens as read back, leaving out anything damaged instead of failing. */
export function readScreens(value: unknown): MultiviewScreen[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const screen = entry as Partial<MultiviewScreen> | null;
    if (!screen || typeof screen.id !== "string" || typeof screen.name !== "string" || !Array.isArray(screen.items)) return [];
    const items = screen.items.filter(isItem).map((item) => ({ ...item, ...keepOnScreen(item) }) as ScreenItem);
    const groups = (Array.isArray(screen.groups) ? screen.groups : []).filter((group) =>
      typeof group?.id === "string" && typeof group.name === "string" && items.some((item) => item.groupId === group.id));
    return [{ id: screen.id, name: screen.name, items, ...(groups.length ? { groups } : {}), ...(typeof screen.obsScene === "string" ? { obsScene: screen.obsScene } : {}), updatedAt: screen.updatedAt ?? "" }];
  });
}

export async function loadScreens(): Promise<MultiviewScreen[]> {
  return readScreens(await loadDockPreferenceList<unknown>(MULTIVIEW_SCREENS_KEY));
}

/** Kept with the Dock's own settings, so the Dock reads the same list. */
export async function saveScreens(screens: MultiviewScreen[]): Promise<void> {
  await saveDockPreferenceList(MULTIVIEW_SCREENS_KEY, screens);
}

export function upsertScreen(screens: MultiviewScreen[], screen: MultiviewScreen): MultiviewScreen[] {
  return screens.some((entry) => entry.id === screen.id)
    ? screens.map((entry) => (entry.id === screen.id ? screen : entry))
    : [...screens, screen];
}
