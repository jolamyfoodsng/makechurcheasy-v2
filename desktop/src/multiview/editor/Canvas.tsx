/** Canvas.tsx — the screen being edited: selecting, moving, sizing, snapping, cropping and shaping. */

import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Minus, Maximize2, Plus } from "./icons";
import ScreenStage, { type CameraShot } from "../screens/ScreenStage";
import { clickTargets, reshape } from "../screens/screenLayers";
import { keepOnScreen, pullBox, type Box, type CameraItem, type Handle, type MediaBoxItem, type ScreenDesign, type ScreenItem } from "../screens/screenModel";
import { boundsOf, DEFAULT_POINTS, isHidden } from "../screens/screenShapes";
import { snapMove, snapResize, type Guide } from "../screens/screenSnap";
import { IconButton } from "./controls";
import type { EditorTools } from "./tools";

const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const ZOOMS = [25, 50, 75, 100, 150, 200];

type Drag = (dx: number, dy: number, event: globalThis.PointerEvent) => ScreenDesign | null;

/** Where the picture inside a box is after being dragged. */
function panned(item: CameraItem | MediaBoxItem, dx: number, dy: number) {
  const ratio = (item.kind === "camera" ? undefined : item.ratio) ?? 16 / 9;
  const zoom = item.zoom ?? 1, whole = item.fit === "contain";
  const spareX = (whole ? item.width : Math.max(item.width, item.height * ratio)) * zoom - item.width;
  const spareY = (whole ? item.height : Math.max(item.height, item.width / ratio)) * zoom - item.height;
  const move = (focal: number, by: number, spare: number, flipped?: boolean) => (spare < 1 ? focal : Math.min(1, Math.max(0, focal - (flipped ? -by : by) / spare)));
  return { focalX: move(item.focalX ?? 0.5, dx, spareX, item.flipX), focalY: move(item.focalY ?? 0.5, dy, spareY, item.flipY) };
}

