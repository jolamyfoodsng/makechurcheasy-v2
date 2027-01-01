/**
 * superSource.ts — one-tap Multi-View layouts whose boxes glide on screen.
 *
 * Tapping a layout keeps the same OBS scene items and moves them to their new
 * boxes. The whole move is sent to OBS as one batch that OBS plays back itself,
 * one step per video frame, so the Dock does no per-frame work while a service
 * is on screen.
 */
import type { GalleryLayout, GallerySlot, SlotShape } from "./galleryLayouts";

export interface Rect { x: number; y: number; width: number; height: number }
export interface SlotFraming { displayMode: "fill" | "fit" | "custom"; zoom: number; focalX: number; focalY: number }

const W = 1920;
const H = 1080;

// ── Layouts ────────────────────────────────────────────────────────────────

type Box = [x: number, y: number, width: number, height: number];

/** Boxes are listed in order: the first scene on the card goes in box 1, and later boxes sit on top. */
function quickLayout(id: string, name: string, boxes: Box[], shapes: Array<SlotShape | undefined> = []): GalleryLayout {
  return {
    id: `quick:${id}`,
    name,
    description: "",
    category: "hybrid",
    slots: boxes.map(([x, y, width, height], index): GallerySlot => ({
      id: `box${index + 1}`,
      label: `Box ${index + 1}`,
      contentType: "camera",
      x, y, width, height,
      zIndex: index + 1,
      ...(shapes[index] ? { shape: shapes[index] } : {}),
    })),
    useCases: [],
    scenePrefix: "MV",
  };
}

/** How far in from each side the diagonal line starts. Steep enough that a face in the middle of either half stays whole. */
const DIAGONAL_EDGE = 576;

export const QUICK_LAYOUTS: GalleryLayout[] = [
  quickLayout("full", "Full", [[0, 0, W, H]]),
  quickLayout("halves", "Halves", [[0, 0, 960, H], [960, 0, 960, H]]),
  quickLayout("lead-side", "Large + side", [[0, 0, 1340, H], [1340, 0, 580, H]]),
  quickLayout("corner", "Inset", [[0, 0, W, H], [1300, 700, 560, 315]]),
  quickLayout("top-bottom", "Top and bottom", [[240, 0, 1440, 540], [240, 540, 1440, 540]]),
  quickLayout("lead-below", "Large + strip", [[0, 0, W, 780], [0, 780, W, 300]]),
  quickLayout("float", "Floating pair", [[60, 150, 1200, 780], [1290, 330, 570, 420]]),
  quickLayout("lead-inset", "Large + inset", [[60, 60, 1560, 878], [1310, 730, 550, 310]]),
  quickLayout("diagonal", "Diagonal", [[0, 0, W - DIAGONAL_EDGE, H], [DIAGONAL_EDGE, 0, W - DIAGONAL_EDGE, H]], ["diagonal-left", "diagonal-right"]),
  quickLayout("circle-inset", "Circle inset", [[0, 0, W, H], [1390, 550, 470, 470]], [undefined, "circle"]),
  quickLayout("pulpit", "Pulpit", [[0, 0, W, H], [100, 110, 580, 860]]),
  quickLayout("overlap", "Overlap", [[80, 80, 1140, 641], [700, 359, 1140, 641]]),
  quickLayout("newsroom", "Newsroom", [[0, 0, 960, 600], [960, 0, 960, 600], [0, 600, W, 480]]),
  quickLayout("thirds", "Thirds", [[0, 216, 640, 648], [640, 216, 640, 648], [1280, 216, 640, 648]]),
  quickLayout("lead-two", "Large + two", [[0, 0, 1300, H], [1300, 0, 620, 540], [1300, 540, 620, 540]]),
  quickLayout("top-two", "One over two", [[360, 0, 1200, 540], [0, 540, 960, 540], [960, 540, 960, 540]]),
  quickLayout("four", "Four", [[0, 0, 960, 540], [960, 0, 960, 540], [0, 540, 960, 540], [960, 540, 960, 540]]),
  quickLayout("lead-three", "Large + three", [[0, 0, 1300, H], [1300, 0, 620, 360], [1300, 360, 620, 360], [1300, 720, 620, 360]]),
  quickLayout("six", "Six", [[0, 0, 640, 540], [640, 0, 640, 540], [1280, 0, 640, 540], [0, 540, 640, 540], [640, 540, 640, 540], [1280, 540, 640, 540]]),
];

export function getQuickLayout(layoutId: string): GalleryLayout | undefined {
  return QUICK_LAYOUTS.find((layout) => layout.id === layoutId);
}

