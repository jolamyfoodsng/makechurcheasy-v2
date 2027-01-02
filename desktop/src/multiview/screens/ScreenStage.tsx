/**
 * ScreenStage.tsx — draws a Multi-View screen at 1920×1080 and scales it to the space it is given.
 * Used for the editor, its live preview and every small picture of a screen.
 */

import { memo, useEffect, useMemo, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import DesignFrame from "../../designs/DesignFrame";
import { Camera } from "../../components/icons/NativeIcons";
import { withoutFooter, type LiveWords } from "./livePacket";
import { mediaBoxUrl } from "./mediaUrl";
import { FIELDS, fieldInfo, itemLabel, SCREEN_H, SCREEN_W, type BuiltInField, type CameraItem, type FieldItem, type PageItem, type ScreenGroup, type ScreenItem, type TextItem } from "./screenModel";
import { borderImage, isHidden, isShaped, maskPath, maskPicture, panelStyle, pictureStyle, rulesPass, showRules } from "./screenShapes";
import { countdownWords, idleFrames } from "./screenMotion";
import { digitWidth, fitWords, lyricParts, splitsLyrics, wordFont, wordParts, wordsClass, wordsStyle } from "./screenWords";
import "./ScreenStage.css";

export { mediaBoxUrl };

/** Words no bigger than asked for, made smaller only when they do not fit their box. */
function FittedWords({ item, words, weight, steady }: { item: FieldItem | TextItem; words: string; weight: number; /** Numbers that all take the same room. */ steady?: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  // For a countdown, only its length can change whether it fits.
  const measured = steady ? words.length : words;
  const { size, width, height, font, stretch, lineHeight, upper, italic, spacing, autoFit, minSize } = item;
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let gone = false;
    const fit = () => {
      if (gone) return;
      if (steady) box.style.setProperty("--digit", `${digitWidth({ font, size, italic, align: "left", color: "" }, weight)}em`);
      fitWords(box, { size, autoFit, minSize });
    };
    fit();
    // The words are measured again once their own font has arrived.
    if (font && font !== "app") void document.fonts?.load(`${italic ? "italic " : ""}${weight} 40px ${wordFont({ font, size, align: "left", color: "" })}`).then(fit, () => undefined);
    // The list of fonts can itself arrive late, and then the line above has nothing to wait for.
    document.fonts?.addEventListener?.("loadingdone", fit);
    return () => { gone = true; document.fonts?.removeEventListener?.("loadingdone", fit); };
  }, [measured, steady, size, width, height, weight, font, stretch, lineHeight, upper, italic, spacing, autoFit, minSize]);
  return (
    <div ref={boxRef} className={wordsClass(item)} style={wordsStyle(item, weight)}>
      <div>
        {words.split("\n").map((line, index) => (
          <p key={index}>{steady ? Array.from(line, (digit, at) => <b key={at} style={digit === ":" ? undefined : { width: "var(--digit)" }}>{digit}</b>) : wordParts(line, item.highlight).map((part, at) => (
            part.strong ? <em key={at} style={{ color: part.color }}>{part.text}</em> : part.text
          ))}</p>
        ))}
      </div>
    </div>
  );
}

/** Stands in for the live camera, which only OBS can show. */
function CameraPicture({ item, shot }: { item: CameraItem; shot?: CameraShot }) {
  const { t } = useTranslation();
  const mask = maskPicture(item);
  const maskUrl = mask && `url("${mediaBoxUrl(mask)}")`;
  const cut: CSSProperties | undefined = maskUrl
    ? { WebkitMaskImage: maskUrl, WebkitMaskSize: "100% 100%", maskImage: maskUrl, maskSize: "100% 100%" }
    : isShaped(item) ? { clipPath: `path("${maskPath(item, { x: 0, y: 0, width: item.width, height: item.height })}")` } : undefined;
  return (
    <>
      <div className="mvs-camera" style={cut}>
        <img src={shot?.url ?? "/multiview-templates/camera.webp"} alt="" draggable={false} style={shot?.style ?? pictureStyle(item)} />
        {!shot && <span><Camera size={44} />{t("multiviewBuilder.yourCamera", "Your camera")}</span>}
      </div>
      {Boolean(item.border?.width) && !mask && <div className="mvs-panel mvs-camera__border" style={{ backgroundImage: borderImage(item, item, item.border!) }} />}
    </>
  );
}

/** The time left. Without `moving` it stands still, as it is before the screen goes live. */
function Countdown({ item, moving }: { item: TextItem; moving: boolean }) {
  const look = item.countdown!;
  const [end] = useState(() => Date.now() + look.minutes * 60_000);
  const [now, setNow] = useState(() => Date.now());
  const ticks = moving || look.mode === "clock";
  useEffect(() => {
    if (!ticks) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticks]);
  const words = countdownWords(look, moving ? end : undefined, now);
  return <FittedWords item={item} words={words} weight={item.weight ?? 800} steady={/^[\d:]+$/.test(words)} />;
}

/** An uploaded design. In small pictures its movement is already over. */
function PagePicture({ item, still }: { item: PageItem; still: boolean }) {
  const message = useMemo(() => ({
    type: "mce-design", still,
    values: Object.fromEntries(item.words.map(({ key, field, sample }) => [key, sample ?? (field.startsWith("custom:") ? "" : FIELDS[field as BuiltInField].sample)])),
  }), [item.words, still]);
  return <DesignFrame page={item.page} message={message} />;
}

