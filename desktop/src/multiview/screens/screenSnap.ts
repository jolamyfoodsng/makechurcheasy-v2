/** screenSnap.ts — smart snapping: lines a box up with the screen and with what is already on it. */

import { SCREEN_H, SCREEN_W, type Box, type Handle } from "./screenModel";

export interface SnapSettings { on: boolean; center: boolean; edges: boolean; objects: boolean; spacing: boolean; /** In screen pixels. */ reach: number }
export const DEFAULT_SNAP: SnapSettings = { on: true, center: true, edges: true, objects: true, spacing: true, reach: 8 };

export interface Guide { axis: "x" | "y"; at: number; label?: "center" | "spacing" }
interface Target { at: number; label?: Guide["label"] }

const SIZE = { x: SCREEN_W, y: SCREEN_H };
const start = (box: Box, axis: "x" | "y") => box[axis];
const length = (box: Box, axis: "x" | "y") => (axis === "x" ? box.width : box.height);

/** Lines worth stopping at. The middle of a box only lines up with other middles. */
function targets(axis: "x" | "y", others: Box[], settings: SnapSettings) {
  const middles: Target[] = [], sides: Target[] = [];
  if (settings.center) middles.push({ at: SIZE[axis] / 2, label: "center" });
  if (settings.edges) sides.push({ at: 0 }, { at: SIZE[axis] });
  if (settings.objects) {
    for (const box of others) {
      const from = start(box, axis), size = length(box, axis);
      middles.push({ at: from + size / 2 });
      sides.push({ at: from }, { at: from + size });
    }
  }
  return { middles, sides };
}

/** Places between or after two neighbours where the gaps would be equal. */
function spacingStarts(axis: "x" | "y", box: Box, others: Box[]): number[] {
  const cross = axis === "x" ? "y" : "x";
  const size = length(box, axis);
  const row = others
    .filter((other) => start(other, cross) < start(box, cross) + length(box, cross) && start(box, cross) < start(other, cross) + length(other, cross))
    .sort((a, b) => start(a, axis) - start(b, axis));
  return row.slice(1).flatMap((next, index) => {
    const before = row[index];
    const end = start(before, axis) + length(before, axis);
    const gap = start(next, axis) - end;
    if (gap < 0) return [];
    return [end + (gap - size) / 2, start(next, axis) + length(next, axis) + gap, start(before, axis) - gap - size].filter((_, i) => i > 0 || gap >= size);
  });
}

export function snapMove(box: Box, others: Box[], settings: SnapSettings): { box: Box; guides: Guide[] } {
  const next = { ...box };
  const guides: Guide[] = [];
  if (!settings.on) return { box: next, guides };
  for (const axis of ["x", "y"] as const) {
    const size = length(box, axis), from = start(box, axis);
    const { middles, sides } = targets(axis, others, settings);
    const options = [
      ...middles.map((target) => ({ to: target.at - size / 2, guide: { axis, ...target } as Guide })),
      ...sides.flatMap((target) => [{ to: target.at, guide: { axis, ...target } as Guide }, { to: target.at - size, guide: { axis, ...target } as Guide }]),
      ...(settings.spacing ? spacingStarts(axis, box, others).map((to) => ({ to, guide: { axis, at: to + size / 2, label: "spacing" } as Guide })) : []),
    ];
    let best: (typeof options)[number] | undefined;
    for (const option of options) {
      const away = Math.abs(option.to - from);
      if (away <= settings.reach && (!best || away < Math.abs(best.to - from))) best = option;
    }
    if (best) { next[axis] = Math.round(best.to); guides.push(best.guide); }
  }
  return { box: next, guides };
}

/** The same while a corner or side is pulled: only what is being moved snaps. */
export function snapResize(box: Box, handle: Handle, others: Box[], settings: SnapSettings): { box: Box; guides: Guide[] } {
  const next = { ...box };
  const guides: Guide[] = [];
  if (!settings.on) return { box: next, guides };
  for (const axis of ["x", "y"] as const) {
    if (!(axis === "x" ? /[ew]/ : /[ns]/).test(handle)) continue;
    const first = handle.includes(axis === "x" ? "w" : "n");
    const from = start(box, axis), end = from + length(box, axis);
    const side = first ? from : end;
    const { middles, sides } = targets(axis, others, settings);
    const near = [...sides, ...middles].filter((target) => Math.abs(target.at - side) <= settings.reach)
      .sort((a, b) => Math.abs(a.at - side) - Math.abs(b.at - side))[0];
    if (!near) continue;
    const size = first ? end - near.at : near.at - from;
    if (size < 20) continue;
    if (first) next[axis] = near.at;
    if (axis === "x") next.width = size; else next.height = size;
    guides.push({ axis, ...near });
  }
  return { box: next, guides };
}
