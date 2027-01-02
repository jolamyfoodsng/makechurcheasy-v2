/** screenLayers.ts — selecting, grouping and ordering the layers of a Multi-View screen. All pure. */

import { itemLabel, keepOnScreen, newId, type Box, type ScreenDesign, type ScreenGroup, type ScreenItem } from "./screenModel";

/** A row in the Layers list, front to back. */
export type LayerRow = { kind: "item"; item: ScreenItem } | { kind: "group"; group: ScreenGroup; items: ScreenItem[] };

export function layerRows({ items, groups = [] }: ScreenDesign): LayerRow[] {
  const rows: LayerRow[] = [];
  for (const item of [...items].reverse()) {
    const group = groups.find((entry) => entry.id === item.groupId);
    const last = rows[rows.length - 1];
    if (!group) rows.push({ kind: "item", item });
    else if (last?.kind === "group" && last.group.id === group.id) last.items.push(item);
    else rows.push({ kind: "group", group, items: [item] });
  }
  return rows;
}

/** Drops groups with fewer than two layers, and the marks they leave on their layers. */
export function tidy(design: ScreenDesign): ScreenDesign {
  const count = (id: string) => design.items.filter((item) => item.groupId === id).length;
  const groups = (design.groups ?? []).filter((group) => count(group.id) > 1);
  const known = new Set(groups.map((group) => group.id));
  const items = design.items.map((item) => (item.groupId && !known.has(item.groupId) ? { ...item, groupId: undefined } : item));
  return { items, groups };
}

const setOf = (ids: string[]) => new Set(ids);

export function groupLayers(design: ScreenDesign, ids: string[], name: string): { design: ScreenDesign; id: string } | null {
  const chosen = setOf(ids);
  const members = design.items.filter((item) => chosen.has(item.id));
  if (members.length < 2) return null;
  const id = newId();
  // The group takes the place of its front layer, so nothing else changes order.
  const front = design.items.indexOf(members[members.length - 1]);
  const before = design.items.slice(0, front + 1).filter((item) => !chosen.has(item.id));
  const after = design.items.slice(front + 1);
  const items = [...before, ...members.map((item) => ({ ...item, groupId: id })), ...after];
  return { design: tidy(regroup({ items, groups: [...(design.groups ?? []), { id, name }] })), id };
}

/** Keeps every group's layers next to each other, at the place of its front layer. */
function regroup(design: ScreenDesign): ScreenDesign {
  const done = new Set<string>();
  const front: ScreenItem[] = [];
  for (const item of [...design.items].reverse()) {
    if (!item.groupId) front.push(item);
    else if (!done.has(item.groupId)) {
      done.add(item.groupId);
      front.push(...design.items.filter((entry) => entry.groupId === item.groupId).reverse());
    }
  }
  return { ...design, items: front.reverse() };
}

export const ungroup = (design: ScreenDesign, groupId: string): ScreenDesign =>
  tidy({ ...design, items: design.items.map((item) => (item.groupId === groupId ? { ...item, groupId: undefined } : item)) });

export const removeLayers = (design: ScreenDesign, ids: string[]): ScreenDesign => {
  const gone = setOf(ids);
  return tidy({ ...design, items: design.items.filter((item) => !gone.has(item.id)) });
};

/** Copies layers just in front of themselves, a little to the side. A copied group is a new group. */
export function duplicateLayers(design: ScreenDesign, ids: string[], copyName: (name: string) => string): { design: ScreenDesign; ids: string[] } {
  const chosen = setOf(ids);
  const originals = design.items.filter((item) => chosen.has(item.id));
  if (!originals.length) return { design, ids: [] };
  const groupIds = new Map<string, string>();
  for (const group of design.groups ?? []) {
    const members = design.items.filter((item) => item.groupId === group.id);
    if (members.every((item) => chosen.has(item.id))) groupIds.set(group.id, newId());
  }
  const copies = originals.map((item) => ({
    ...item, id: newId(), locked: undefined,
    groupId: item.groupId && (groupIds.get(item.groupId) ?? item.groupId),
    ...(item.name ? { name: item.kind === "field" ? item.name : copyName(item.name) } : {}),
    ...keepOnScreen({ x: item.x + 20, y: item.y + 20, width: item.width, height: item.height }),
  }) as ScreenItem);
  const at = design.items.indexOf(originals[originals.length - 1]) + 1;
  const groups = [...(design.groups ?? []), ...(design.groups ?? []).filter((group) => groupIds.has(group.id)).map((group) => ({ ...group, id: groupIds.get(group.id)!, name: copyName(group.name), locked: undefined }))];
  return { design: regroup({ items: [...design.items.slice(0, at), ...copies, ...design.items.slice(at)], groups }), ids: copies.map((item) => item.id) };
}

export type Arrange = "front" | "forward" | "backward" | "back";

