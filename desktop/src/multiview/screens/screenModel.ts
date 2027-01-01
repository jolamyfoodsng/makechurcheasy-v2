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
  /** Lyrics: lines shown at once. 0 or nothing shows them all. */
  maxLines?: number;
  /** Lyrics with more lines than that: shown in parts, or all of them, smaller. */
  overflow?: "next" | "shrink";
}
/** Words that stay the same, such as a heading or a web address. Long words shrink to fit the box. */
export interface TextItem extends ItemBase, WordLook { kind: "text"; text: string; size: number; align: TextAlign; color: string; /** A place for the church's own logo, used when it has one. */ logo?: boolean }
export type PanelShape = "rect" | "circle" | "line" | "triangle";
export interface PanelItem extends ItemBase {
  kind: "panel"; label: string; fill: string; line: string; lineSide: LineSide;
  shape?: PanelShape; radius?: number; border?: BorderLook; shadow?: boolean;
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
export type ScreenItem = FieldItem | TextItem | PanelItem | MediaBoxItem | CameraItem;
export type NewItem = ScreenItem extends infer T ? (T extends ScreenItem ? Omit<T, "id"> : never) : never;

/** What is drawn: everything undo, history and templates work on. */
export interface ScreenDesign { items: ScreenItem[]; groups?: ScreenGroup[] }
export interface MultiviewScreen extends ScreenDesign { id: string; name: string; updatedAt: string; /** The OBS scene it was sent to from the app. */ obsScene?: string }

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `s-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const withId = (item: NewItem): ScreenItem => ({ ...item, id: newId() }) as ScreenItem;

export function fieldItem(field: FieldId, box?: Partial<Box>, more?: Partial<Pick<FieldItem, "size" | "align" | "color" | "sample" | "name">> & WordLook): NewItem {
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

export function textItem(text: string, box: Box, more?: Partial<Pick<TextItem, "size" | "align" | "color" | "logo">> & WordLook): NewItem {
  return { kind: "text", text, size: 60, align: "center", color: WHITE, weight: 800, ...more, ...box };
}

// ── Starting layouts ───────────────────────────────────────────────────────

export type StartingLayoutId = "confession" | "speaker-scripture" | "testimony" | "bible-worship" | "side" | "prayer" | "empty";

const camera = (box: Box): NewItem => ({ kind: "camera", scene: "", ...box });
const panel = (label: string, lineSide: LineSide, box: Box): NewItem => ({ kind: "panel", label, fill: "#0E2238", line: "#E8B657", lineSide, ...box });
const art = (label: string, file: string, box: Box, ratio = 16 / 9): NewItem => ({ kind: "image", label, mediaId: "", url: `/multiview-templates/${file}.webp`, ratio, fit: "contain", ...box });
const logo = (box: Box, size: number): NewItem => textItem("YOUR LOGO", box, { size, weight: 900, font: "montserrat", logo: true });
export const FULL_BOX: Box = { x: 0, y: 0, width: SCREEN_W, height: SCREEN_H };

const PURPLE = "#5C0986", YELLOW = "#FFD84D";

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
  "speaker-scripture": () => [
    camera({ x: 21, y: 165, width: 567, height: 743 }),
    art("Design", "speaker-scripture", FULL_BOX),
    fieldItem("bible-reference-version", { x: 646, y: 222, width: 1200, height: 54 }, { size: 36, color: "#F8F51C", font: "montserrat", weight: 800, sample: "Hebrews 11:3 (NKJV)" }),
    fieldItem("bible-text", { x: 646, y: 274, width: 1210, height: 400 }, {
      size: 45, font: "montserrat", weight: 700, lineHeight: 1.37, top: true,
      sample: "By faith we understand that the worlds were framed by the word of God, so that the things which are seen were not made of things which are visible.",
    }),
    logo({ x: 660, y: 770, width: 200, height: 90 }, 30),
    textItem("YOUR*EVENT.*", { x: 1540, y: 745, width: 322, height: 150 }, { size: 92, align: "right", font: "anton", weight: 400, stretch: 78, highlight: "#12D5F2" }),
  ],
  testimony: () => [
    camera({ x: 480, y: 0, width: 1440, height: 797 }),
    art("Design", "testimony", FULL_BOX),
    textItem("YOUR NAME\nAND WHAT\nTHE LORD\nHAS DONE…", { x: 20, y: 40, width: 440, height: 650 }, { size: 153, color: "#0A0705", font: "anton", weight: 400, stretch: 60, lineHeight: 0.9 }),
    textItem("yourchurch.org/\ntestimony/", { x: 62, y: 690, width: 368, height: 347 }, { size: 52, font: "anton", weight: 400, lineHeight: 1.08 }),
    art("Megaphone", "megaphone", { x: 430, y: 806, width: 240, height: 229 }, 1.05),
    textItem("TESTIMONIES INSPIRE\nFAITH IN OTHERS.", { x: 680, y: 830, width: 520, height: 230 }, { size: 86, align: "left", color: "#FFE838", font: "anton", weight: 400, stretch: 72, lineHeight: 1.03 }),
    textItem("PLEASE, USE THE LINK\nTO SHARE YOURS!", { x: 1250, y: 830, width: 520, height: 230 }, { size: 86, align: "left", font: "anton", weight: 400, stretch: 72, lineHeight: 1.03 }),
    logo({ x: 1690, y: 22, width: 210, height: 110 }, 34),
  ],
  "bible-worship": () => [
    camera(FULL_BOX),
    panel("Top graphic", "left", { x: 0, y: 0, width: 960, height: 250 }),
    panel("Bottom graphic", "top", { x: 0, y: 830, width: 1920, height: 250 }),
    fieldItem("bible-reference", { x: 60, y: 20, width: 600, height: 60 }),
    fieldItem("bible-version", { x: 720, y: 20, width: 200, height: 60 }, { align: "right" }),
    fieldItem("bible-text", { x: 60, y: 85, width: 860, height: 145 }),
    fieldItem("worship-title", { x: 100, y: 845, width: 900, height: 50 }),
    fieldItem("worship-section", { x: 1520, y: 845, width: 300, height: 50 }, { align: "right" }),
    fieldItem("worship-lyrics", { x: 100, y: 900, width: 1720, height: 150 }, { align: "center" }),
  ],
  side: () => [
    camera({ x: 720, y: 0, width: 1200, height: 1080 }),
    panel("Left graphic", "right", { x: 0, y: 0, width: 720, height: 1080 }),
    fieldItem("bible-reference", { x: 60, y: 70, width: 440, height: 60 }),
    fieldItem("bible-version", { x: 510, y: 70, width: 150, height: 60 }, { align: "right" }),
    fieldItem("bible-text", { x: 60, y: 140, width: 600, height: 400 }, { size: 46 }),
    fieldItem("worship-title", { x: 60, y: 620, width: 600, height: 60 }),
    fieldItem("worship-lyrics", { x: 60, y: 690, width: 600, height: 320 }, { size: 46 }),
  ],
  prayer: () => [
    camera(FULL_BOX),
    panel("Bottom graphic", "top", { x: 0, y: 820, width: 1920, height: 260 }),
    fieldItem("notes-heading", { x: 100, y: 840, width: 1720, height: 60 }),
    fieldItem("notes-text", { x: 100, y: 905, width: 1720, height: 145 }),
  ],
  empty: () => [],
};

export const STARTING_LAYOUTS: Array<{ id: StartingLayoutId; label: string }> = [
  { id: "confession", label: "Confession + scripture" },
  { id: "speaker-scripture", label: "Speaker + scripture" },
  { id: "testimony", label: "Share your testimony" },
  { id: "bible-worship", label: "Bible + worship" },
  { id: "side", label: "Side by side" },
  { id: "prayer", label: "Prayer" },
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
  if (item.kind === "text") return item.logo ? "Your logo" : item.text.replace(/[*\n]+/g, " ").trim() || "Text";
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

export type ScreenPlan = "free" | "basic" | "growth";
const PLAN_ORDER: ScreenPlan[] = ["free", "basic", "growth"];

/** Everything on the screen that is live: each camera, and Bible, worship and notes once each. */
export function livePartCount(items: ScreenItem[]): number {
  // Words typed in the Dock are like fixed text: they are not a live part of their own.
  const sources = new Set(items.flatMap((item) => (item.kind === "field" && !isCustomField(item.field) ? [FIELDS[item.field].source] : [])));
  return sources.size + items.filter((item) => item.kind === "camera").length;
}

/** The same rule as the other layouts: one camera on Free, graphics or two parts on Basic, three or more on Growth. */
export function screenPlan(items: ScreenItem[]): ScreenPlan {
  const parts = livePartCount(items);
  if (parts > 2) return "growth";
  // A shaped or framed camera needs more than the one plain scene Free may add.
  const plain = items.every((item) => item.kind === "camera" && !item.mask && !item.radius && !item.border && !item.fallback);
  return parts === 2 || !plain ? "basic" : "free";
}

export function planHasScreen(plan: string, items: ScreenItem[]): boolean {
  return PLAN_ORDER.indexOf(plan as ScreenPlan) >= PLAN_ORDER.indexOf(screenPlan(items));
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
