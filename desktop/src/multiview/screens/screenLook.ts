/**
 * screenLook.ts — puts a Multi-View screen the church built into OBS.
 *
 * The cameras are OBS scenes at the bottom, and everything else is one page on top of them, with a
 * hole wherever a camera covers the graphics. One page keeps weak laptops comfortable.
 */

import { getOverlayBaseUrlSync } from "../../services/overlayUrl";
import { buildVersionedOverlayUrl } from "../../services/overlayVersion";
import type { GalleryLayout } from "../galleryLayouts";
import { containRect, isTextScene, moveScenesToLayout, scenesOnCard, type LayoutContent, type SlotFraming, type WaitingScene } from "../superSource";
import {
  FIELDS, fieldInfo, isCustomField, SCREEN_H, SCREEN_W,
  type Box, type CameraItem, type CountdownLook, type FieldId, type IdleMotion, type LineSide, type MultiviewScreen, type PageItem, type PanelItem, type PictureFraming, type ScreenGroup, type ScreenItem,
} from "./screenModel";
import { borderImage, isHidden, isShaped, itemAnimation, maskPath, maskPicture, showRules, type PlayAnimation, type ShowRules } from "./screenShapes";
import type { LiveWords } from "./livePacket";
import type { WordsItem } from "./screenWords";

export const SCREEN_LAYOUT_PREFIX = "screen:";
export const screenLayoutId = (screenId: string) => `${SCREEN_LAYOUT_PREFIX}${screenId}`;
export const isScreenLayoutId = (layoutId: string | null | undefined) => Boolean(layoutId?.startsWith(SCREEN_LAYOUT_PREFIX));

// ── The page ───────────────────────────────────────────────────────────────

interface LiveBase extends Box {
  /** Leaves the cameras in front of this item uncovered. Each is applied on its own, over the whole screen. */
  clips?: string[];
  /** The same for cameras cut out with a picture. */
  cuts?: Array<Box & { url: string }>;
  opacity?: number;
  rules?: ShowRules;
  enter?: PlayAnimation;
  exit?: PlayAnimation;
  idle?: IdleMotion;
}
export type LiveItem =
  | (LiveBase & WordsItem & { kind: "field"; field: FieldId; weight: number; maxLines?: number; overflow?: "next" | "shrink"; /** The footer has its own place on this screen. */ noFooter?: boolean; /** Words for a custom field nobody typed anything for yet. */ start?: string })
  | (LiveBase & WordsItem & { kind: "text"; text: string; weight: number; countdown?: CountdownLook & { id: string } })
  | (LiveBase & { kind: "panel"; fill: string; line: string; lineSide: LineSide } & Pick<PanelItem, "shape" | "radius" | "border" | "shadow" | "rotate" | "thick" | "paper">)
  | (LiveBase & { kind: "frame"; image: string })
  | (LiveBase & Pick<PageItem, "page" | "words"> & { kind: "page" })
  | (LiveBase & PictureFraming & { kind: "image" | "video"; url: string; fit: "cover" | "contain"; loop?: boolean; muted?: boolean; volume?: number; restart?: boolean });

/** Everything the page needs, kept in its address. */
export interface LiveScreen {
  items: LiveItem[];
  /** Words to start with, such as what was tested in the app. Live words replace them, and they expire. */
  words?: LiveWords;
  at?: number;
  /** Whose saved field words to read. */
  scope?: string;
}

const isCamera = (item: ScreenItem): item is CameraItem => item.kind === "camera";

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Cuts plain cameras in front of an item out of it. Two over each other would fill each other in again, so cut one rectangle per strip. */
function cameraHoles(holes: Box[]): string {
  const xs = [...new Set([0, SCREEN_W, ...holes.flatMap((c) => [c.x, c.x + c.width])])].sort((a, b) => a - b);
  const ys = [...new Set([0, SCREEN_H, ...holes.flatMap((c) => [c.y, c.y + c.height])])].sort((a, b) => a - b);
  const covered = (x: number, y: number) => holes.some((c) => x >= c.x && x < c.x + c.width && y >= c.y && y < c.y + c.height);
  let path = "";
  for (let j = 0; j + 1 < ys.length; j += 1) {
    for (let i = 0; i + 1 < xs.length; i += 1) {
      if (!covered(xs[i], ys[j])) path += `M${xs[i]} ${ys[j]}H${xs[i + 1]}V${ys[j + 1]}H${xs[i]}Z`;
    }
  }
  return `path("${path || "M0 0Z"}")`;
}

