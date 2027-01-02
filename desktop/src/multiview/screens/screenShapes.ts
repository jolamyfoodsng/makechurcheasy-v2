/**
 * screenShapes.ts — camera masks, shapes, picture cropping and movement on a Multi-View screen.
 * Shared by the app's preview, the page OBS shows and the masks drawn for OBS, so they always match.
 * Keep it free of React and app imports.
 */

import type {
  AnimationEase, Box, CameraItem, ItemAnimation, PanelItem, PanelShape, PictureFraming, ScreenGroup, ScreenItem, ShowWhen, FieldId, FieldItem,
} from "./screenModel";
import { burstPath, dotsPath, ribbonPath, slantPath, starPath, swooshPath, tornPaths } from "./screenArt";

const W = 1920;
const H = 1080;

// ── Camera masks ───────────────────────────────────────────────────────────

export const DEFAULT_SLANT = 0.2;
export const DEFAULT_POINTS: Array<[number, number]> = [[0.15, 0], [1, 0], [1, 0.85], [0.85, 1], [0, 1], [0, 0.15]];

const n = (value: number) => Math.round(value * 100) / 100;
const polygon = (points: Array<[number, number]>) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;

function roundedRect({ x, y, width, height }: Box, radius = 0): string {
  const r = Math.min(radius, width / 2, height / 2);
  if (r <= 0) return polygon([[x, y], [x + width, y], [x + width, y + height], [x, y + height]]);
  const [right, bottom] = [x + width, y + height];
  return `M${n(x + r)} ${n(y)}H${n(right - r)}A${r} ${r} 0 0 1 ${n(right)} ${n(y + r)}V${n(bottom - r)}A${r} ${r} 0 0 1 ${n(right - r)} ${n(bottom)}H${n(x + r)}A${r} ${r} 0 0 1 ${n(x)} ${n(bottom - r)}V${n(y + r)}A${r} ${r} 0 0 1 ${n(x + r)} ${n(y)}Z`;
}

type MaskLook = Pick<CameraItem, "mask" | "radius" | "slant" | "points">;

/** The camera's outline as an SVG path, which canvas can draw too. */
export function maskPath(camera: MaskLook, box: Box): string {
  const { x, y, width, height } = box;
  if (camera.mask === "circle") {
    const [rx, ry] = [n(width / 2), n(height / 2)];
    return `M${n(x)} ${n(y + ry)}a${rx} ${ry} 0 1 0 ${n(width)} 0a${rx} ${ry} 0 1 0 ${n(-width)} 0Z`;
  }
  if (camera.mask === "angled") {
    const lean = Math.abs(camera.slant ?? DEFAULT_SLANT) * width;
    return (camera.slant ?? DEFAULT_SLANT) >= 0
      ? polygon([[x + lean, y], [x + width, y], [x + width - lean, y + height], [x, y + height]])
      : polygon([[x, y], [x + width - lean, y], [x + width, y + height], [x + lean, y + height]]);
  }
  if (camera.mask === "custom") return polygon((camera.points ?? DEFAULT_POINTS).map(([px, py]) => [x + px * width, y + py * height]));
  return roundedRect(box, camera.radius);
}

/** Whether the camera is anything but a plain rectangle. */
export const isShaped = (camera: CameraItem) => Boolean(camera.maskImage && camera.mask === "custom") || (camera.mask ?? "rect") !== "rect" || Boolean(camera.radius);
export const maskPicture = (camera: CameraItem) => (camera.mask === "custom" ? camera.maskImage : undefined);

const COLOR = /^#[0-9a-f]{3,8}$/i;
const safeColor = (value: string) => (COLOR.test(value) ? value : "#000000");

/** A line along the inside of an outline. Half of a stroke is cut off, so it is drawn twice as thick. */
function outlineSvg(path: string, width: number, height: number, fill: string, border?: { color: string; width: number }): string {
  const line = border?.width ? `<clipPath id="c"><path d="${path}"/></clipPath><path d="${path}" clip-path="url(#c)" fill="none" stroke="${safeColor(border.color)}" stroke-width="${border.width * 2}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${fill === "none" ? "" : `<path d="${path}" fill="${safeColor(fill)}"/>`}${line}</svg>`;
}
const svgImage = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

export const borderImage = (camera: MaskLook, { width, height }: Box, border: { color: string; width: number }) =>
  svgImage(outlineSvg(maskPath(camera, { x: 0, y: 0, width, height }), width, height, "none", border));