// ── Boxes that are not rectangles ──────────────────────────────────────────

/** Whether a layout has a circle or diagonal, which OBS has to cut out of the picture. */
export function hasShapes(layoutId: string): boolean {
  return Boolean(getQuickLayout(layoutId)?.slots.some((slot) => slot.shape));
}

function diagonalPoints(shape: SlotShape, { x, y, width, height }: Rect): Array<[number, number]> {
  const slant = width * ((W - 2 * DIAGONAL_EDGE) / (W - DIAGONAL_EDGE));
  return shape === "diagonal-left"
    ? [[x, y], [x + width, y], [x + width - slant, y + height], [x, y + height]]
    : [[x + slant, y], [x + width, y], [x + width, y + height], [x, y + height]];
}

/** The outline as an SVG path, which canvas can draw too. */
export function shapePath(shape: SlotShape, rect: Rect): string {
  if (shape !== "circle") return `M${diagonalPoints(shape, rect).map((point) => point.join(" ")).join("L")}Z`;
  const [rx, ry] = [rect.width / 2, rect.height / 2];
  return `M${rect.x} ${rect.y + ry}a${rx} ${ry} 0 1 0 ${rect.width} 0a${rx} ${ry} 0 1 0 ${-rect.width} 0Z`;
}

/** The same outline as a CSS clip-path for an element that covers `within`. */
export function shapeClip(shape: SlotShape, rect: Rect, within: Rect): string {
  const left = (x: number) => `${((x - within.x) / within.width) * 100}%`;
  const top = (y: number) => `${((y - within.y) / within.height) * 100}%`;
  if (shape !== "circle") return `polygon(${diagonalPoints(shape, rect).map(([x, y]) => `${left(x)} ${top(y)}`).join(", ")})`;
  const radii = `${(rect.width / 2 / within.width) * 100}% ${(rect.height / 2 / within.height) * 100}%`;
  return `ellipse(${radii} at ${left(rect.x + rect.width / 2)} ${top(rect.y + rect.height / 2)})`;
}

/** Spacing can squash a circle's box a little; keep the circle round. */
export function squareRect({ x, y, width, height }: Rect): Rect {
  const size = Math.min(width, height);
  return { x: Math.round(x + (width - size) / 2), y: Math.round(y + (height - size) / 2), width: size, height: size };
}

/** A layout the church drew itself. Boxes are in 1920×1080 canvas pixels. */
export interface OwnLayout { id: string; name: string; boxes: Rect[] }

export function buildOwnLayout(own: OwnLayout): GalleryLayout {
  const boxes = own.boxes.map(({ x, y, width, height }): Box => [x, y, width, height]);
  return { ...quickLayout("", own.name, boxes), id: `own:${own.id}` };
}

/** Keeps a drawn box on the screen, big enough to see, and lined up with the grid. */
export function snapBox(rect: Rect, grid = 20): Rect {
  const snap = (value: number) => Math.round(value / grid) * grid;
  const width = Math.min(W, Math.max(160, snap(rect.width)));
  const height = Math.min(H, Math.max(100, snap(rect.height)));
  return {
    width, height,
    x: Math.min(W - width, Math.max(0, snap(rect.x))),
    y: Math.min(H - height, Math.max(0, snap(rect.y))),
  };
}

// ── Plans ──────────────────────────────────────────────────────────────────

export type LayoutPlan = "free" | "basic" | "growth";
const PLAN_ORDER: LayoutPlan[] = ["free", "basic", "growth"];
/** Free shows one scene, Basic any two together, and Growth three or more and the designed looks. */
const LAYOUT_PLANS: Record<string, LayoutPlan> = {
  "quick:full": "free",
  "quick:halves": "basic",
  "quick:lead-side": "basic",
  "quick:corner": "basic",
  "quick:top-bottom": "basic",
};

/** The lowest plan that includes a layout. Templates chosen before this rule stay on Basic. */
export function layoutPlan(layoutId: string): LayoutPlan {
  return LAYOUT_PLANS[layoutId] ?? (/^(quick|own):/.test(layoutId) ? "growth" : "basic");
}

/** Service moments, and making room for a verse, come with Growth. */
export function planHasMoments(plan: string): boolean {
  return plan === "growth";
}

export function planHasLayout(plan: string, layoutId: string): boolean {
  return PLAN_ORDER.indexOf(plan as LayoutPlan) >= PLAN_ORDER.indexOf(layoutPlan(layoutId));
}