function cutOut(item: ScreenItem, moves: boolean, cameras: CameraItem[]): Pick<LiveBase, "clips" | "cuts"> {
  // Something that slides in, or has a shadow, can touch a camera its box does not.
  const near = cameras.filter((camera) => moves || overlaps(item, camera));
  const plain = near.filter((camera) => !isShaped(camera));
  const clips = [
    ...(plain.length ? [cameraHoles(plain)] : []),
    ...near.filter((camera) => isShaped(camera) && !maskPicture(camera)).map((camera) => `path(evenodd, "M0 0H${SCREEN_W}V${SCREEN_H}H0Z${maskPath(camera, camera)}")`),
  ];
  const cuts = near.flatMap((camera) => {
    const mask = maskPicture(camera);
    return mask ? [{ x: camera.x, y: camera.y, width: camera.width, height: camera.height, url: pageMediaUrl(mask) }] : [];
  });
  return { ...(clips.length ? { clips } : {}), ...(cuts.length ? { cuts } : {}) };
}

/** The app's local address can change between starts, so files it serves are asked for from the page's own address. */
function pageMediaUrl(item: { url: string; diskFileName?: string }): string {
  if (item.diskFileName) return `/uploads/${encodeURIComponent(item.diskFileName)}`;
  const local = /^https?:\/\/[^/]+(\/uploads\/.+)$/.exec(item.url);
  return local ? local[1] : item.url;
}

/** What the page draws, back to front. OBS draws the cameras; only their borders are here. */
export function liveItems(all: ScreenItem[], groups: ScreenGroup[] = []): LiveItem[] {
  const items = all.filter((item) => !isHidden(item, groups));
  const hasFooter = items.some((item) => item.kind === "field" && item.field === "notes-footer");
  return items.flatMap((item, index): LiveItem[] => {
    const { x, y, width, height } = item;
    const enter = itemAnimation(item, items, groups, "enter"), exit = itemAnimation(item, items, groups, "exit");
    const rules = showRules(item, items, groups);
    const idle = item.kind === "camera" ? undefined : item.idle;
    const moves = Boolean(enter || exit || idle || (item.kind === "panel" && item.shadow) || ("rotate" in item && item.rotate));
    const base: LiveBase = {
      x, y, width, height, ...cutOut(item, moves, items.slice(index + 1).filter(isCamera)),
      ...(item.opacity !== undefined && item.opacity < 100 ? { opacity: item.opacity / 100 } : {}),
      ...(rules.all.length || rules.any ? { rules } : {}), ...(enter ? { enter } : {}), ...(exit ? { exit } : {}), ...(idle ? { idle } : {}),
    };
    if (item.kind === "camera") {
      return item.border?.width && !maskPicture(item) ? [{ ...base, kind: "frame", image: borderImage(item, item, item.border) }] : [];
    }
    if (item.kind === "field" || item.kind === "text") {
      const { size, align, color, font, upper, stretch, lineHeight, top, highlight, italic, rotate, spacing, autoFit, minSize } = item;
      const look = { size, align, color, font, upper, stretch, lineHeight, top, highlight, italic, rotate, spacing, autoFit, minSize };
      return item.kind === "text"
        ? [{ ...base, ...look, kind: "text", text: item.text, weight: item.weight ?? 800, ...(item.countdown ? { countdown: { ...item.countdown, id: item.id } } : {}) }]
        : [{
            ...base, ...look, kind: "field", field: item.field, weight: item.weight ?? fieldInfo(item).weight, maxLines: item.maxLines, overflow: item.overflow,
            ...(item.field === "notes-text" && hasFooter ? { noFooter: true } : {}),
            ...(item.starts && isCustomField(item.field) ? { start: item.sample } : {}),
          }];
    }
    if (item.kind === "panel") {
      const { fill, line, lineSide, shape, radius, border, shadow, rotate, thick, paper } = item;
      return [{ ...base, kind: "panel", fill, line, lineSide, shape, radius, border, shadow, rotate, thick, paper }];
    }
    if (item.kind === "page") return [{ ...base, kind: "page", page: item.page, words: item.words }];
    const { fit, zoom, focalX, focalY, flipX, flipY, loop, muted, volume, restart } = item;
    return [{ ...base, kind: item.kind, url: pageMediaUrl(item), fit, zoom, focalX, focalY, flipX, flipY, ...(item.kind === "video" ? { loop, muted, volume, restart } : {}) }];
  });
}