export default function Canvas({ tools, moving, shown, shots, names, readOnly, lyricPart, rootRef, inGroup, setInGroup, onMenu, onOpen, above, below, wide, onWide }: {
  tools: EditorTools;
  /** Play the gentle movement. Otherwise everything stands still, so it can be placed. */
  moving: boolean;
  /** What is drawn, when it is not the design being edited. */
  shown: ScreenDesign;
  shots: Record<string, CameraShot>;
  names: boolean;
  readOnly: boolean;
  lyricPart: number;
  rootRef: RefObject<HTMLDivElement | null>;
  inGroup: string | null;
  setInGroup: (id: string | null) => void;
  onMenu: (at: { x: number; y: number }) => void;
  onOpen: (item: ScreenItem) => void;
  above?: ReactNode;
  below?: ReactNode;
  wide: boolean;
  onWide: () => void;
}) {
  const { t } = useTranslation();
  const { editor, ids, select, snap, cropping, item } = tools;
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState<number | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const stopDrag = useRef<(() => void) | null>(null);
  const idsRef = useRef(ids);
  idsRef.current = ids;

  useEffect(() => {
    const box = rootRef.current!;
    const measure = () => setSpace({ width: box.clientWidth, height: box.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [rootRef]);
  useEffect(() => () => stopDrag.current?.(), []);

  const fit = Math.max(0.1, Math.min((space.width - 32) / 1920, (space.height - 32) / 1080));
  const scale = zoom === null ? fit : zoom / 100;
  const percent = Math.round(scale * 100);

  /** Follows the pointer until it is let go; the whole drag is one undo step. Escape puts everything back. */
  const follow = useCallback((event: PointerEvent, reshapeTo: Drag) => {
    if (event.button !== 0) return;
    stopDrag.current?.();
    const before = editor.ref.current;
    const { clientX, clientY } = event;
    let moved = false;
    const move = (ev: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 3) return;
      const next = reshapeTo((ev.clientX - clientX) / scale, (ev.clientY - clientY) / scale, ev);
      if (!next) return;
      if (!moved) { moved = true; editor.remember(before); }
      editor.show(next);
    };
    const key = (ev: KeyboardEvent) => { if (ev.key === "Escape" && moved) { ev.stopPropagation(); editor.show(before); stop(); } };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("keydown", key, true);
      stopDrag.current = null;
      setGuides([]);
    };
    stopDrag.current = stop;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("keydown", key, true);
  }, [editor, scale]);

  const isLocked = (design: ScreenDesign, entry: ScreenItem) => Boolean(entry.locked || design.groups?.find((group) => group.id === entry.groupId)?.locked);
  /** Snapping reaches as far on the glass whatever the zoom. */
  const settings = (event: globalThis.PointerEvent) => ({ ...snap, on: snap.on && !event.altKey, reach: snap.reach / scale });

  const boxesFor = (chosen: string[]) => {
    const design = editor.ref.current;
    const moving = design.items.filter((entry) => chosen.includes(entry.id));
    return { design, moving, from: boundsOf(moving), others: design.items.filter((entry) => !chosen.includes(entry.id) && !isHidden(entry, design.groups)) as Box[] };
  };
  const placed = (design: ScreenDesign, chosen: string[], from: Box, to: Box) => ({ ...design, items: design.items.map((entry) => (chosen.includes(entry.id) ? reshape(entry, from, to) : entry)) });

  const grab = (event: PointerEvent, id: string) => {
    if (readOnly || event.button !== 0) return;
    const design = editor.ref.current;
    if (cropping && item?.id === id && (item.kind === "camera" || item.kind === "image" || item.kind === "video")) {
      const start = item;
      follow(event, (dx, dy) => ({ ...design, items: design.items.map((entry) => (entry.id === id ? { ...entry, ...panned(start, dx, dy) } as ScreenItem : entry)) }));
      return;
    }
    const targets = clickTargets(design, id, inGroup);
    const has = targets.every((entry) => idsRef.current.includes(entry));
    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      select(has ? idsRef.current.filter((entry) => !targets.includes(entry)) : [...new Set([...idsRef.current, ...targets])]);
      return;
    }
    const chosen = has ? idsRef.current : targets;
    if (!has) {
      select(targets);
      if (design.items.find((entry) => entry.id === id)?.groupId !== inGroup) setInGroup(null);
    }
    const { moving, from, others } = boxesFor(chosen);
    if (moving.some((entry) => isLocked(design, entry))) return;
    follow(event, (dx, dy, ev) => {
      // Shift keeps the move straight.
      const [mx, my] = ev.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy]) : [dx, dy];
      const result = snapMove({ ...from, x: from.x + mx, y: from.y + my }, others, settings(ev));
      setGuides(result.guides);
      return placed(design, chosen, from, keepOnScreen(result.box));
    });
  };

  const pull = (event: PointerEvent, handle: Handle) => {
    event.preventDefault();
    event.stopPropagation();
    const { design, moving, from, others } = boxesFor(ids);
    // Pictures, circles and groups keep their shape unless Shift is held; words and boxes do the opposite.
    const keeps = moving.length > 1 || moving[0].kind === "image" || moving[0].kind === "video" || (moving[0].kind === "panel" && moving[0].shape === "circle");
    follow(event, (dx, dy, ev) => {
      const ratio = handle.length === 2 && keeps !== ev.shiftKey;
      const pulled = pullBox(from, handle, dx, dy, ratio);
      if (ratio) { setGuides([]); return placed(design, ids, from, pulled); }
      const result = snapResize(pulled, handle, others, settings(ev));
      setGuides(result.guides);
      return placed(design, ids, from, keepOnScreen(result.box));
    });
  };

  const pullPoint = (event: PointerEvent, camera: CameraItem, index: number) => {
    event.preventDefault();
    event.stopPropagation();
    const design = editor.ref.current;
    const points = camera.points ?? DEFAULT_POINTS;
    const inside = (value: number) => Math.min(1, Math.max(0, Number(value.toFixed(4))));
    follow(event, (dx, dy) => ({
      ...design,
      items: design.items.map((entry) => (entry.id === camera.id
        ? { ...entry, points: points.map(([x, y], at) => (at === index ? [inside(x + dx / camera.width), inside(y + dy / camera.height)] : [x, y])) } as ScreenItem : entry)),
    }));
  };

  const openMenu = (event: MouseEvent, id: string) => {
    event.preventDefault();
    if (readOnly) return;
    const targets = clickTargets(editor.ref.current, id, inGroup);
    if (!targets.every((entry) => ids.includes(entry))) select(targets);
    onMenu({ x: event.clientX, y: event.clientY });
  };

  const open = (id: string) => {
    if (readOnly) return;
    const target = editor.ref.current.items.find((entry) => entry.id === id);
    if (!target) return;
    if (target.groupId && target.groupId !== inGroup) { setInGroup(target.groupId); select([id]); return; }
    onOpen(target);
  };

  const step = (by: 1 | -1) => setZoom((by > 0 ? ZOOMS.find((value) => value > percent) : [...ZOOMS].reverse().find((value) => value < percent)) ?? zoom);
  const bounds = tools.selected.length && !readOnly ? boundsOf(tools.selected) : null;
  const points = bounds && item?.kind === "camera" && item.mask === "custom" && !item.maskImage ? item.points ?? DEFAULT_POINTS : null;
  const px = (value: number) => value * scale;

  return (
    <div className="mve-canvas">
      {above}
      <div className="mve-canvas__space" ref={rootRef} onPointerDown={(event) => { if (!(event.target as HTMLElement).closest("[data-item], .mve-frame__handle, .mve-frame__point")) { select([]); setInGroup(null); } }}>
        <div className="mve-canvas__screen" style={{ width: 1920 * scale, height: 1080 * scale }} data-cropping={cropping || undefined}>
          <ScreenStage
            moving={moving}
            items={shown.items} groups={shown.groups} shots={shots} names={names} lyricPart={lyricPart}
            scale={scale} onGrab={grab} onOpen={open} onMenu={openMenu} onSelect={(id) => { if (!readOnly) select(clickTargets(editor.ref.current, id, inGroup)); }}
          >
            {!shown.items.length && <p className="mve-empty">{t("multiviewBuilder.empty", "Add a graphic, a camera or a dynamic field to begin.")}</p>}
            {guides.map((guide) => (
              <span key={`${guide.axis}-${guide.at}`} className={`mve-guide mve-guide--${guide.axis}`} style={guide.axis === "x" ? { left: px(guide.at) } : { top: px(guide.at) }}>
                {guide.label && <b>{guide.label === "center" ? t("multiviewBuilder.alignTo.center", "Centre") : t("multiviewBuilder.snapSpacing", "Equal spacing")}</b>}
              </span>
            ))}
            {tools.selected.length > 1 && bounds && tools.selected.map((entry) => <span key={entry.id} className="mve-member" style={{ left: px(entry.x), top: px(entry.y), width: px(entry.width), height: px(entry.height) }} />)}
            {bounds && (
              <div className="mve-frame" data-locked={tools.locked || undefined} style={{ left: px(bounds.x), top: px(bounds.y), width: px(bounds.width), height: px(bounds.height) }}>
                {!tools.locked && !cropping && HANDLES.filter((handle) => handle.length === 2 || px(handle === "n" || handle === "s" ? bounds.width : bounds.height) > 48).map((handle) => (
                  <span key={handle} className={`mve-frame__handle mve-frame__handle--${handle}`} onPointerDown={(event) => pull(event, handle)} />
                ))}
                {points?.map(([x, y], index) => (
                  <span key={index} className="mve-frame__point" style={{ left: `${x * 100}%`, top: `${y * 100}%` }} onPointerDown={(event) => pullPoint(event, item as CameraItem, index)} />
                ))}
              </div>
            )}
          </ScreenStage>
        </div>
      </div>
      {below}
      <footer className="mve-foot">
        <span>1920 × 1080</span>
        <div className="mve-zoom">
          <IconButton label={t("multiviewBuilder.zoomOut", "Zoom out")} icon={<Minus size={16} />} disabled={percent <= ZOOMS[0]} onClick={() => step(-1)} />
          <select aria-label={t("multiviewBuilder.zoom", "Zoom")} value={zoom ?? "fit"} onChange={(event) => setZoom(event.target.value === "fit" ? null : Number(event.target.value))}>
            <option value="fit">{t("multiviewBuilder.zoomFit", "Fit")}</option>
            {ZOOMS.map((value) => <option key={value} value={value}>{value}%</option>)}
          </select>
          <IconButton label={t("multiviewBuilder.zoomIn", "Zoom in")} icon={<Plus size={16} />} disabled={percent >= ZOOMS[ZOOMS.length - 1]} onClick={() => step(1)} />
        </div>
        <IconButton label={wide ? t("multiviewBuilder.showPanels", "Show the panels") : t("multiviewBuilder.hidePanels", "Hide the panels")} icon={<Maximize2 size={16} />} pressed={wide} onClick={onWide} />
      </footer>
    </div>
  );
}