// ── Speed ──────────────────────────────────────────────────────────────────

export const DEFAULT_GLIDE_MS = 700;
export const GLIDE_SPEEDS: Array<{ ms: number; key: string; label: string }> = [
  { ms: 0, key: "cut", label: "No animation" },
  { ms: 400, key: "fast", label: "Fast" },
  { ms: DEFAULT_GLIDE_MS, key: "smooth", label: "Smooth" },
  { ms: 1200, key: "slow", label: "Slow" },
];

export type GlideStyle = "smooth" | "stagger" | "bounce" | "zoom";
export const GLIDE_STYLES: Array<{ id: GlideStyle; label: string }> = [
  { id: "smooth", label: "Glide" },
  { id: "stagger", label: "One by one" },
  { id: "bounce", label: "Soft bounce" },
  { id: "zoom", label: "Zoom" },
];

// ── Carrying the card's scenes from one layout to the next ─────────────────

/** A scene that has no box in the current layout; it returns when a bigger layout is chosen. */
export interface WaitingScene { sceneName: string; framing?: SlotFraming; thumbnail?: string }

export interface LayoutContent {
  layoutId: string;
  assignments: Record<string, string>;
  slotModes: Record<string, "scene" | "source">;
  slotFraming: Record<string, SlotFraming>;
  slotThumbnails: Record<string, string>;
  waitingScenes?: WaitingScene[];
}

/** Every scene on the card, in box order, then the ones waiting for a box. */
export function scenesOnCard(content: LayoutContent, from: GalleryLayout | undefined): WaitingScene[] {
  const scenes: WaitingScene[] = [];
  for (const slot of from?.slots ?? []) {
    const sceneName = content.assignments[slot.id];
    if (!sceneName || content.slotModes?.[slot.id] === "source") continue;
    scenes.push({ sceneName, framing: content.slotFraming?.[slot.id], thumbnail: content.slotThumbnails?.[slot.id] });
  }
  const placed = new Set(scenes.map((scene) => scene.sceneName));
  scenes.push(...(content.waitingScenes ?? []).filter((scene) => !placed.has(scene.sceneName)));
  return scenes;
}

/** `first` puts those scenes in the first boxes; the card's other scenes follow in their usual order. */
export function moveScenesToLayout(
  content: LayoutContent,
  from: GalleryLayout | undefined,
  to: GalleryLayout,
  first: WaitingScene[] = [],
): LayoutContent {
  const names = new Set(first.map((scene) => scene.sceneName));
  const scenes = [...first, ...scenesOnCard(content, from).filter((scene) => !names.has(scene.sceneName))];

  const next: LayoutContent = { layoutId: to.id, assignments: {}, slotModes: {}, slotFraming: {}, slotThumbnails: {} };
  to.slots.forEach((slot, index) => {
    const scene = scenes[index];
    if (!scene) return;
    next.assignments[slot.id] = scene.sceneName;
    next.slotModes[slot.id] = "scene";
    if (scene.framing) next.slotFraming[slot.id] = scene.framing;
    if (scene.thumbnail) next.slotThumbnails[slot.id] = scene.thumbnail;
  });
  const waiting = scenes.slice(to.slots.length);
  next.waitingScenes = waiting.length ? waiting : undefined;
  return next;
}

const LEAD_LAYOUTS: Record<number, string> = { 2: "quick:lead-side", 3: "quick:lead-two", 4: "quick:lead-three" };

/** The card with the tapped box made big, or null when it already is. */
export function makeBoxBig<T extends LayoutContent>(card: T, layout: GalleryLayout, slotId: string): T | null {
  const main = layout.slots[mainBoxIndex(layout)];
  const slot = layout.slots.find((entry) => entry.id === slotId);
  if (!slot || !main || !card.assignments[slotId]) return null;
  const area = (box: GallerySlot) => box.width * box.height;
  if (area(slot) < area(main) * 0.95) return { ...card, ...swapBoxes(card, slot.id, main.id) };
  // Boxes of the same size: nothing to swap with, so give the tapped one a big box.
  const lead = getQuickLayout(LEAD_LAYOUTS[layout.slots.length] ?? "");
  const scenes = scenesOnCard(card, layout);
  if (!lead || lead.id === layout.id || scenes.length < lead.slots.length) return null;
  return { ...card, ...moveScenesToLayout(card, layout, lead, scenes.filter((scene) => scene.sceneName === card.assignments[slotId])) };
}