export function screenPageUrl(items: ScreenItem[], groups?: ScreenGroup[], more: Omit<LiveScreen, "items"> = {}): string {
  const page = buildVersionedOverlayUrl(getOverlayBaseUrlSync(), "mce-multiview-screen.html");
  const screen: LiveScreen = { items: liveItems(items, groups), ...more };
  return `${page}#screen=${encodeURIComponent(JSON.stringify(screen))}`;
}

/** The words a page already in OBS starts with, so building its screen again does not change what it shows. */
export function readPageWords(url: unknown): Omit<LiveScreen, "items"> {
  try {
    const { words, at, scope } = JSON.parse(decodeURIComponent(String(url).split("#screen=")[1])) as LiveScreen;
    return { ...(words ? { words } : {}), ...(at ? { at } : {}), ...(scope ? { scope } : {}) };
  } catch {
    return {};
  }
}

// ── The Dock's side ────────────────────────────────────────────────────────

/** The screen as a Dock layout: each camera is a box to choose an OBS scene for. */
export const shownCameras = ({ items, groups }: Pick<MultiviewScreen, "items" | "groups">) => items.filter(isCamera).filter((camera) => !isHidden(camera, groups));

export function screenLayout(screen: MultiviewScreen): GalleryLayout {
  const cameras = shownCameras(screen);
  return {
    id: screenLayoutId(screen.id),
    name: screen.name,
    description: "",
    category: "custom",
    useCases: [],
    scenePrefix: "",
    slots: cameras.map(({ id, x, y, width, height }, index) => ({
      id, x, y, width, height, zIndex: index, contentType: "camera",
      label: cameras.length > 1 ? `Camera ${index + 1}` : "Camera",
    })),
  };
}

/** A camera window is cropped to its shape. Other layouts stretch by default, which would squash a face here.
 *  Not "fill": the Dock takes that for an old setting and resets it when it loads. */
export const SCREEN_FRAMING: SlotFraming = { displayMode: "custom", zoom: 1, focalX: 0.5, focalY: 0.5 };

const hasOwnFraming = ({ zoom, focalX, focalY }: CameraItem) => (zoom ?? 1) !== 1 || (focalX ?? 0.5) !== 0.5 || (focalY ?? 0.5) !== 0.5;
const isPlainFraming = (framing?: SlotFraming) => !framing || (Object.keys(SCREEN_FRAMING) as Array<keyof SlotFraming>).every((key) => framing[key] === SCREEN_FRAMING[key]);

/** How a camera is cropped: as changed on the Dock's card, or else as set in the app. */
export function cameraFraming(camera: CameraItem, card?: SlotFraming): SlotFraming {
  if (!isPlainFraming(card)) return card!;
  return { displayMode: "custom", zoom: camera.zoom ?? 1, focalX: camera.focalX ?? 0.5, focalY: camera.focalY ?? 0.5 };
}

/**
 * The card's content for a screen: the cameras chosen in the builder, then the card's own camera
 * scenes. Everything else waits, so going back to another layout loses nothing.
 */
export function moveToScreen(content: LayoutContent, from: GalleryLayout | undefined, screen: MultiviewScreen): LayoutContent {
  const onCard = scenesOnCard(content, from);
  const cameras = shownCameras(screen);
  const chosen = new Set(cameras.map((camera) => camera.scene).filter(Boolean));
  const free = onCard.filter((scene) => !chosen.has(scene.sceneName) && !isTextScene(scene.sceneName));
  const next: LayoutContent = { layoutId: screenLayoutId(screen.id), assignments: {}, slotModes: {}, slotFraming: {}, slotThumbnails: {} };
  const used = new Set<string>();
  for (const camera of cameras) {
    const scene = camera.scene ? onCard.find((entry) => entry.sceneName === camera.scene) ?? { sceneName: camera.scene } : free.shift();
    if (!scene) continue;
    used.add(scene.sceneName);
    next.assignments[camera.id] = scene.sceneName;
    next.slotModes[camera.id] = "scene";
    // The crop set in the app comes first; the card's own is for cameras left as they were.
    next.slotFraming[camera.id] = scene.framing && scene.framing.displayMode !== "fit" && !hasOwnFraming(camera) ? scene.framing : SCREEN_FRAMING;
    if (scene.thumbnail) next.slotThumbnails[camera.id] = scene.thumbnail;
  }
  const waiting = onCard.filter((scene) => !used.has(scene.sceneName));
  // Always set, so an older list on the card is replaced.
  next.waitingScenes = waiting.length ? waiting : undefined;
  return next;
}

