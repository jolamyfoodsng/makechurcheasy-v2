/**
 * MultiviewQuickPanel.tsx — the parts of a Multi-View card: one-tap layouts and
 * service moments, rows that open for more settings, and the editor for a
 * church's own layouts.
 */
import { uiText } from "../../i18n/uiText";
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import ModalDialog from "../../components/ModalDialog";
import DockIcon from "../DockIcon";
import type { GalleryLayout, SlotShape } from "../../multiview/galleryLayouts";
import ScreenStage from "../../multiview/screens/ScreenStage";
import { screenLayoutId } from "../../multiview/screens/screenLook";
import { planHasScreen, screenPlan, type MultiviewScreen } from "../../multiview/screens/screenModel";
import {
  DEFAULT_GLIDE_MS,
  DEFAULT_VERSE_LAYOUT,
  GLIDE_SPEEDS,
  GLIDE_STYLES,
  QUICK_LAYOUTS,
  snapBox,
  type AutoVerse,
  type GlideStyle,
  type LayoutPlan,
  type OwnLayout,
  type Rect,
  type ServiceMoment,
  layoutPlan,
  planHasLayout,
  planHasMoments,
  shapePath,
} from "../../multiview/superSource";

const CANVAS_W = 1920;
const CANVAS_H = 1080;
const MAX_BOXES = 6;
const CORNERS = [
  { radius: 0, key: "square", get label() { return uiText("dock.ui.square", "Square"); } },
  { radius: 16, key: "small", get label() { return uiText("dock.ui.slightlyRound", "Slightly round"); } },
  { radius: 32, key: "medium", get label() { return uiText("dock.ui.round", "Round"); } },
  { radius: 56, key: "large", get label() { return uiText("dock.ui.veryRound", "Very round"); } },
];
/** The four layouts always on the card. The rest are under "View all". */
const SHOWN_LAYOUTS = ["quick:full", "quick:halves", "quick:lead-side", "quick:corner"];
const SHOWN_SCREENS = 3;
const MOMENT_NAMES = ["Worship", "Sermon", "Offering", "Announcements"];

/** Layouts and moments on keys 1 to 9, unless the church picks its own. */

/** The verse goes in the first box, and these would cut into its words. */
const COVERS_FIRST_BOX = ["quick:diagonal", "quick:pulpit", "quick:overlap"];

export interface QuickPanelCard {
  layoutId: string;
  assignments: Record<string, string>;
  waitingScenes?: unknown[];
  glideMs?: number;
  glideStyle?: GlideStyle;
  keepShape?: boolean;
  cornerRadius?: number;
  boxShadow?: boolean;
  moments?: ServiceMoment[];
  autoVerse?: AutoVerse;
}

export type QuickPanelSettings = Pick<QuickPanelCard, "glideMs" | "glideStyle" | "keepShape" | "cornerRadius" | "boxShadow">;

export interface QuickPanelActions {
  /** Something the plan does not include was tapped. */
  onLocked: (needs: LayoutPlan) => void;
  onLayout: (layoutId: string) => void;
  onSettings: (settings: QuickPanelSettings) => void;
  onAutoVerse: (change: Partial<AutoVerse>) => void;
  onMoment: (momentId: string) => void;
  onSaveMoment: (name: string) => void;
  onDeleteMoment: (momentId: string) => void;
  /** Resolves to false when the plan has no room for another layout. */
  onSaveOwn: (layout: OwnLayout) => Promise<boolean>;
  onDeleteOwn: (id: string) => void;
}

function LayoutPicture({ boxes }: { boxes: Array<Rect & { id: string; shape?: SlotShape }> }) {
  return (
    <svg viewBox="-12 -12 1944 1104" aria-hidden="true">
      <rect className="dock-mv-quick__screen" x={0} y={0} width={CANVAS_W} height={CANVAS_H} />
      {boxes.map((box) => (box.shape
        ? <path key={box.id} className="dock-mv-quick__box" d={shapePath(box.shape, box)} />
        : <rect key={box.id} className="dock-mv-quick__box" x={box.x} y={box.y} width={box.width} height={box.height} />
      ))}
    </svg>
  );
}

const planLabel = (layoutId: string) => (layoutPlan(layoutId) === "growth" ? "Growth" : "Basic");

export const layoutTitle = (layout: GalleryLayout, t: TFunction): string => (
  layout.id.startsWith("quick:") ? t(`multiview.quick.${layout.id.slice(6)}`, layout.name) : layout.name
);