/** Index of the biggest box, the one a tapped box trades places with. */
export function mainBoxIndex(layout: GalleryLayout): number {
  const area = (slot: GallerySlot) => slot.width * slot.height;
  return layout.slots.reduce((best, slot, index) => (area(slot) > area(layout.slots[best]) ? index : best), 0);
}

export function swapBoxes(content: LayoutContent, a: string, b: string): LayoutContent {
  const swap = <T>(values: Record<string, T> | undefined): Record<string, T> => {
    const next = { ...(values ?? {}) };
    const [first, second] = [next[a], next[b]];
    if (second === undefined) delete next[a]; else next[a] = second;
    if (first === undefined) delete next[b]; else next[b] = first;
    return next;
  };
  return {
    ...content,
    assignments: swap(content.assignments),
    slotModes: swap(content.slotModes),
    slotFraming: swap(content.slotFraming),
    slotThumbnails: swap(content.slotThumbnails),
  };
}

// ── Service moments ────────────────────────────────────────────────────────

/** A layout with its scenes, saved under a name such as "Sermon". */
export interface ServiceMoment { id: string; name: string; layoutId: string; scenes: WaitingScene[] }

export function captureMoment(id: string, name: string, card: LayoutContent, layout: GalleryLayout): ServiceMoment {
  return { id, name, layoutId: layout.id, scenes: scenesOnCard({ ...card, waitingScenes: undefined }, layout) };
}

// ── Pictures that keep their shape ─────────────────────────────────────────

/** How a scene sits in its box when shapes are kept: words are shown whole, cameras fill the box. */
export function keepShape(sceneName: string, framing: SlotFraming, aspect: number): { framing: SlotFraming; shape?: (rect: Rect) => Rect } {
  if (framing.displayMode !== "fit") return { framing };
  if (isTextScene(sceneName)) return { framing, shape: (rect) => containRect(rect, aspect) };
  return { framing: { displayMode: "custom", zoom: 1, focalX: 0.5, focalY: 0.5 } };
}

// ── Making room for a verse ────────────────────────────────────────────────

/** Scenes whose words must stay readable: shown whole, never cut off or squeezed. */
export function isTextScene(sceneName: string): boolean {
  return /bible|scripture|verse|lyric|worship|presentation|slide|notes/i.test(sceneName);
}

export function findBibleScene(scenes: WaitingScene[]): string | undefined {
  const names = scenes.map((scene) => scene.sceneName);
  return names.find((name) => /bible|scripture|verse/i.test(name)) ?? names.find((name) => /^MCE Presentation$/i.test(name));
}

export interface AutoVerse { enabled: boolean; layoutId?: string; sceneName?: string }
/** The layout, and the scenes in its boxes, to go back to when the verse is cleared. */
export interface AutoReturn { layoutId: string; sceneNames: string[] }
interface AutoContent extends LayoutContent { autoVerse?: AutoVerse; autoReturn?: AutoReturn }

export const DEFAULT_VERSE_LAYOUT = "quick:lead-side";

/** The card with a verse on screen, or null when it should stay as it is. */
export function showVerseLayout<T extends AutoContent>(card: T, find: (id: string) => GalleryLayout | undefined): T | null {
  if (!card.autoVerse?.enabled || card.autoReturn) return null;
  const from = find(card.layoutId);
  const scenes = scenesOnCard(card, from);
  // A chosen layout that was deleted, or needs more scenes than there are, falls back to the usual one.
  const to = [card.autoVerse.layoutId, DEFAULT_VERSE_LAYOUT]
    .map((id) => (id ? find(id) : undefined))
    .find((layout) => layout && layout.slots.length <= scenes.length);
  const names = scenes.map((scene) => scene.sceneName);
  const bible = card.autoVerse.sceneName && names.includes(card.autoVerse.sceneName) ? card.autoVerse.sceneName : findBibleScene(scenes);
  if (!from || !to || !bible || scenes.length < 2) return null;

  const boxed = Object.values(card.assignments).filter(Boolean);
  const others = names.filter((name) => name !== bible);
  // Never go back to a layout with an empty Bible box in it.
  const autoReturn = boxed.includes(bible)
    ? { layoutId: "quick:full", sceneNames: others }
    : { layoutId: card.layoutId, sceneNames: boxed };
  const first = scenes.filter((scene) => scene.sceneName === bible);
  return { ...card, ...moveScenesToLayout(card, from, to, first), autoReturn };
}