/**
 * A camera chosen again in the app, brought to a Dock card that already shows the screen.
 * `screenCameras` is what the app had last time, so a camera chosen on the card stays until the app's changes.
 * Gives back null when the card is up to date.
 */
export function followScreenCameras(
  card: Pick<LayoutContent, "assignments" | "slotModes" | "slotThumbnails"> & { screenCameras?: Record<string, string> },
  screen: MultiviewScreen,
): { changed: boolean; values: Pick<LayoutContent, "assignments" | "slotModes" | "slotThumbnails"> & { screenCameras: Record<string, string> } } | null {
  const seen = card.screenCameras ?? {};
  const fresh = shownCameras(screen).filter((camera) => camera.scene && seen[camera.id] !== camera.scene);
  if (!fresh.length) return null;
  const moved = fresh.filter(({ id, scene }) => card.assignments[id] !== scene && (id in seen || !card.assignments[id]));
  const scenes = Object.fromEntries(moved.map(({ id, scene }) => [id, scene]));
  return {
    changed: moved.length > 0,
    values: {
      assignments: { ...card.assignments, ...scenes },
      slotModes: { ...card.slotModes, ...Object.fromEntries(moved.map(({ id }) => [id, "scene" as const])) },
      slotThumbnails: Object.fromEntries(Object.entries(card.slotThumbnails ?? {}).filter(([id]) => !(id in scenes))),
      screenCameras: { ...seen, ...Object.fromEntries(fresh.map(({ id, scene }) => [id, scene])) },
    },
  };
}

/** From a screen to another layout: the screen's own cropping does not go along. */
export function moveFromScreen(content: LayoutContent, from: GalleryLayout | undefined, to: GalleryLayout, first: WaitingScene[] = []): LayoutContent {
  const slotFraming = Object.fromEntries(Object.entries(content.slotFraming ?? {}).filter(([, framing]) => !isPlainFraming(framing)));
  return moveScenesToLayout({ ...content, slotFraming }, from, to, first);
}

/**
 * The page's name in OBS says which live words it shows, so sending a verse, song or note leaves
 * the screen where it is instead of bringing up MCE Presentation.
 */
export function screenPageName(cardId: string, items: ScreenItem[]): string {
  const sources = [...new Set(items.flatMap((item) => (item.kind === "field" && !isCustomField(item.field) ? [FIELDS[item.field].source] : [])))].sort();
  return `${cardId}::Screen (${sources.join(", ")})`;
}

const PAGE_NAME = /::Screen \(([a-z, ]*)\)$/;
export const isScreenPage = (sourceName: string) => PAGE_NAME.test(sourceName);
export function screenPageShows(sourceName: string, source: string | undefined): boolean {
  return Boolean(source) && (PAGE_NAME.exec(sourceName)?.[1].split(", ").includes(source!) ?? false);
}

// ── OBS ────────────────────────────────────────────────────────────────────

interface ObsClient { call(type: string, data?: Record<string, unknown>): Promise<unknown> }
interface SceneItem { sourceName: string; sceneItemId: number }

export interface ApplyScreen {
  sceneName: string;
  cardId: string;
  items: ScreenItem[];
  groups?: ScreenGroup[];
  /** The OBS scene for each camera, by item id. */
  cameraScenes: Record<string, string>;
  canvas: { width: number; height: number };
  /** The OBS transform that fills a box with a scene, cropped rather than stretched. */
  transform: (source: { width: number; height: number }, rect: Box, framing: SlotFraming) => Record<string, unknown>;
  /** Crops changed on the Dock's card, by item id. */
  framing?: Record<string, SlotFraming | undefined>;
  /** Saves the picture that cuts a camera to its shape, and gives back its file. */
  saveMask?: (camera: CameraItem, canvas: { width: number; height: number }) => Promise<string | undefined>;
  page?: Omit<LiveScreen, "items">;
}

/** The OBS transform that fills a box with a source, cropped around its chosen point. */
export function coverTransform(source: { width: number; height: number }, rect: Box, { zoom, focalX, focalY }: SlotFraming): Record<string, unknown> {
  const scale = Math.max(rect.width / source.width, rect.height / source.height) * zoom;
  const spareX = Math.max(0, source.width - rect.width / scale), spareY = Math.max(0, source.height - rect.height / scale);
  const [cropLeft, cropTop] = [Math.round(spareX * focalX), Math.round(spareY * focalY)];
  return {
    positionX: rect.x, positionY: rect.y, scaleX: scale, scaleY: scale, rotation: 0, boundsType: "OBS_BOUNDS_NONE",
    cropLeft, cropRight: Math.round(spareX - spareX * focalX), cropTop, cropBottom: Math.round(spareY - spareY * focalY),
  };
}