function useLayoutName() {
  const { t } = useTranslation();
  return (layout: GalleryLayout) => layoutTitle(layout, t);
}

function ViewAllButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="dock-mv-section-head__action" aria-expanded={open} onClick={onToggle}>
      <span>{open ? t("multiview.showLess", "Show less") : t("multiview.viewAll", "View all")}</span>
      <DockIcon name={open ? "expand_less" : "chevron_right"} size={14} />
    </button>
  );
}

/** The screens the church built on the app's Multi-View page. */
export function ScreensPanel({ card, screens: all, plan, busy, actions }: {
  card: QuickPanelCard;
  screens: MultiviewScreen[];
  plan: string;
  busy: boolean;
  actions: QuickPanelActions;
}) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const screens = all.filter((screen) => !screen.retired || screenLayoutId(screen.id) === card.layoutId);
  // The screen in use is always one of those shown.
  const inUse = screens.findIndex((screen) => screenLayoutId(screen.id) === card.layoutId);
  const shown = showAll ? screens : inUse < SHOWN_SCREENS ? screens.slice(0, SHOWN_SCREENS) : [...screens.slice(0, SHOWN_SCREENS - 1), screens[inUse]];
  return (
    <div className="dock-mv-quick dock-mv-screens">
      <div className="dock-mv-section-head">
        <span>{t("multiview.myScreens", "My screens")}</span>
        {screens.length > SHOWN_SCREENS && <ViewAllButton open={showAll} onToggle={() => setShowAll(!showAll)} />}
      </div>
      {screens.length === 0 ? (
        <span className="dock-mv-quick__hint">{t("multiview.noScreens", "Screens you build on the app's Multi-View page show here.")}</span>
      ) : (
        <div className="dock-mv-screens__grid" aria-busy={busy}>
          {shown.map((screen) => {
            const active = screenLayoutId(screen.id) === card.layoutId;
            const locked = !planHasScreen(plan, screen.items);
            const needs = screenPlan(screen.items);
            return (
              <div key={screen.id} className="dock-mv-quick__cell">
                <button
                  type="button"
                  className={`dock-mv-screens__item${active ? " dock-mv-screens__item--active" : ""}`}
                  aria-pressed={active}
                  title={locked ? `${screen.name} (${needs === "growth" ? "Growth" : "Basic"})` : screen.name}
                  onClick={() => (locked ? actions.onLocked(needs) : actions.onLayout(screenLayoutId(screen.id)))}
                >
                  <div className="dock-mv-screens__picture" aria-hidden="true">
                    <ScreenStage items={screen.items} groups={screen.groups} />
                    {active && <span className="dock-mv-screens__check"><DockIcon name="check" size={12} /></span>}
                  </div>
                  <span>{screen.name}</span>
                </button>
                {locked && <DockIcon name="lock" size={12} className="dock-mv-quick__lock" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** The layouts, inside the card's Layout row. */
export function LayoutPanel({ card, sceneCount, ownLayouts, plan, busy, actions }: {
  card: QuickPanelCard;
  sceneCount: number;
  ownLayouts: GalleryLayout[];
  plan: string;
  busy: boolean;
  actions: QuickPanelActions;
}) {
  const { t } = useTranslation();
  const layoutName = useLayoutName();
  const [showAll, setShowAll] = useState(false);
  const [draft, setDraft] = useState<OwnLayout | null>(null);
  const layouts = [...QUICK_LAYOUTS, ...ownLayouts];
  const waiting = card.waitingScenes?.length ?? 0;

  // The layout in use is always one of the four.
  const inUse = layouts.find((layout) => layout.id === card.layoutId);
  const shortIds = !inUse || SHOWN_LAYOUTS.includes(inUse.id) ? SHOWN_LAYOUTS : [...SHOWN_LAYOUTS.slice(0, 3), inUse.id];
  const shown = showAll ? layouts : layouts.filter((layout) => shortIds.includes(layout.id));

  const newLayout = (): OwnLayout => {
    const current = layouts.find((layout) => layout.id === card.layoutId) ?? QUICK_LAYOUTS[1];
    return {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name: "",
      boxes: current.slots.map(({ x, y, width, height }) => ({ x, y, width, height })),
    };
  };

  return (
    <div className="dock-mv-quick">
      <div className="dock-mv-quick__grid" aria-busy={busy}>
        {shown.map((layout) => {
          const active = card.layoutId === layout.id;
          const name = layoutName(layout);
          const locked = !planHasLayout(plan, layout.id);
          const missing = layout.slots.length > sceneCount;
          const own = layout.id.startsWith("own:");
          return (
            <div key={layout.id} className="dock-mv-quick__cell">
              <button
                type="button"
                className={`dock-mv-quick__item${active ? " dock-mv-quick__item--active" : ""}${missing || locked ? " dock-mv-quick__item--short" : ""}`}
                aria-pressed={active}
                title={locked ? `${name} (${planLabel(layout.id)})` : missing ? t("dock.ui.scenes2", "{{name}} ({{length}} scenes)", { name, length: layout.slots.length }) : name}
                onClick={() => (locked ? actions.onLocked(layoutPlan(layout.id)) : actions.onLayout(layout.id))}
              >
                <LayoutPicture boxes={layout.slots} />
                <span>{name}</span>
              </button>
              {locked && <DockIcon name="lock" size={12} className="dock-mv-quick__lock" />}
              {showAll && own && (
                <span className="dock-mv-quick__own-actions">
                  <button
                    type="button"
                    className="dock-mv-quick__small"
                    aria-label={`${t("common.edit", "Edit")} ${name}`}
                    title={t("common.edit", "Edit")}
                    disabled={locked}
                    onClick={() => setDraft({
                      id: layout.id.slice(4),
                      name: layout.name,
                      boxes: layout.slots.map(({ x, y, width, height }) => ({ x, y, width, height })),
                    })}
                  >
                    <DockIcon name="edit" size={12} />
                  </button>
                  <button
                    type="button"
                    className="dock-mv-quick__small"
                    aria-label={`${t("common.delete")} ${name}`}
                    title={t("common.delete")}
                    onClick={() => actions.onDeleteOwn(layout.id)}
                  >
                    <DockIcon name="delete_outline" size={12} />
                  </button>
                </span>
              )}
            </div>
          );
        })}
        {showAll && (
          <button type="button" className="dock-mv-quick__item dock-mv-quick__item--new" onClick={() => (planHasLayout(plan, "own:") ? setDraft(newLayout()) : actions.onLocked("growth"))}>
            <DockIcon name={planHasLayout(plan, "own:") ? "add" : "lock"} size={16} />
            <span>{t("multiview.newOwnLayout", "Draw your own")}</span>
          </button>
        )}
      </div>
      <ViewAllButton open={showAll} onToggle={() => setShowAll(!showAll)} />

      {waiting > 0 && !card.layoutId.startsWith("screen:") && (
        <span className="dock-mv-quick__hint">
          {t("multiview.quickWaiting", "Scenes waiting for a bigger layout: {{count}}", { count: waiting })}
        </span>
      )}

      {draft && (
        <OwnLayoutEditor
          initial={draft}
          onClose={() => setDraft(null)}
          onSave={async (layout) => { if (await actions.onSaveOwn(layout)) setDraft(null); }}
        />
      )}
    </div>
  );
}

/** One-tap moments saved on this card, and the name of a new one. */
export function MomentsPanel({ moments, saving, onSaving, actions }: {
  moments: ServiceMoment[];
  saving: boolean;
  onSaving: (saving: boolean) => void;
  actions: QuickPanelActions;
}) {
  const { t } = useTranslation();
  const [momentName, setMomentName] = useState("");
  const [editing, setEditing] = useState(false);
  const closeMoment = () => { onSaving(false); setMomentName(""); };
  const saveMoment = () => {
    const name = momentName.trim();
    if (!name) return;
    actions.onSaveMoment(name);
    closeMoment();
  };
  if (!saving && moments.length === 0) return null;
  return (
    <div className="dock-mv-quick">
      {moments.length > 0 && (
        <div className="dock-mv-quick__moments">
          {moments.map((moment) => (
            <span key={moment.id} className="dock-mv-quick__moment">
              <button type="button" onClick={() => actions.onMoment(moment.id)}>
                {moment.name}
              </button>
              {editing && (
                <button
                  type="button"
                  className="dock-mv-quick__small"
                  onClick={() => actions.onDeleteMoment(moment.id)}
                  aria-label={`${t("common.delete")} ${moment.name}`}
                  title={t("common.delete")}
                >
                  <DockIcon name="delete_outline" size={12} />
                </button>
              )}
            </span>
          ))}
          <button type="button" className="dock-mv-quick__small" aria-pressed={editing} aria-label={t("common.edit", "Edit")} title={t("common.edit", "Edit")} onClick={() => setEditing(!editing)}>
            <DockIcon name={editing ? "check" : "edit"} size={12} />
          </button>
        </div>
      )}

      {saving && (
        <form className="dock-mv-quick__moment-form" onSubmit={(event) => { event.preventDefault(); saveMoment(); }}>
          <input
            autoFocus
            list="dock-mv-moment-names"
            value={momentName}
            maxLength={30}
            placeholder={t("multiview.momentName", "Name, such as Sermon")}
            aria-label={t("multiview.momentName", "Name, such as Sermon")}
            onChange={(event) => setMomentName(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Escape") closeMoment(); }}
          />
          <datalist id="dock-mv-moment-names">
            {MOMENT_NAMES.map((name) => <option key={name} value={t(`multiview.moment.${name.toLowerCase()}`, name)} />)}
          </datalist>
          <button type="submit" className="dock-mv-quick__small" disabled={!momentName.trim()} aria-label={t("common.save")} title={t("common.save")}>
            <DockIcon name="check" size={14} />
          </button>
          <button type="button" className="dock-mv-quick__small" onClick={closeMoment} aria-label={t("common.cancel")} title={t("common.cancel")}>
            <DockIcon name="close" size={14} />
          </button>
        </form>
      )}
    </div>
  );
}

/** The picture of what is on screen: small, and as wide as the card after a click. */
export function PreviewStage({ hasTaps, children }: {
  /** Its boxes do something when tapped, so only the icon beside the picture enlarges it. */
  hasTaps: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [large, setLarge] = useState(false);
  const label = large ? t("sermon.collapsePreview", "Collapse preview") : t("sermon.expandPreview", "Expand preview");
  return (
    <div className={`dock-mv-card__stage${large ? " dock-mv-card__stage--large" : ""}`}>
      {children}
      <button
        type="button"
        className={`dock-mv-card__zoom${hasTaps ? " dock-mv-card__zoom--icon-only" : ""}`}
        aria-expanded={large}
        aria-label={label}
        title={label}
        onClick={() => setLarge(!large)}
      >
        <span><DockIcon name={large ? "close_fullscreen" : "open_in_full"} size={12} /></span>
      </button>
    </div>
  );
}

/** A line on the card that shows its current value and opens for the settings behind it. */
export function CardRow({ icon, label, value, onLocked, startsOpen = false, children }: {
  icon: string;
  label: string;
  value: string;
  /** Set when the plan does not include these settings: the row then asks to upgrade. */
  onLocked?: () => void;
  startsOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(startsOpen);
  return (
    <div className="dock-mv-row">
      <button type="button" className="dock-mv-row__head" aria-expanded={open} onClick={onLocked ?? (() => setOpen((current) => !current))}>
        <DockIcon name={icon} size={17} />
        <span className="dock-mv-row__label">{label}</span>
        <span className="dock-mv-row__value">{value}</span>
        <DockIcon name={onLocked ? "lock" : open ? "expand_more" : "chevron_right"} size={14} />
      </button>
      {open && !onLocked && <div className="dock-mv-row__body">{children}</div>}
    </div>
  );
}

export function transitionSummary(card: QuickPanelCard, t: TFunction): string {
  const speed = GLIDE_SPEEDS.find((entry) => entry.ms === (card.glideMs ?? DEFAULT_GLIDE_MS)) ?? GLIDE_SPEEDS[2];
  const speedName = t(`multiview.glide.${speed.key}`, speed.label);
  if (speed.ms === 0) return speedName;
  const style = GLIDE_STYLES.find((entry) => entry.id === (card.glideStyle ?? "smooth")) ?? GLIDE_STYLES[0];
  return `${t(`multiview.style.${style.id}`, style.label)} · ${speedName}`;
}

export function TransitionSettings({ card, plan, ownLayouts, bibleScenes, actions }: {
  card: QuickPanelCard;
  plan: string;
  ownLayouts: GalleryLayout[];
  /** Scenes that can be used as the Bible scene. */
  bibleScenes: string[];
  actions: QuickPanelActions;
}) {
  const { t } = useTranslation();
  const layoutName = useLayoutName();
  const hasVerse = planHasMoments(plan);
  const verseLayouts = [...QUICK_LAYOUTS, ...ownLayouts].filter((layout) => layout.slots.length > 1 && !COVERS_FIRST_BOX.includes(layout.id));
  const sceneCount = Object.values(card.assignments).filter(Boolean).length + (card.waitingScenes?.length ?? 0);
  const verseLayout = verseLayouts.find((layout) => layout.id === card.autoVerse?.layoutId && layout.slots.length <= sceneCount)?.id ?? DEFAULT_VERSE_LAYOUT;
  return (
    <div className="dock-mv-quick__settings">
      <label>
        <span>{t("multiview.glideStyle", "Movement")}</span>
        <select value={card.glideStyle ?? "smooth"} onChange={(event) => actions.onSettings({ glideStyle: event.target.value as GlideStyle })}>
          {GLIDE_STYLES.map((style) => <option key={style.id} value={style.id}>{t(`multiview.style.${style.id}`, style.label)}</option>)}
        </select>
      </label>
      <label>
        <span>{t("multiview.speed", "Speed")}</span>
        <select value={card.glideMs ?? DEFAULT_GLIDE_MS} onChange={(event) => actions.onSettings({ glideMs: Number(event.target.value) })}>
          {GLIDE_SPEEDS.map((speed) => <option key={speed.key} value={speed.ms}>{t(`multiview.glide.${speed.key}`, speed.label)}</option>)}
        </select>
      </label>
      <label title={t("multiview.autoVerseHint", "When you show a Bible verse, the camera moves over and the verse takes its place beside it. Clear the verse and the camera goes back.")}>
        <span>{t("multiview.autoVerse", "Make room when a verse shows")}</span>
        {hasVerse ? (
          <input type="checkbox" checked={Boolean(card.autoVerse?.enabled)} onChange={(event) => actions.onAutoVerse({ enabled: event.target.checked })} />
        ) : (
          <button type="button" className="dock-mv-quick__small" onClick={() => actions.onLocked("growth")} aria-label={t("multiview.autoVerseLocked", "On the Growth plan")} title={t("multiview.autoVerseLocked", "On the Growth plan")}>
            <DockIcon name="lock" size={14} />
          </button>
        )}
      </label>
      {hasVerse && card.autoVerse?.enabled && (
        <>
          <label>
            <span>{t("multiview.bibleScene", "Bible scene")}</span>
            <select value={card.autoVerse.sceneName ?? ""} onChange={(event) => actions.onAutoVerse({ sceneName: event.target.value })}>
              {!card.autoVerse.sceneName && <option value="">{t("multiview.chooseScene", "Choose a scene")}</option>}
              {bibleScenes.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label>
            <span>{t("multiview.verseLayout", "Layout for verses")}</span>
            <select value={verseLayout} onChange={(event) => actions.onAutoVerse({ layoutId: event.target.value })}>
              {verseLayouts.map((layout) => {
                const tooBig = layout.slots.length > Math.max(2, sceneCount);
                return (
                  <option key={layout.id} value={layout.id} disabled={tooBig}>
                    {tooBig ? t("multiview.verseLayoutNeeds", "{{name}} (needs {{count}} scenes)", { name: layoutName(layout), count: layout.slots.length }) : layoutName(layout)}
                  </option>
                );
              })}
            </select>
          </label>
        </>
      )}
    </div>
  );
}

export function StyleSettings({ card, keepShape, actions }: { card: QuickPanelCard; keepShape: boolean; actions: QuickPanelActions }) {
  const { t } = useTranslation();
  return (
    <div className="dock-mv-quick__settings">
      <label>
        <span>{t("multiview.corners", "Corners")}</span>
        <select value={card.cornerRadius ?? 0} onChange={(event) => actions.onSettings({ cornerRadius: Number(event.target.value) })}>
          {CORNERS.map((corner) => <option key={corner.key} value={corner.radius}>{t(`multiview.corner.${corner.key}`, corner.label)}</option>)}
        </select>
      </label>
      <label>
        <span>{t("multiview.boxShadow", "Soft shadow")}</span>
        <input type="checkbox" checked={Boolean(card.boxShadow)} onChange={(event) => actions.onSettings({ boxShadow: event.target.checked })} />
      </label>
      <label title={t("multiview.keepShapeHint", "Bible text and slides are shown whole. Cameras fill their box without stretching.")}>
        <span>{t("multiview.keepShape", "Never stretch pictures")}</span>
        <input type="checkbox" checked={keepShape} onChange={(event) => actions.onSettings({ keepShape: event.target.checked })} />
      </label>
    </div>
  );
}

function OwnLayoutEditor({ initial, onSave, onClose }: {
  initial: OwnLayout;
  onSave: (layout: OwnLayout) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial.name);
  const [boxes, setBoxes] = useState<Rect[]>(initial.boxes);
  const [selected, setSelected] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ index: number; resize: boolean; x: number; y: number; start: Rect } | null>(null);

  const change = (index: number, rect: Rect) => setBoxes((current) => current.map((box, at) => (at === index ? snapBox(rect) : box)));

  const startDrag = (event: PointerEvent<HTMLElement>, index: number, resize: boolean) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { index, resize, x: event.clientX, y: event.clientY, start: boxes[index] };
    setSelected(index);
  };
  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const width = stageRef.current?.clientWidth;
    if (!drag || !width) return;
    const dx = (event.clientX - drag.x) * (CANVAS_W / width);
    const dy = (event.clientY - drag.y) * (CANVAS_W / width);
    const { start } = drag;
    change(drag.index, drag.resize
      ? { ...start, width: Math.min(CANVAS_W - start.x, start.width + dx), height: Math.min(CANVAS_H - start.y, start.height + dy) }
      : { ...start, x: start.x + dx, y: start.y + dy });
  };
  const endDrag = () => { dragRef.current = null; };

  const handleKey = (event: KeyboardEvent, index: number) => {
    const step = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[event.key];
    if (!step) return;
    event.preventDefault();
    const box = boxes[index];
    change(index, event.shiftKey
      ? { ...box, width: Math.min(CANVAS_W - box.x, box.width + step[0]), height: Math.min(CANVAS_H - box.y, box.height + step[1]) }
      : { ...box, x: box.x + step[0], y: box.y + step[1] });
  };

  return (
    <ModalDialog
      icon={null}
      title={t("multiview.ownLayoutTitle", "Draw your own layout")}
      width={560}
      closeOnBackdrop={false}
      closeLabel={t("common.close")}
      onClose={onClose}
      hint={t("multiview.ownLayoutHint", "Drag a box to move it. Drag its corner to change its size. Box 1 takes the first scene on the card, and later boxes sit on top.")}
      extra={(
        <div className="dock-mv-own">
          <input
            className="dock-mv-own__name"
            value={name}
            maxLength={30}
            placeholder={t("multiview.ownLayoutName", "Layout name")}
            aria-label={t("multiview.ownLayoutName", "Layout name")}
            onChange={(event) => setName(event.target.value)}
          />
          <div className="dock-mv-own__stage" ref={stageRef}>
            {boxes.map((box, index) => (
              <div
                key={index}
                role="button"
                tabIndex={0}
                aria-label={t("multiview.boxNumber", "Box {{number}}", { number: index + 1 })}
                className={`dock-mv-own__box${selected === index ? " dock-mv-own__box--selected" : ""}`}
                style={{
                  left: `${(box.x / CANVAS_W) * 100}%`, top: `${(box.y / CANVAS_H) * 100}%`,
                  width: `${(box.width / CANVAS_W) * 100}%`, height: `${(box.height / CANVAS_H) * 100}%`,
                }}
                onFocus={() => setSelected(index)}
                onKeyDown={(event) => handleKey(event, index)}
                onPointerDown={(event) => startDrag(event, index, false)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
              >
                {index + 1}
                <span
                  className="dock-mv-own__handle"
                  onPointerDown={(event) => startDrag(event, index, true)}
                />
              </div>
            ))}
          </div>
          <div className="dock-mv-own__tools">
            <button
              type="button"
              className="dock-btn dock-btn--sm"
              disabled={boxes.length >= MAX_BOXES}
              onClick={() => { setSelected(boxes.length); setBoxes([...boxes, { x: 640, y: 360, width: 640, height: 360 }]); }}
            >
              <DockIcon name="add" size={13} />
              <span>{t("multiview.addBox", "Add a box")}</span>
            </button>
            <button
              type="button"
              className="dock-btn dock-btn--sm"
              disabled={boxes.length <= 1}
              onClick={() => { setBoxes(boxes.filter((_, index) => index !== selected)); setSelected(0); }}
            >
              <DockIcon name="delete_outline" size={13} />
              <span>{t("multiview.removeBox", "Remove box {{number}}", { number: selected + 1 })}</span>
            </button>
          </div>
        </div>
      )}
      actions={[
        { label: t("common.cancel"), onClick: onClose },
        {
          label: t("multiview.saveLayout", "Save layout"),
          variant: "primary",
          disabled: !name.trim(),
          onClick: () => onSave({ ...initial, name: name.trim(), boxes }),
        },
      ]}
    />
  );
}