function ItemPicture({ item, words, still, shot, moving }: { item: ScreenItem; words: string; still: boolean; shot?: CameraShot; moving: boolean }) {
  if (item.kind === "field") return <FittedWords item={item} words={words} weight={item.weight ?? fieldInfo(item).weight} />;
  if (item.kind === "text" && item.countdown) return <Countdown key={`${item.countdown.minutes}-${moving}`} item={item} moving={moving} />;
  if (item.kind === "text") return <FittedWords item={item} words={item.text} weight={item.weight ?? 800} />;
  if (item.kind === "camera") return <CameraPicture item={item} shot={shot} />;
  if (item.kind === "page") return <PagePicture item={item} still={still} />;
  if (item.kind === "panel") return <div className="mvs-panel" style={panelStyle(item, item)} />;
  const style = pictureStyle(item);
  // A video shows its first picture until Play is pressed: playing it here would cost a weak laptop for nothing.
  return (
    <div className="mvs-picture">
      {item.kind === "video"
        ? <video className="mvs-media" src={mediaBoxUrl(item)} preload={still ? "none" : "metadata"} muted={item.muted !== false} loop={item.loop !== false} playsInline style={style} />
        : <img className="mvs-media" src={mediaBoxUrl(item)} alt="" draggable={false} style={style} />}
    </div>
  );
}

const StageItem = memo(function StageItem({ item, words, still, shot, moving, locked, onGrab, onOpen, onMenu, onSelect }: {
  item: ScreenItem;
  words: string;
  still: boolean;
  shot?: CameraShot;
  moving: boolean;
  locked: boolean;
  onGrab?: (event: PointerEvent, id: string) => void;
  onOpen?: (id: string) => void;
  onMenu?: (event: MouseEvent, id: string) => void;
  onSelect?: (id: string) => void;
}) {
  const style: CSSProperties = { left: item.x, top: item.y, width: item.width, height: item.height };
  const innerRef = useRef<HTMLDivElement>(null);
  const idle = item.kind === "camera" ? undefined : item.idle;
  useEffect(() => {
    if (!moving || !idle || !innerRef.current?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const { frames, options } = idleFrames(idle);
    const animation = innerRef.current.animate(frames, options);
    return () => animation.cancel();
  }, [idle, moving]);
  const picture = (
    <div ref={innerRef} className="mvs-item__inner" style={item.opacity === undefined ? undefined : { opacity: item.opacity / 100 }}>
      <ItemPicture item={item} words={words} still={still} shot={shot} moving={moving} />
    </div>
  );
  if (!onGrab) return <div className="mvs-item" data-item={item.id} style={style}>{picture}</div>;
  return (
    <button
      type="button"
      className={`mvs-item mvs-item--live${locked ? " mvs-item--locked" : ""}`}
      data-item={item.id}
      style={style}
      aria-label={itemLabel(item)}
      onPointerDown={(event) => onGrab(event, item.id)}
      onDoubleClick={() => onOpen?.(item.id)}
      onContextMenu={(event) => onMenu?.(event, item.id)}
      onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) onSelect?.(item.id); }}
    >
      {picture}
    </button>
  );
});

/** A picture of what a camera shows now. */
export interface CameraShot { url: string; style?: CSSProperties }

interface ScreenStageProps {
  items: ScreenItem[];
  groups?: ScreenGroup[];
  /** By camera item id. Without one, a stand-in picture is shown. */
  shots?: Record<string, CameraShot>;
  /** Show each field's name instead of sample words. */
  names?: boolean;
  /** Show exactly these words, following every rule as OBS would. Without it all is shown with sample words. */
  words?: LiveWords;
  /** Which part of long lyrics to show. */
  lyricPart?: number;
  /** Play the gentle movement and countdowns. Small pictures stand still, which costs nothing. */
  moving?: boolean;
  onGrab?: (event: PointerEvent, id: string) => void;
  onOpen?: (id: string) => void;
  onMenu?: (event: MouseEvent, id: string) => void;
  onSelect?: (id: string) => void;
  onScale?: (scale: number) => void;
  /** The size it is drawn at, when the caller already knows it. */
  scale?: number;
  /** Drawn over the screen, in the page's own pixels. */
  children?: ReactNode;
}

export default function ScreenStage({ items, groups, shots, names = false, words, lyricPart = 0, moving = false, onGrab, onOpen, onMenu, onSelect, onScale, scale: known, children }: ScreenStageProps) {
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

  const visible = items.filter((item) => !isHidden(item, groups));
  const hasFooter = visible.some((item) => item.kind === "field" && item.field === "notes-footer");
  const wordsFor = (item: ScreenItem): string => {
    if (item.kind !== "field") return "";
    if (names) return `{${fieldInfo(item).label}}`;
    const text = words ? words[item.field] ?? "" : item.sample ?? fieldInfo(item).sample;
    if (item.field === "notes-text" && hasFooter) return withoutFooter(text);
    if (!splitsLyrics(item)) return text;
    const parts = lyricParts(text, item.maxLines);
    return parts[Math.min(lyricPart, parts.length - 1)];
  };
  const shown = words ? visible.filter((item) => rulesPass(showRules(item, visible, groups), (field) => Boolean(words[field]))) : visible;

  return (
    <div className="mvs-frame" ref={frameRef}>
      <div className="mvs-stage" style={{ width: SCREEN_W, height: SCREEN_H, transform: `scale(${known ?? scale})` }}>
        {shown.map((item) => (
          <StageItem
            key={item.id} item={item} words={wordsFor(item)} still={!onGrab} shot={shots?.[item.id]} moving={moving}
            locked={Boolean(item.locked || groups?.find((group) => group.id === item.groupId)?.locked)}
            onGrab={onGrab} onOpen={onOpen} onMenu={onMenu} onSelect={onSelect}
          />
        ))}
      </div>
      {children}
    </div>
  );
}