const MASK_FILTER = "MCE Camera Shape";
const WHOLE = (canvas: { width: number; height: number }) => ({
  positionX: 0, positionY: 0, scaleX: 1, scaleY: 1, rotation: 0,
  boundsType: "OBS_BOUNDS_STRETCH", boundsWidth: canvas.width, boundsHeight: canvas.height, boundsAlignment: 0,
  cropLeft: 0, cropTop: 0, cropRight: 0, cropBottom: 0,
});

/** Mirrors an item placed from its top left corner, keeping it in the same place. */
function flip(transform: Record<string, unknown>, source: { width: number; height: number }, { flipX, flipY }: PictureFraming): Record<string, unknown> {
  const value = (key: string) => Number(transform[key] ?? 0);
  const next = { ...transform };
  if (flipX) Object.assign(next, { scaleX: -value("scaleX"), positionX: value("positionX") + (source.width - value("cropLeft") - value("cropRight")) * value("scaleX") });
  if (flipY) Object.assign(next, { scaleY: -value("scaleY"), positionY: value("positionY") + (source.height - value("cropTop") - value("cropBottom")) * value("scaleY") });
  return next;
}

/**
 * Builds the screen in the card's scene, or updates it. What is already right stays in place, so
 * doing this while the scene is live does not flash. Gives back the helper scenes it uses.
 */