// ── Shapes ─────────────────────────────────────────────────────────────────

type PanelLook = Pick<PanelItem, "fill" | "line" | "lineSide" | "shape" | "radius" | "border" | "shadow" | "rotate" | "thick" | "paper">;
const PAPER = 'url("/multiview-templates/paper.webp") center / cover no-repeat';
const ART: Partial<Record<PanelShape, (width: number, height: number) => string>> = { star: starPath, burst: burstPath, swoosh: swooshPath, dots: dotsPath, slant: slantPath, ribbon: ribbonPath };
/** Pictures of decorative shapes already made: dots are a lot of small circles. */
const artMade = new Map<string, string>();
function artImage(shape: PanelShape, width: number, height: number, fill: string): string {
  const key = [shape, width, height, fill].join();
  const made = artMade.get(key) ?? svgImage(outlineSvg(ART[shape]!(width, height), width, height, fill));
  artMade.delete(key);
  artMade.set(key, made);
  if (artMade.size > 60) artMade.delete(artMade.keys().next().value!);
  return made;
}

/** Styles for a colour box or shape, in the camelCase both React and `element.style` take. */
export function panelStyle(item: PanelLook, { width, height }: Box): Record<string, string> {
  const shadow = item.shadow ? { filter: "drop-shadow(0 10px 18px rgba(0, 0, 0, 0.55))" } : undefined;
  const turn = item.rotate ? { transform: `rotate(${n(item.rotate)}deg)` } : undefined;
  const whole = "0 0 / 100% 100% no-repeat";
  if (item.shape && ART[item.shape]) return { background: `${artImage(item.shape, width, height, item.fill)} ${whole}`, ...shadow, ...turn };
  if (item.shape === "ring") return { background: "transparent", borderRadius: "50%", border: `${item.thick ?? 6}px solid ${item.fill}`, ...shadow, ...turn };
  if (item.shape === "torn") {
    const { outline, fibres } = tornPaths(width, height);
    return {
      background: `${svgImage(outlineSvg(fibres, width, height, "#ffffff9e"))} ${whole}, ${item.paper ? `${PAPER}, ` : ""}${item.fill}`,
      WebkitMaskImage: svgImage(outlineSvg(outline, width, height, "#000")), WebkitMaskSize: "100% 100%", ...turn,
    };
  }
  if (item.shape === "triangle") {
    return { background: `${svgImage(outlineSvg(polygon([[width / 2, 0], [width, height], [0, height]]), width, height, item.fill, item.border))} 0 0 / 100% 100% no-repeat`, ...shadow, ...turn };
  }
  const style: Record<string, string> = { background: item.paper ? `${PAPER}, ${item.fill}` : item.fill, ...shadow, ...turn };
  if (item.shape === "circle") style.borderRadius = "50%";
  else if (item.radius) style.borderRadius = `${item.radius}px`;
  if (item.border?.width) style.border = `${item.border.width}px solid ${item.border.color}`;
  else if (item.lineSide !== "none" && (item.shape ?? "rect") === "rect") style[`border${item.lineSide.charAt(0).toUpperCase()}${item.lineSide.slice(1)}`] = `10px solid ${item.line}`;
  return style;
}

// ── Pictures ───────────────────────────────────────────────────────────────

/** How a picture sits in its box: the same sums as the crop OBS gets for a camera. */
export function pictureStyle(item: PictureFraming & { fit?: "cover" | "contain" }) {
  const { zoom = 1, focalX = 0.5, focalY = 0.5, flipX, flipY } = item;
  // Zooming keeps the chosen point still; flipping turns around the middle of the box.
  const move = [focalX, focalY].map((at) => n((0.5 - at) * (zoom - 1) * 100));
  const transform = [
    flipX || flipY ? `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})` : "",
    zoom !== 1 ? `translate(${move[0]}%, ${move[1]}%) scale(${zoom})` : "",
  ].filter(Boolean).join(" ");
  return { objectFit: item.fit ?? "cover" as const, objectPosition: `${n(focalX * 100)}% ${n(focalY * 100)}%`, ...(transform ? { transform } : {}) };
}

// ── When something shows ───────────────────────────────────────────────────

/** Every rule in `all` has to hold, and when `any` is there one of its fields needs words. */
export interface ShowRules { all: ShowWhen[]; any?: FieldId[] }