/** No verse is up, so an empty Bible box closes: the switch was just turned on. */
export function closeEmptyVerse<T extends AutoContent>(card: T, find: (id: string) => GalleryLayout | undefined): T | null {
  if (!card.autoVerse?.enabled || card.autoReturn) return null;
  const boxed = Object.values(card.assignments).filter(Boolean);
  const bible = card.autoVerse.sceneName ?? findBibleScene(scenesOnCard(card, find(card.layoutId)));
  const sceneNames = boxed.filter((name) => name !== bible);
  if (!bible || !boxed.includes(bible) || sceneNames.length === 0) return null;
  return hideVerseLayout({ ...card, autoReturn: { layoutId: "quick:full", sceneNames } }, find);
}

export function hideVerseLayout<T extends AutoContent>(card: T, find: (id: string) => GalleryLayout | undefined): T | null {
  const back = card.autoReturn;
  if (!back) return null;
  const from = find(card.layoutId);
  const to = find(back.layoutId) ?? find("quick:full");
  if (!to) return null;
  const scenes = scenesOnCard(card, from);
  const first = back.sceneNames.flatMap((name) => scenes.filter((scene) => scene.sceneName === name));
  return { ...card, ...moveScenesToLayout(card, from, to, first), autoReturn: undefined };
}

// ── The move ───────────────────────────────────────────────────────────────

export interface ObsRequest { requestType: string; requestData?: Record<string, unknown> }

export interface GlideItem {
  sceneItemId: number;
  /** Where the box is now. Leave out for a box that is coming on screen. */
  from?: Rect;
  /** For a box coming on screen: begin here, not off screen, because it replaces a box that is there now. */
  startAt?: Rect;
  noShadow?: boolean;
  /** Where it goes. Leave out for a box that is leaving the screen. */
  to?: Rect;
  transform: (rect: Rect) => Record<string, unknown>;
  /** The part of the box the picture covers, when it keeps its own shape. */
  shape?: (rect: Rect) => Rect;
  /** The soft shadow that travels under the box. */
  shadowItemId?: number;
}