export async function applyScreen(obs: ObsClient, { sceneName, cardId, items, groups, cameraScenes, canvas, transform, framing, saveMask, page }: ApplyScreen): Promise<string[]> {
  const scaleX = canvas.width / SCREEN_W;
  const scaleY = canvas.height / SCREEN_H;
  const { scenes } = await obs.call("GetSceneList") as { scenes?: Array<{ sceneName: string }> };
  const known = new Set((scenes ?? []).map((scene) => scene.sceneName));
  const need = async (name: string) => {
    if (known.has(name)) return;
    await obs.call("CreateScene", { sceneName: name });
    known.add(name);
  };
  await need(sceneName);

  /** One scene being filled from the back: reuses the items already there and drops the rest at the end. */
  const fill = async (name: string) => {
    const spare = [...((await obs.call("GetSceneItemList", { sceneName: name }) as { sceneItems?: SceneItem[] }).sceneItems ?? [])];
    const placed: number[] = [];
    const take = (sourceName: string) => {
      const index = spare.findIndex((item) => item.sourceName === sourceName);
      return index < 0 ? null : spare.splice(index, 1)[0].sceneItemId;
    };
    const add = async (type: string, data: Record<string, unknown>) => {
      const { sceneItemId } = await obs.call(type, { sceneName: name, sceneItemEnabled: true, ...data }) as { sceneItemId?: number };
      if (typeof sceneItemId !== "number") throw new Error("OBS did not add the new item. Try again.");
      return sceneItemId;
    };
    return {
      async source(sourceName: string, place: Record<string, unknown> | ((size: { width: number; height: number }) => Record<string, unknown>)) {
        const sceneItemId = take(sourceName) ?? await add("CreateSceneItem", { sourceName });
        let sceneItemTransform = place;
        if (typeof place === "function") {
          const { sceneItemTransform: size } = await obs.call("GetSceneItemTransform", { sceneName: name, sceneItemId }) as { sceneItemTransform?: { sourceWidth?: number; sourceHeight?: number } };
          sceneItemTransform = place({ width: size?.sourceWidth || canvas.width, height: size?.sourceHeight || canvas.height });
        }
        await obs.call("SetSceneItemTransform", { sceneName: name, sceneItemId, sceneItemTransform });
        placed.push(sceneItemId);
      },
      async input(inputName: string, inputKind: string, inputSettings: Record<string, unknown>, sceneItemTransform: Record<string, unknown>) {
        const existing = await obs.call("GetInputSettings", { inputName }).then((answer) => (answer as { inputSettings?: Record<string, unknown> }).inputSettings ?? {}, () => null);
        if (existing && Object.keys(inputSettings).some((key) => (key === "url" || key === "file" || key === "reroute_audio") && existing[key] !== inputSettings[key])) {
          await obs.call("SetInputSettings", { inputName, inputSettings });
        }
        const sceneItemId = take(inputName)
          ?? (existing ? await add("CreateSceneItem", { sourceName: inputName }) : await add("CreateInput", { inputName, inputKind, inputSettings }));
        await obs.call("SetSceneItemTransform", { sceneName: name, sceneItemId, sceneItemTransform });
        placed.push(sceneItemId);
      },
      async finish() {
        // The old layout goes only now that the new one is there. This scene belongs to the app.
        for (const { sceneItemId } of spare) await obs.call("RemoveSceneItem", { sceneName: name, sceneItemId }).catch(() => undefined);
        for (const [sceneItemIndex, sceneItemId] of placed.entries()) {
          await obs.call("SetSceneItemIndex", { sceneName: name, sceneItemId, sceneItemIndex });
          await obs.call("SetSceneItemEnabled", { sceneName: name, sceneItemId, sceneItemEnabled: true });
          await obs.call("SetSceneItemLocked", { sceneName: name, sceneItemId, sceneItemLocked: true }).catch(() => undefined);
        }
      },
    };
  };

  const main = await fill(sceneName);
  const helpers: string[] = [];
  for (const [index, camera] of shownCameras({ items, groups }).entries()) {
    const sourceName = cameraScenes[camera.id];
    if (!sourceName) continue;
    const rect = { x: Math.round(camera.x * scaleX), y: Math.round(camera.y * scaleY), width: Math.round(camera.width * scaleX), height: Math.round(camera.height * scaleY) };
    const place = (size: { width: number; height: number }) => {
      // "Fit" shows the whole picture, in the middle of its window.
      const box = camera.fit === "contain" ? containRect(rect, size.width / size.height) : rect;
      return flip(transform(size, box, cameraFraming(camera, framing?.[camera.id])), size, camera);
    };
    const fallback = camera.fallback?.filePath;
    // The stand-in picture is cut to the window too, so none of it shows outside.
    const maskFile = isShaped(camera) || fallback ? await saveMask?.(camera, canvas) : undefined;
    if (!maskFile && !fallback) { await main.source(sourceName, place); continue; }

    // A shape is a filter, so it goes on a scene of its own and never on the church's own camera.
    const helperName = `${sceneName} box - Camera ${index + 1}`;
    await need(helperName);
    const helper = await fill(helperName);
    if (fallback) {
      await helper.input(`${cardId}::Camera ${index + 1} picture`, "image_source", { file: fallback }, {
        ...WHOLE(canvas), positionX: rect.x, positionY: rect.y, boundsType: "OBS_BOUNDS_SCALE_OUTER", boundsWidth: rect.width, boundsHeight: rect.height, cropToBounds: true,
      });
    }
    await helper.source(sourceName, place);
    await helper.finish();
    const { filters } = await obs.call("GetSourceFilterList", { sourceName: helperName }) as { filters?: Array<{ filterName: string }> };
    const filter = { sourceName: helperName, filterName: MASK_FILTER };
    const hasFilter = filters?.some((entry) => entry.filterName === MASK_FILTER);
    if (maskFile) {
      const filterSettings = { type: "mask_alpha_filter.effect", stretch: true, opacity: 1, image_path: maskFile };
      await obs.call(hasFilter ? "SetSourceFilterSettings" : "CreateSourceFilter", { ...filter, filterSettings, ...(hasFilter ? {} : { filterKind: "mask_filter_v2" }) });
    }
    if (hasFilter) await obs.call("SetSourceFilterEnabled", { ...filter, filterEnabled: Boolean(maskFile) });
    helpers.push(helperName);
    await main.source(helperName, WHOLE(canvas));
  }

  const drawn = items.some((item) => !isHidden(item, groups) && (!isCamera(item) || (item.border?.width && !maskPicture(item))));
  if (drawn) {
    const sound = items.some((item) => item.kind === "video" && item.muted === false && !isHidden(item, groups));
    await main.input(screenPageName(cardId, items), "browser_source", {
      url: screenPageUrl(items, groups, page), width: SCREEN_W, height: SCREEN_H, css: "", shutdown: false, restart_when_active: false,
      // Lets OBS mix a video's sound, and keeps it quiet while the screen is not live.
      reroute_audio: sound,
    }, WHOLE(canvas));
  }
  await main.finish();
  for (const name of known) {
    if (name.startsWith(`${sceneName} box - Camera `) && !helpers.includes(name)) await obs.call("RemoveScene", { sceneName: name }).catch(() => undefined);
  }
  return helpers;
}