/** The graphic a field sits on: the nearest one behind it that holds the middle of its box. */
export function graphicBehind(items: ScreenItem[], fieldId: string): ScreenItem | undefined {
  const index = items.findIndex((item) => item.id === fieldId);
  if (index < 0) return undefined;
  const { x, y, width, height } = items[index];
  const cx = x + width / 2, cy = y + height / 2;
  return items.slice(0, index).reverse().find((item) =>
    item.kind !== "field" && item.kind !== "text" && item.kind !== "camera"
    && cx >= item.x && cx <= item.x + item.width && cy >= item.y && cy <= item.y + item.height);
}

export function showRules(item: ScreenItem, items: ScreenItem[], groups: ScreenGroup[] = []): ShowRules {
  const group = item.groupId ? groups.find((entry) => entry.id === item.groupId) : undefined;
  // OBS draws the cameras, so the words on the page cannot switch one off.
  const all = item.kind === "camera" ? [] : [item.showWhen, group?.showWhen].filter((rule): rule is ShowWhen => Boolean(rule));
  if (item.kind === "field" || item.kind === "text" || item.kind === "camera") return { all };
  const on = items.filter((entry): entry is FieldItem => entry.kind === "field" && graphicBehind(items, entry.id)?.id === item.id);
  return on.some((field) => field.whenEmpty === "hide") ? { all, any: on.map((field) => field.field) } : { all };
}

export function rulesPass(rules: ShowRules, hasWords: (field: FieldId) => boolean): boolean {
  return rules.all.every((rule) => hasWords(rule.field) === (rule.is === "filled")) && (!rules.any || rules.any.some(hasWords));
}

export const isHidden = (item: ScreenItem, groups: ScreenGroup[] = []) =>
  Boolean(item.hidden || (item.groupId && groups.find((group) => group.id === item.groupId)?.hidden));

// ── Movement ───────────────────────────────────────────────────────────────

export const DEFAULT_ANIMATION: ItemAnimation = { kind: "fade", side: "left", duration: 0.6, delay: 0, ease: "ease-out" };
const EASES: Record<AnimationEase, string> = {
  "ease-out": "cubic-bezier(0.16, 1, 0.3, 1)", "ease-in": "cubic-bezier(0.7, 0, 0.84, 0)", "ease-in-out": "ease-in-out", linear: "linear",
  bounce: "cubic-bezier(0.34, 1.56, 0.64, 1)",
};

/** An animation ready to play: where the item starts (or ends), and the point it grows from. */
export interface PlayAnimation { away: { opacity?: number; transform?: string }; origin: string; options: { duration: number; delay: number; easing: string } }

export function playAnimation(animation: ItemAnimation, item: Box, within: Box = item): PlayAnimation {
  const { kind, side, duration, delay, ease } = animation;
  const slide = {
    left: [-(within.x + within.width), 0], right: [W - within.x, 0], top: [0, -(within.y + within.height)], bottom: [0, H - within.y],
  }[side];
  return {
    away: kind === "fade" ? { opacity: 0 } : kind === "zoom" ? { opacity: 0, transform: "scale(0.6)" } : { transform: `translate(${n(slide[0])}px, ${n(slide[1])}px)` },
    // A group grows from its own middle, not from the middle of each layer.
    origin: `${n(within.x + within.width / 2 - item.x)}px ${n(within.y + within.height / 2 - item.y)}px`,
    options: { duration: Math.max(1, duration * 1000), delay: Math.max(0, delay * 1000), easing: EASES[ease] ?? "ease-out" },
  };
}

export function boundsOf(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y));
  return { x, y, width: Math.max(...boxes.map((box) => box.x + box.width)) - x, height: Math.max(...boxes.map((box) => box.y + box.height)) - y };
}

/** What plays when the item arrives or leaves: its own animation, or its group's. */
export function itemAnimation(item: ScreenItem, items: ScreenItem[], groups: ScreenGroup[] | undefined, which: "enter" | "exit"): PlayAnimation | undefined {
  if (item.kind === "camera") return undefined;
  const own = item[which];
  if (own) return playAnimation(own, item);
  const group = item.groupId ? groups?.find((entry) => entry.id === item.groupId) : undefined;
  return group?.[which] && playAnimation(group[which], item, boundsOf(items.filter((entry) => entry.groupId === group.id)));
}
