/** useDesign.ts — the screen being edited, with undo and redo. */

import { useCallback, useRef, useState } from "react";
import type { ScreenDesign, ScreenItem } from "../screens/screenModel";

const STEPS = 60;

export function useDesign(onEdit: () => void) {
  const [design, setDesign] = useState<ScreenDesign>({ items: [], groups: [] });
  const [past, setPast] = useState<ScreenDesign[]>([]);
  const [future, setFuture] = useState<ScreenDesign[]>([]);
  const ref = useRef(design);
  ref.current = design;
  const last = useRef({ same: "", at: 0 });

  const remember = useCallback((before: ScreenDesign) => {
    setPast((steps) => [...steps.slice(1 - STEPS), before]);
    setFuture([]);
  }, []);

  /** Shows a change without an undo step of its own, such as each moment of a drag. */
  const show = useCallback((next: ScreenDesign) => {
    ref.current = next;
    setDesign(next);
    onEdit();
  }, [onEdit]);

  /** `same` names a run of small changes, such as one slide of a slider, that undo takes back together. */
  const change = useCallback((next: ScreenDesign, same = "") => {
    const before = ref.current;
    if (next === before) return;
    const now = Date.now();
    const joins = same && last.current.same === same && now - last.current.at < 800;
    last.current = { same, at: now };
    if (!joins) remember(before);
    show(next);
  }, [remember, show]);

  const patch = useCallback((ids: string[], values: Partial<ScreenItem> | ((item: ScreenItem) => Partial<ScreenItem>)) => {
    const chosen = new Set(ids);
    const given = typeof values === "function" ? null : Object.keys(values).join();
    const items = ref.current.items.map((item) => (chosen.has(item.id) ? { ...item, ...(typeof values === "function" ? values(item) : values) } as ScreenItem : item));
    change({ ...ref.current, items }, given === null ? "" : `${ids.join()}:${given}`);
  }, [change]);

  const step = useCallback((from: ScreenDesign[], setFrom: typeof setPast, setTo: typeof setPast) => {
    const next = from[from.length - 1];
    if (!next) return;
    last.current = { same: "", at: 0 };
    setFrom(from.slice(0, -1));
    setTo((steps) => [...steps, ref.current]);
    show(next);
  }, [show]);

  const undo = useCallback(() => step(past, setPast, setFuture), [past, step]);
  const redo = useCallback(() => step(future, setFuture, setPast), [future, step]);

  const open = useCallback((next: ScreenDesign) => {
    ref.current = next;
    setDesign(next);
    setPast([]);
    setFuture([]);
  }, []);

  return { design, ref, show, change, patch, remember, undo, redo, open, canUndo: past.length > 0, canRedo: future.length > 0 };
}
export type DesignEditor = ReturnType<typeof useDesign>;
