/**
 * ScreenStage.tsx — draws a Multi-View screen at 1920×1080 and scales it to the space it is given.
 * Used for the builder's preview and the starting-layout pictures.
 */

import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { getOverlayBaseUrlSync } from "../../services/overlayUrl";
import { FIELDS, SCREEN_H, SCREEN_W, itemLabel, type FieldItem, type MediaBoxItem, type ScreenItem } from "./screenModel";
import "./ScreenStage.css";

/** The app's local address can change between starts, so the file name is what counts. */
export function mediaBoxUrl(item: Pick<MediaBoxItem, "url" | "diskFileName">): string {
  return item.diskFileName ? `${getOverlayBaseUrlSync()}/uploads/${encodeURIComponent(item.diskFileName)}` : item.url;
}

/** Words no bigger than asked for, made smaller only when they do not fit their box. */
function FieldWords({ item, words }: { item: FieldItem; words: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const { size, width, height } = item;
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let next = size;
    box.style.fontSize = `${next}px`;
    while (next > 14 && (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1)) {
      next = Math.max(14, next * 0.94);
      box.style.fontSize = `${next}px`;
    }
  }, [words, size, width, height]);
  return (
    <div
      ref={boxRef}
      className={`mvs-words mvs-words--${item.align}`}
      style={{ color: item.color, fontWeight: FIELDS[item.field].weight }}
    >
      <span>{words}</span>
    </div>
  );
}

/** Stands in for the live camera, which only OBS can show. */
function CameraPicture() {
  return (
    <svg className="mvs-camera" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="180" fill="#2D4560" />
      <rect y="138" width="320" height="42" fill="#22364B" />
      <rect x="34" width="30" height="138" fill="#365270" />
      <rect x="256" width="30" height="138" fill="#365270" />
      <path d="M152 76h16v24h-16z" fill="#7A4E33" />
      <ellipse cx="160" cy="64" rx="16" ry="20" fill="#8A5A3C" />
      <path d="M116 180c0-58 16-86 44-86s44 28 44 86z" fill="#16212E" />
      <path d="M152 94l8 24 8-24z" fill="#F2F4F7" />
    </svg>
  );
}

function ItemPicture({ item, names, still }: { item: ScreenItem; names: boolean; still: boolean }) {
  if (item.kind === "field") {
    const info = FIELDS[item.field];
    return <FieldWords item={item} words={names ? `{${info.label}}` : info.sample} />;
  }
  if (item.kind === "camera") return <CameraPicture />;
  if (item.kind === "panel") {
    const side = item.lineSide.charAt(0).toUpperCase() + item.lineSide.slice(1);
    const line = item.lineSide === "none" ? {} : { [`border${side}`]: `10px solid ${item.line}` };
    return <div className="mvs-panel" style={{ background: item.fill, ...line }} />;
  }
  const style: CSSProperties = { objectFit: item.fit };
  // A video shows its first picture only: playing it here would cost a weak laptop for nothing.
  return item.kind === "video"
    ? <video className="mvs-media" src={mediaBoxUrl(item)} preload={still ? "none" : "metadata"} muted playsInline style={style} />
    : <img className="mvs-media" src={mediaBoxUrl(item)} alt="" draggable={false} style={style} />;
}

const StageItem = memo(function StageItem({ item, names, still, onGrab, onSelect }: {
  item: ScreenItem;
  names: boolean;
  still: boolean;
  onGrab?: (event: React.PointerEvent, id: string) => void;
  onSelect?: (id: string) => void;
}) {
  const style: CSSProperties = { left: item.x, top: item.y, width: item.width, height: item.height };
  const picture = <ItemPicture item={item} names={names} still={still} />;
  if (!onGrab) return <div className="mvs-item" style={style}>{picture}</div>;
  return (
    <button
      type="button"
      className="mvs-item mvs-item--live"
      style={style}
      aria-label={itemLabel(item)}
      onPointerDown={(event) => onGrab(event, item.id)}
      onFocus={() => onSelect?.(item.id)}
    >
      {picture}
    </button>
  );
});

interface ScreenStageProps {
  items: ScreenItem[];
  /** Show each field's name instead of sample words. */
  names?: boolean;
  onGrab?: (event: React.PointerEvent, id: string) => void;
  onSelect?: (id: string) => void;
  onScale?: (scale: number) => void;
  /** Drawn over the screen, in the page's own pixels. */
  children?: ReactNode;
}

export default function ScreenStage({ items, names = false, onGrab, onSelect, onScale, children }: ScreenStageProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => setScale(frame.clientWidth / SCREEN_W);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { if (scale) onScale?.(scale); }, [scale, onScale]);

  return (
    <div className="mvs-frame" ref={frameRef}>
      <div className="mvs-stage" style={{ width: SCREEN_W, height: SCREEN_H, transform: `scale(${scale})` }}>
        {items.map((item) => (
          <StageItem key={item.id} item={item} names={names} still={!onGrab} onGrab={onGrab} onSelect={onSelect} />
        ))}
      </div>
      {children}
    </div>
  );
}