/** Rounds a box's corners with a mask on the helper scene that holds its picture. */
export interface BoxMask {
  sourceName: string;
  filterName: string;
  /** Mask picture for the finished box. Leave out for square corners. */
  file?: string;
  /** The box is a circle or a diagonal: cut it out for the whole move, not only at the end. */
  shaped?: boolean;
  /** The finished box shows only part of the picture, so a mask cannot travel with it. */
  cropped: boolean;
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Goes a few percent too far, then settles. */
const easeBounce = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

/** The same box pushed just past the closest edge of the screen. */
export function offScreen(rect: Rect, canvas: { width: number; height: number }): Rect {
  const exits = [
    { travel: canvas.width - rect.x, rect: { ...rect, x: canvas.width } },
    { travel: rect.x + rect.width, rect: { ...rect, x: -rect.width } },
    { travel: canvas.height - rect.y, rect: { ...rect, y: canvas.height } },
    { travel: rect.y + rect.height, rect: { ...rect, y: -rect.height } },
  ];
  return exits.reduce((best, exit) => (exit.travel < best.travel ? exit : best)).rect;
}

/** The same box shrunk to a small point in its middle. */
function shrunk(rect: Rect): Rect {
  const width = rect.width * 0.04;
  const height = rect.height * 0.04;
  return { x: rect.x + (rect.width - width) / 2, y: rect.y + (rect.height - height) / 2, width, height };
}

/** The biggest area of the given shape (width ÷ height) that fits in the box, centred. */
export function containRect(rect: Rect, aspect: number): Rect {
  const width = Math.min(rect.width, rect.height * aspect);
  const height = width / aspect;
  return { x: rect.x + (rect.width - width) / 2, y: rect.y + (rect.height - height) / 2, width, height };
}

/** Clear space around the shadow picture, as a share of its width and height. */
export const SHADOW_PADDING = 0.06;

function shadowTransform({ x, y, width, height }: Rect): Record<string, unknown> {
  const outerWidth = width / (1 - 2 * SHADOW_PADDING);
  const outerHeight = height / (1 - 2 * SHADOW_PADDING);
  return {
    positionX: x - outerWidth * SHADOW_PADDING,
    positionY: y - outerHeight * SHADOW_PADDING,
    scaleX: 1, scaleY: 1, rotation: 0,
    boundsType: "OBS_BOUNDS_STRETCH", boundsWidth: outerWidth, boundsHeight: outerHeight,
    boundsAlignment: 0, cropLeft: 0, cropTop: 0, cropRight: 0, cropBottom: 0,
  };
}

const sameRect = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;

/** Every step of the move, for OBS to play one per video frame. */
export function buildGlideRequests(
  sceneName: string,
  items: GlideItem[],
  canvas: { width: number; height: number },
  durationMs: number,
  fps: number,
  style: GlideStyle = "smooth",
): ObsRequest[] {
  const place = (item: GlideItem, box: Rect): ObsRequest[] => {
    const rect = item.shape ? item.shape(box) : box;
    const set = (sceneItemId: number, sceneItemTransform: Record<string, unknown>): ObsRequest => ({
      requestType: "SetSceneItemTransform",
      requestData: { sceneName, sceneItemId, sceneItemTransform },
    });
    return [
      ...(item.shadowItemId === undefined ? [] : [set(item.shadowItemId, shadowTransform(rect))]),
      set(item.sceneItemId, item.transform(rect)),
    ];
  };
  const enable = (sceneItemId: number, sceneItemEnabled: boolean): ObsRequest => ({
    requestType: "SetSceneItemEnabled",
    requestData: { sceneName, sceneItemId, sceneItemEnabled },
  });
  const away = (rect: Rect) => (style === "zoom" ? shrunk(rect) : offScreen(rect, canvas));

  const requests: ObsRequest[] = [];
  const moves: Array<{ item: GlideItem; from: Rect; to: Rect }> = [];
  for (const item of items) {
    const from = item.from ?? item.startAt ?? (item.to && away(item.to));
    const to = item.to ?? (item.from && away(item.from));
    if (!from || !to) continue;
    if (!item.from || item.shadowItemId !== undefined) requests.push(...place(item, from));
    if (item.shadowItemId !== undefined) requests.push(enable(item.shadowItemId, true));
    if (!item.from) requests.push(enable(item.sceneItemId, true));
    moves.push({ item, from, to: item.shape ? item.shape(to) : to });
  }

  const moving = moves.filter(({ from, to }) => !sameRect(from, to));
  const gap = style === "stagger" && moving.length > 1 ? Math.min(0.25, 0.75 / (moving.length - 1)) : 0;
  const length = 1 + gap * Math.max(0, moving.length - 1);
  const ease = style === "bounce" ? easeBounce : easeInOut;
  const steps = durationMs > 0 ? Math.max(1, Math.round((durationMs * length / 1000) * Math.min(60, Math.max(10, fps)))) : 1;
  const framesPerStep = Math.max(1, Math.round(fps / 60));
  for (let step = 1; step < steps && moving.length > 0; step += 1) {
    moving.forEach(({ item, from, to }, index) => {
      const at = (when: number) => clamp01((when / steps) * length - gap * index);
      if (at(step) === at(step - 1)) return; // waiting for its turn, or already there
      const t = ease(at(step));
      const between = (a: number, b: number) => a + (b - a) * t;
      requests.push(...place(item, {
        x: between(from.x, to.x),
        y: between(from.y, to.y),
        width: Math.max(1, between(from.width, to.width)),
        height: Math.max(1, between(from.height, to.height)),
      }));
    });
    requests.push({ requestType: "Sleep", requestData: { sleepFrames: framesPerStep } });
  }
  // The last step is always exact, also for boxes that did not have to move.
  for (const { item, to } of moves) {
    if (item.to) requests.push(...place(item, to));
    else {
      requests.push(enable(item.sceneItemId, false));
      if (item.shadowItemId !== undefined) requests.push(enable(item.shadowItemId, false));
    }
  }
  return requests;
}

// ── Running it against OBS ─────────────────────────────────────────────────

interface ObsSceneItem {
  sourceName: string;
  sceneItemId: number;
  sceneItemIndex: number;
  sceneItemEnabled: boolean;
  sceneItemTransform?: { positionX?: number; positionY?: number; width?: number; height?: number; cropLeft?: number; cropRight?: number; cropTop?: number; cropBottom?: number; sourceWidth?: number; sourceHeight?: number };
}

export interface GlideClient {
  call(requestType: string, requestData?: Record<string, unknown>): Promise<unknown>;
  callBatch(requests: ObsRequest[], executionType?: 0 | 1 | 2): Promise<unknown>;
}

export interface GlideTarget {
  sceneName: string;
  /** Scenes that have a box in the new layout. */
  boxes: Array<{ sceneName: string; rect: Rect; zIndex: number; framing: SlotFraming; shape?: (rect: Rect) => Rect; mask?: BoxMask;
    /** The same scene as another layout placed it, with or without its cut-out. The box takes over from there. */
    twinName?: string }>;
  /** Scenes on the card without a box: they leave the screen but stay ready. */
  waiting: string[];
  /** Scenes an earlier layout put here that the card no longer uses. */
  removed: string[];
  /** Set when the background is itself an OBS scene, so it is never mistaken for a box. */
  backgroundSceneName?: string;
  backgroundSourceName: string;
  frameSourceName: string;
  shadowSourceName: string;
  /** Picture file for the shadows. Leave out for no shadows. */
  shadowFile?: string;
  style?: GlideStyle;
  canvas: { width: number; height: number };
  durationMs: number;
  transform: (source: { width: number; height: number }, rect: Rect, framing: SlotFraming) => Record<string, unknown>;
}

const SERIAL_FRAME = 1;

/** One more hidden copy of the shadow picture in the scene. */
async function addShadow(client: GlideClient, { sceneName, shadowSourceName, shadowFile }: GlideTarget): Promise<number> {
  const created = await client.call("CreateSceneItem", { sceneName, sourceName: shadowSourceName, sceneItemEnabled: false })
    .catch(() => client.call("CreateInput", {
      sceneName, inputName: shadowSourceName, inputKind: "image_source", inputSettings: { file: shadowFile }, sceneItemEnabled: false,
    }));
  return (created as { sceneItemId: number }).sceneItemId;
}

/**
 * Glides the scene to a new layout. Resolves to false, with nothing changed,
 * when none of the card's boxes are in the scene yet and it has to be built first.
 */
export async function glideToLayout(client: GlideClient, target: GlideTarget): Promise<boolean> {
  const { sceneName, canvas } = target;
  let list: ObsSceneItem[];
  try {
    const response = await client.call("GetSceneItemList", { sceneName }) as { sceneItems?: ObsSceneItem[] };
    list = [...(response.sceneItems ?? [])].sort((a, b) => a.sceneItemIndex - b.sceneItemIndex);
  } catch {
    return false; // the scene has not been made yet
  }

  const background = list.find((item) => item.sourceName === (target.backgroundSceneName || target.backgroundSourceName));
  const frame = list.find((item) => item.sourceName === target.frameSourceName);
  const shadows = list.filter((item) => item.sourceName === target.shadowSourceName);
  const pool = list.filter((item) => item !== background && item !== frame && !shadows.includes(item));
  const take = (name: string) => {
    const index = pool.findIndex((item) => item.sourceName === name);
    return index < 0 ? undefined : pool.splice(index, 1)[0];
  };

  const found = target.boxes.map((box) => {
    const item = take(box.sceneName);
    return { box, item, twin: item || !box.twinName ? undefined : take(box.twinName) };
  });
  if (!found.some(({ item, twin }) => item || twin)) return false;

  const videoSettings = await client.call("GetVideoSettings").catch(() => null) as { fpsNumerator?: number; fpsDenominator?: number } | null;
  const fps = (videoSettings?.fpsNumerator ?? 30) / (videoSettings?.fpsDenominator || 1) || 30;

  const rectOf = (item: ObsSceneItem): Rect | undefined => {
    const now = item.sceneItemTransform;
    if (!item.sceneItemEnabled || !now?.width || !now?.height) return undefined;
    return { x: now.positionX ?? 0, y: now.positionY ?? 0, width: now.width, height: now.height };
  };
  const sizeOf = (item?: ObsSceneItem) => ({
    width: item?.sceneItemTransform?.sourceWidth || canvas.width,
    height: item?.sceneItemTransform?.sourceHeight || canvas.height,
  });

  const items: Array<GlideItem & { zIndex: number }> = [];
  const staleIds: number[] = [];
  for (const { box, item, twin } of found) {
    // New boxes are added hidden, so they never flash at full size before the move.
    const sceneItemId = item?.sceneItemId ?? (await client.call("CreateSceneItem", {
      sceneName, sourceName: box.sceneName, sceneItemEnabled: false,
    }) as { sceneItemId: number }).sceneItemId;
    const size = sizeOf(item);
    if (twin) staleIds.push(twin.sceneItemId);
    items.push({
      sceneItemId,
      from: item && rectOf(item),
      startAt: twin && rectOf(twin),
      noShadow: box.mask?.shaped,
      to: box.rect,
      zIndex: box.zIndex,
      shape: box.shape,
      transform: (rect) => target.transform(size, rect, box.framing),
    });
  }

  const leaving: GlideItem[] = [];
  const addLeaving = (name: string, remove: boolean) => {
    for (let item = take(name); item; item = take(name)) {
      const size = sizeOf(item);
      const from = rectOf(item);
      const { sceneItemId } = item;
      if (from) leaving.push({ sceneItemId, from, transform: (rect) => target.transform(size, rect, { displayMode: "fit", zoom: 1, focalX: 0.5, focalY: 0.5 }) });
      if (remove) staleIds.push(sceneItemId);
    }
  };
  target.waiting.forEach((name) => addLeaving(name, false));
  target.removed.forEach((name) => addLeaving(name, true));

  const freeShadows = shadows.map((item) => item.sceneItemId);
  if (target.shadowFile) {
    for (const item of [...leaving, ...items].filter((entry) => !entry.noShadow)) item.shadowItemId = freeShadows.shift() ?? await addShadow(client, target);
  }

  // Back to front: background, boxes on their way out, boxes, frame, then
  // anything else in the scene (a ticker, a logo), which stays on top.
  const withShadow = (item: GlideItem) => (item.shadowItemId === undefined ? [item.sceneItemId] : [item.shadowItemId, item.sceneItemId]);
  const order = [
    ...(background ? [background.sceneItemId] : []),
    ...freeShadows,
    ...leaving.flatMap(withShadow),
    ...[...items].sort((a, b) => a.zIndex - b.zIndex).flatMap(withShadow),
    ...(frame ? [frame.sceneItemId] : []),
    ...pool.map((item) => item.sceneItemId),
  ];
  for (const id of staleIds) if (!order.includes(id)) order.unshift(id);
  const current = list.map((item) => item.sceneItemId);
  const setup: ObsRequest[] = order.some((id, index) => id !== current[index])
    ? order.map((sceneItemId, sceneItemIndex) => ({ requestType: "SetSceneItemIndex", requestData: { sceneName, sceneItemId, sceneItemIndex } }))
    : [];
  // Frames are one picture for the whole layout, so they come back once the boxes have landed.
  if (frame) setup.push({ requestType: "SetSceneItemEnabled", requestData: { sceneName, sceneItemId: frame.sceneItemId, sceneItemEnabled: false } });

  for (const sceneItemId of freeShadows) setup.push({ requestType: "SetSceneItemEnabled", requestData: { sceneName, sceneItemId, sceneItemEnabled: false } });

  // The new box appears in the same step, in the same place.
  for (const { twin } of found) if (twin) setup.push({ requestType: "SetSceneItemEnabled", requestData: { sceneName, sceneItemId: twin.sceneItemId, sceneItemEnabled: false } });

  const maskEnds: ObsRequest[] = [];
  for (const { box: { mask }, item } of found) {
    if (!mask) continue;
    const filter = { sourceName: mask.sourceName, filterName: mask.filterName };
    if (mask.shaped && mask.file) {
      setup.push(
        { requestType: "SetSourceFilterSettings", requestData: { ...filter, filterSettings: { image_path: mask.file } } },
        { requestType: "SetSourceFilterEnabled", requestData: { ...filter, filterEnabled: true } },
      );
      continue;
    }
    const now = item?.sceneItemTransform;
    // A mask only lines up while the whole picture shows. Otherwise corners are square until the box lands.
    if (mask.cropped || !mask.file || now?.cropLeft || now?.cropRight || now?.cropTop || now?.cropBottom) {
      setup.push({ requestType: "SetSourceFilterEnabled", requestData: { ...filter, filterEnabled: false } });
    }
    if (mask.file) {
      maskEnds.push(
        { requestType: "SetSourceFilterSettings", requestData: { ...filter, filterSettings: { image_path: mask.file } } },
        { requestType: "SetSourceFilterEnabled", requestData: { ...filter, filterEnabled: true } },
      );
    }
  }

  const cleanup: ObsRequest[] = [
    ...maskEnds,
    ...items.flatMap(withShadow).map((sceneItemId) => ({ requestType: "SetSceneItemLocked", requestData: { sceneName, sceneItemId, sceneItemLocked: true } })),
    ...staleIds.map((sceneItemId) => ({ requestType: "RemoveSceneItem", requestData: { sceneName, sceneItemId } })),
  ];

  const all = [...leaving, ...items];
  try {
    await client.callBatch([...setup, ...buildGlideRequests(sceneName, all, canvas, target.durationMs, fps, target.style), ...cleanup], SERIAL_FRAME);
  } catch {
    // Too old to play the move: go straight to the finished layout.
    await client.callBatch([...setup, ...buildGlideRequests(sceneName, all, canvas, 0, fps), ...cleanup], 0);
  }
  return true;
}