/** Moves layers past their neighbours. A whole group counts as one layer; a layer inside a group stays in it. */
export function arrangeLayers(design: ScreenDesign, ids: string[], to: Arrange): ScreenDesign {
  const chosen = setOf(ids);
  const members = design.items.filter((item) => chosen.has(item.id));
  if (!members.length) return design;
  const groupId = members[0].groupId;
  const inside = groupId && members.every((item) => item.groupId === groupId) && design.items.some((item) => item.groupId === groupId && !chosen.has(item.id));
  const blockOf = (item: ScreenItem) => (!inside && item.groupId ? `g:${item.groupId}` : item.id);
  const pool = inside ? design.items.filter((item) => item.groupId === groupId) : design.items;
  const blocks = [...new Set(pool.map(blockOf))];
  const picked = new Set(members.map(blockOf));
  const rest = blocks.filter((block) => !picked.has(block));
  const moving = blocks.filter((block) => picked.has(block));
  const firstAt = blocks.slice(0, blocks.indexOf(moving[0])).filter((block) => !picked.has(block)).length;
  const lastAt = blocks.slice(0, blocks.indexOf(moving[moving.length - 1])).filter((block) => !picked.has(block)).length;
  const at = { front: rest.length, back: 0, forward: Math.min(rest.length, lastAt + 1), backward: Math.max(0, firstAt - 1) }[to];
  const order = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
  if (order.every((block, index) => block === blocks[index])) return design;
  const sorted = order.flatMap((block) => pool.filter((item) => blockOf(item) === block));
  if (!inside) return { ...design, items: sorted };
  let next = 0;
  return { ...design, items: design.items.map((item) => (item.groupId === groupId ? sorted[next++] : item)) };
}

/** Dropping rows in the Layers list: puts layers just in front of `beforeId` (null: at the very back), in the group they land in. */
export function dropLayers(design: ScreenDesign, ids: string[], beforeId: string | null, groupId?: string): ScreenDesign {
  const chosen = setOf(ids);
  if (beforeId && chosen.has(beforeId)) return design;
  const members = design.items.filter((item) => chosen.has(item.id));
  const group = members[0]?.groupId;
  const whole = group && design.items.filter((item) => item.groupId === group).every((item) => chosen.has(item.id));
  // A group cannot go inside another group.
  const target = whole ? group : groupId;
  const rest = design.items.filter((item) => !chosen.has(item.id));
  const at = beforeId ? rest.findIndex((item) => item.id === beforeId) + 1 : 0;
  const moved = members.map((item) => ({ ...item, groupId: target }) as ScreenItem);
  return tidy(regroup({ ...design, items: [...rest.slice(0, at), ...moved, ...rest.slice(at)] }));
}

/** Everything a click on this layer selects: its whole group, unless the group is already open. */
export function clickTargets(design: ScreenDesign, id: string, inGroup?: string | null): string[] {
  const item = design.items.find((entry) => entry.id === id);
  if (!item) return [];
  return item.groupId && item.groupId !== inGroup ? design.items.filter((entry) => entry.groupId === item.groupId).map((entry) => entry.id) : [id];
}

/** The group whose layers are exactly these. */
export function groupOf(design: ScreenDesign, ids: string[]): ScreenGroup | undefined {
  const groupId = design.items.find((item) => item.id === ids[0])?.groupId;
  if (!groupId || ids.length < 2) return undefined;
  const members = design.items.filter((item) => item.groupId === groupId);
  return members.length === ids.length && members.every((item) => ids.includes(item.id)) ? design.groups?.find((group) => group.id === groupId) : undefined;
}

/** Moves and stretches layers together from one outer box to another. */
export function reshape(item: ScreenItem, from: Box, to: Box): ScreenItem {
  const sx = to.width / from.width, sy = to.height / from.height;
  const box = { x: to.x + (item.x - from.x) * sx, y: to.y + (item.y - from.y) * sy, width: item.width * sx, height: item.height * sy };
  const rounded = { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
  // Words keep their look when a group changes size.
  const size = (item.kind === "field" || item.kind === "text") && sy !== 1 ? { size: Math.max(14, Math.round(item.size * Math.min(sx, sy))) } : {};
  return { ...item, ...rounded, ...size } as ScreenItem;
}

// ── Copying a look ─────────────────────────────────────────────────────────

const WORD_KEYS = ["size", "align", "color", "font", "weight", "upper", "italic", "spacing", "stretch", "lineHeight", "highlight", "autoFit", "minSize"];
const PICTURE_KEYS = ["fit", "flipX", "flipY", "zoom", "focalX", "focalY"];
const STYLE_KEYS: Record<ScreenItem["kind"], string[]> = {
  field: WORD_KEYS, text: WORD_KEYS, panel: ["fill", "line", "lineSide", "radius", "border", "shadow", "thick", "paper"],
  image: PICTURE_KEYS, video: PICTURE_KEYS, camera: [...PICTURE_KEYS, "mask", "radius", "slant", "points", "maskImage", "border"], page: [],
};
const FAMILY: Record<ScreenItem["kind"], string> = { field: "words", text: "words", panel: "panel", image: "picture", video: "picture", camera: "camera", page: "page" };

export interface CopiedStyle { family: string; values: Record<string, unknown> }

export function copyStyle(item: ScreenItem): CopiedStyle {
  const source = item as unknown as Record<string, unknown>;
  return { family: FAMILY[item.kind], values: Object.fromEntries([...STYLE_KEYS[item.kind], "opacity", "enter", "exit", "idle"].map((key) => [key, source[key]])) };
}

/** Words take a word style and shapes take a shape style; anything else keeps its look. */
export const canPasteStyle = (style: CopiedStyle | null, item: ScreenItem) => style?.family === FAMILY[item.kind];
export const pasteStyle = (style: CopiedStyle, item: ScreenItem): ScreenItem => (canPasteStyle(style, item) ? { ...item, ...style.values } as ScreenItem : item);

export const layerMatches = (item: ScreenItem, search: string) => itemLabel(item).toLowerCase().includes(search.trim().toLowerCase());
