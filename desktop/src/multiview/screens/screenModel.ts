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
const MIN_W = 80;
const MIN_H = 40;

export type FieldSource = "worship" | "bible" | "notes";
export type FieldId =
  | "worship-title" | "worship-lyrics" | "worship-section"
  | "bible-reference" | "bible-text" | "bible-version"
  | "notes-heading" | "notes-text";

export interface FieldInfo {
  source: FieldSource;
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

export const FIELDS: Record<FieldId, FieldInfo> = {
  "worship-title": { source: "worship", label: "Song title", sample: "Amazing Grace", size: 34, color: GOLD, weight: 700, width: 800, height: 60 },
  "worship-lyrics": { source: "worship", label: "Lyrics", sample: "Amazing grace! how sweet the sound,\nthat saved a wretch like me!", size: 54, color: WHITE, weight: 700, width: 1400, height: 160 },
  "worship-section": { source: "worship", label: "Song section", sample: "Verse 1", size: 30, color: GOLD, weight: 600, width: 300, height: 60 },
  "bible-reference": { source: "bible", label: "Reference", sample: "Psalm 100:2", size: 36, color: GOLD, weight: 700, width: 600, height: 60 },
  "bible-text": { source: "bible", label: "Verse text", sample: "Serve the LORD with gladness: come before his presence with singing.", size: 42, color: WHITE, weight: 700, width: 900, height: 180 },
  "bible-version": { source: "bible", label: "Version", sample: "KJV", size: 30, color: GOLD, weight: 700, width: 200, height: 60 },
  "notes-heading": { source: "notes", label: "Heading", sample: "Prayer for our city", size: 40, color: GOLD, weight: 700, width: 900, height: 70 },
  "notes-text": { source: "notes", label: "Text", sample: "Lord, give us courage to love our neighbours.", size: 50, color: WHITE, weight: 700, width: 1200, height: 160 },
};

export const FIELD_IDS = Object.keys(FIELDS) as FieldId[];

export interface Box { x: number; y: number; width: number; height: number }
export type TextAlign = "left" | "center" | "right";
export type LineSide = "none" | "left" | "right" | "top" | "bottom";

interface ItemBase extends Box { id: string }
export interface FieldItem extends ItemBase {
  kind: "field";
  field: FieldId;
  /** The largest the words may be. Long words shrink to fit the box. */
  size: number;
  align: TextAlign;
  color: string;
  /** With no words: keep the graphic behind them, or hide it too. */
  whenEmpty: "keep" | "hide";
}
export interface PanelItem extends ItemBase { kind: "panel"; label: string; fill: string; line: string; lineSide: LineSide }
export interface MediaBoxItem extends ItemBase {
  kind: "image" | "video";
  label: string;
  mediaId: string;
  url: string;
  diskFileName?: string;
  filePath?: string;
  /** Width divided by height of the file itself. */
  ratio?: number;
  fit: "cover" | "contain";
}
export interface CameraItem extends ItemBase { kind: "camera"; /** Empty: chosen in the Dock. */ scene: string }
export type ScreenItem = FieldItem | PanelItem | MediaBoxItem | CameraItem;
export type NewItem = ScreenItem extends infer T ? (T extends ScreenItem ? Omit<T, "id"> : never) : never;

export interface MultiviewScreen { id: string; name: string; items: ScreenItem[]; updatedAt: string }

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `s-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const withId = (item: NewItem): ScreenItem => ({ ...item, id: newId() }) as ScreenItem;

export function fieldItem(field: FieldId, box?: Partial<Box>, more?: Partial<Pick<FieldItem, "size" | "align">>): NewItem {
  const info = FIELDS[field];
  const width = box?.width ?? info.width;
  const height = box?.height ?? info.height;
  return {
    kind: "field", field, width, height,
    x: box?.x ?? Math.round((SCREEN_W - width) / 2),
    y: box?.y ?? Math.round((SCREEN_H - height) / 2),
    size: more?.size ?? info.size,
    align: more?.align ?? "left",
    color: info.color,
    whenEmpty: "keep",
  };
}

// ── Starting layouts ───────────────────────────────────────────────────────

export type StartingLayoutId = "bible-worship" | "side" | "prayer" | "empty";

const camera = (box: Box): NewItem => ({ kind: "camera", scene: "", ...box });
const panel = (label: string, lineSide: LineSide, box: Box): NewItem => ({ kind: "panel", label, fill: "#0E2238", line: "#E8B657", lineSide, ...box });
const FULL: Box = { x: 0, y: 0, width: SCREEN_W, height: SCREEN_H };

const LAYOUT_ITEMS: Record<StartingLayoutId, () => NewItem[]> = {
  "bible-worship": () => [
    camera(FULL),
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
    camera(FULL),
    panel("Bottom graphic", "top", { x: 0, y: 820, width: 1920, height: 260 }),
    fieldItem("notes-heading", { x: 100, y: 840, width: 1720, height: 60 }),
    fieldItem("notes-text", { x: 100, y: 905, width: 1720, height: 145 }),
  ],
  empty: () => [],
};

export const STARTING_LAYOUTS: Array<{ id: StartingLayoutId; label: string }> = [
  { id: "bible-worship", label: "Bible + worship" },
  { id: "side", label: "Side by side" },
  { id: "prayer", label: "Prayer" },
  { id: "empty", label: "Empty" },
];

export function startingItems(id: StartingLayoutId): ScreenItem[] {
  return LAYOUT_ITEMS[id]().map(withId);
}

export function addItem(items: ScreenItem[], item: NewItem): { items: ScreenItem[]; id: string } {
  const added = withId(item);
  return { items: [...items, added], id: added.id };
}

export function itemLabel(item: ScreenItem): string {
  if (item.kind === "field") return FIELDS[item.field].label;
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

export type Spot = "left" | "right" | "top" | "bottom" | "fill";

/** Puts a graphic or camera against an edge. A picture keeps its own shape, so it is not cut off. */
export function placeBox(item: ScreenItem, spot: Spot): Box {
  if (spot === "fill") return { ...FULL };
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

/** The graphic a field sits on: the nearest one behind it that holds the middle of its box. */
export function graphicBehind(items: ScreenItem[], fieldId: string): ScreenItem | undefined {
  const index = items.findIndex((item) => item.id === fieldId);
  if (index < 0) return undefined;
  const { x, y, width, height } = items[index];
  const cx = x + width / 2, cy = y + height / 2;
  return items.slice(0, index).reverse().find((item) =>
    item.kind !== "field" && item.kind !== "camera"
    && cx >= item.x && cx <= item.x + item.width && cy >= item.y && cy <= item.y + item.height);
}

// ── Plans ──────────────────────────────────────────────────────────────────

export type ScreenPlan = "free" | "basic" | "growth";
const PLAN_ORDER: ScreenPlan[] = ["free", "basic", "growth"];

/** Everything on the screen that is live: each camera, and Bible, worship and notes once each. */
export function livePartCount(items: ScreenItem[]): number {
  const sources = new Set(items.flatMap((item) => (item.kind === "field" ? [FIELDS[item.field].source] : [])));
  return sources.size + items.filter((item) => item.kind === "camera").length;
}

/** The same rule as the other layouts: one part on Free, two on Basic, three or more on Growth. */
export function screenPlan(items: ScreenItem[]): ScreenPlan {
  const parts = livePartCount(items);
  return parts <= 1 ? "free" : parts === 2 ? "basic" : "growth";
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
  if (item.kind === "field") return typeof item.field === "string" && item.field in FIELDS;
  if (item.kind === "image" || item.kind === "video") return typeof item.url === "string";
  return item.kind === "panel" || item.kind === "camera";
}

/** Saved screens as read back, leaving out anything damaged instead of failing. */
export function readScreens(value: unknown): MultiviewScreen[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const screen = entry as Partial<MultiviewScreen> | null;
    if (!screen || typeof screen.id !== "string" || typeof screen.name !== "string" || !Array.isArray(screen.items)) return [];
    const items = screen.items.filter(isItem).map((item) => ({ ...item, ...keepOnScreen(item) }) as ScreenItem);
    return [{ id: screen.id, name: screen.name, items, updatedAt: screen.updatedAt ?? "" }];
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
