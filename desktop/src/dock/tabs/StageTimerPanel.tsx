/**
 * StageTimerPanel.tsx — the Dock's timers as a scrolling list of cards: preview, name, time, texts,
 * text size, start / pause / reset and Auto Scene Switch. It only draws and reports clicks;
 * DockCountdownsTab owns the clock and the output.
 */
import { uiText } from "../../i18n/uiText";
import { memo, useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import Icon from "../DockIcon";
import type { CountdownConfig, CountdownTextSize, OBSSettings } from "../../countdowns/types";
import { DesignPicture } from "../../designs/DesignFrame";
import { designMessage } from "../../designs/designTime";
import { buildCountdownContent } from "../../countdowns/countdownTime";
import { isLayoutDesign } from "../../countdowns/layoutMode";
import { overtimeLayout, timeUpLayout } from "../../countdowns/overtime";
import { COUNTDOWN_TEXT_SIZES, layoutAtTextSize } from "../../countdowns/textSize";
import { getTextTheme, loadTextThemeFont } from "../../countdowns/textThemes";
import { resolveOverlayAssetUrl } from "../../services/overlayUrl";
import { ThemeRenderer } from "../../themes/layout/renderer";
import type { ThemeContent, ThemeLayout } from "../../themes/layout/types";
import { MAX_DURATION_SECONDS, bottomTextOf, formatTimer, parseTimer, type StageTimerPhase } from "./stageTimer";
import "./StageTimerPanel.css";

/** The icon always shows; the word joins it when the Dock is wide enough for it in any language. */
function ActionButton({ icon, label, className = "", ...button }: {
  icon: string;
  label: string;
  className?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`dock-btn dock-btn--small stage-timer__action ${className}`} title={label} aria-label={label} {...button}>
      <Icon name={icon} size={20} />
      <span className="stage-timer__action-label">{label}</span>
    </button>
  );
}

const TEXT_SIZE_LABELS: Record<CountdownTextSize, string> = { get normal() { return uiText("dock.ui.normal", "Normal"); }, get large() { return uiText("dock.ui.large", "Large"); }, get xlarge() { return uiText("dock.ui.extraLarge", "Extra large"); } };

// ── Preview ────────────────────────────────────────────────────────────────

/** Draws the design once, then only swaps what changed each second (a full redraw is slow on old laptops). */
function DesignPreview({ layout, content }: { layout: ThemeLayout; content: ThemeContent }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<ThemeRenderer | null>(null);
  const contentRef = useRef(content);
  contentRef.current = content;

  useEffect(() => {
    const renderer = new ThemeRenderer(hostRef.current!, {
      static: true,
      resolveAsset: (src) => (/^\/?uploads\//.test(src) ? resolveOverlayAssetUrl(src) : src),
    });
    rendererRef.current = renderer;
    return () => { renderer.destroy(); rendererRef.current = null; };
  }, []);

  useEffect(() => {
    rendererRef.current?.setLayout(layout);
    rendererRef.current?.renderStatic(contentRef.current);
  }, [layout]);

  useEffect(() => { rendererRef.current?.updateLive(content); }, [content]);

  return <div ref={hostRef} className="stage-timer__design" />;
}

/** Countdowns made before layer designs: their own font over their own background. */
function ClassicPreview({ cd, seconds }: { cd: CountdownConfig; seconds: number }) {
  const theme = cd.textThemeId ? getTextTheme(cd.textThemeId) : null;
  if (theme) loadTextThemeFont(theme);
  const bg = cd.background;
  const up = !!cd.overtime && !!cd.timeUp && seconds <= 0;
  const over = seconds < 0 || up;
  return (
    <div
      className="stage-timer__classic"
      style={{
        background: bg.type === "gradient" ? `linear-gradient(${bg.gradientAngle}deg, ${bg.gradientStart}, ${bg.gradientEnd})`
          : bg.type === "image" && bg.imageUrl ? `center / cover url("${resolveOverlayAssetUrl(bg.imageUrl)}")`
            : bg.type === "solid" ? bg.color : undefined,
      }}
    >
      {over && <span className={`stage-timer__classic-label${up ? " stage-timer__classic-label--up" : ""}`}>{up ? cd.timeUpLabel : cd.overtimeLabel}</span>}
      <span
        className={`stage-timer__classic-time stage-timer__classic-time--${cd.textSize ?? "normal"}${over ? " stage-timer__classic-time--over" : ""}${up ? " stage-timer__classic-time--up" : ""}`}
        style={theme ? { fontFamily: theme.fontFamily, fontWeight: theme.fontWeight, textShadow: theme.timerShadow } : undefined}
      >
        {formatTimer(seconds)}
      </span>
    </div>
  );
}

/** An uploaded design. Its movement is already over here, which costs a weak laptop nothing. */
function UploadedPreview({ cd, design, seconds, paused }: { cd: CountdownConfig; design: NonNullable<CountdownConfig["design"]>; seconds: number; paused: boolean }) {
  const { overtime, timeUp, timeUpLabel, overtimeLabel, warnYellowSeconds = 0, warnRedSeconds = 0, timer: { durationSeconds } } = cd;
  const message = useMemo(() => ({
    ...designMessage(design.words, {
      seconds, duration: durationSeconds, warning: warnYellowSeconds, danger: warnRedSeconds, paused,
      timeUp: Boolean(overtime && timeUp), overLabel: (timeUp ? timeUpLabel : overtimeLabel) ?? "",
    }),
    still: true,
  }), [design, seconds, paused, durationSeconds, warnYellowSeconds, warnRedSeconds, overtime, timeUp, timeUpLabel, overtimeLabel]);
  return <DesignPicture page={design.page} message={message} />;
}

function TimerPreview({ cd, seconds, paused }: { cd: CountdownConfig; seconds: number; paused: boolean }) {
  const content = useMemo(() => buildCountdownContent({
    kind: "countdown",
    value: seconds,
    durationSeconds: cd.timer.durationSeconds,
    warnYellowSeconds: cd.warnYellowSeconds ?? 0,
    warnRedSeconds: cd.warnRedSeconds ?? 0,
    title: cd.text.title,
    subtitle: cd.text.subtitle,
    name: cd.text.title,
    paused,
  }), [seconds, paused, cd.timer.durationSeconds, cd.warnYellowSeconds, cd.warnRedSeconds, cd.text.title, cd.text.subtitle]);
  if (cd.design) return <UploadedPreview cd={cd} design={cd.design} seconds={seconds} paused={paused} />;
  if (!isLayoutDesign(cd)) return <ClassicPreview cd={cd} seconds={seconds} />;
  const sized = layoutAtTextSize(cd.layout, cd.textSize);
  return <DesignPreview layout={cd.overtime && cd.timeUp && seconds <= 0 ? timeUpLayout(sized, cd.timeUpLabel) : seconds < 0 ? overtimeLayout(sized, cd.overtimeLabel) : sized} content={content} />;
}

// ── Three-dot menu ─────────────────────────────────────────────────────────

interface MenuItem {
  id: string;
  label: string;
  icon: string;
  onClick: () => void;
  /** Asks a second time in place before it runs. */
  confirm?: string;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
}

function TimerMenu({ items }: { items: MenuItem[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) { setAsking(null); return; }
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  // An armed delete must not sit there waiting for an unrelated tap.
  useEffect(() => {
    if (!asking) return;
    const id = window.setTimeout(() => setAsking(null), 4000);
    return () => window.clearTimeout(id);
  }, [asking]);

  return (
    <div ref={ref} className="stage-timer__menu">
      <button type="button" className="stage-timer__icon-btn" aria-haspopup="menu" aria-expanded={open} aria-label={t("common.actions", "Actions")} title={t("common.actions", "Actions")} onClick={() => setOpen(!open)}>
        <Icon name="more_horiz" size={18} />
      </button>
      {open && (
        <div className="stage-timer__menu-list" role="menu">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className={`stage-timer__menu-item${item.danger ? " stage-timer__menu-item--danger" : ""}`}
              disabled={item.disabled}
              title={item.disabled ? item.hint : undefined}
              onClick={() => {
                if (item.confirm && asking !== item.id) { setAsking(item.id); return; }
                setOpen(false);
                item.onClick();
              }}
            >
              <Icon name={item.icon} size={14} />
              <span>{asking === item.id ? item.confirm : item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Time, edited in place ──────────────────────────────────────────────────

/** The time with a pen beside it; the pen turns it into a field with Save and Cancel. */
function TimeEdit({ value, onSave }: {
  value: string;
  /** False when the text is not a time: the field stays open. */
  onSave: (text: string) => boolean;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const label = t("countdowns.editTime", "Edit countdown time");
  const open = () => { setBad(false); setDraft(value); };
  const close = () => { setDraft(null); setBad(false); };

  if (draft === null) {
    return (
      <>
        <span className="stage-timer__time" onClick={open}>{value}</span>
        <button type="button" className="dock-edit-pen" aria-label={label} title={label} onClick={open}><Icon name="edit" size={18} /></button>
      </>
    );
  }
  return (
    <form className="stage-timer__pen-form" onSubmit={(e) => { e.preventDefault(); if (onSave(draft)) close(); else setBad(true); }}>
      <input
        autoFocus
        type="text"
        className="stage-timer__input stage-timer__input--time"
        value={draft}
        aria-label={label}
        aria-invalid={bad}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => { setDraft(e.target.value); setBad(false); }}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}
      />
      <button type="submit" className="dock-edit-pen" aria-label={t("common.save", "Save")} title={t("common.save", "Save")}><Icon name="check" size={14} /></button>
      <button type="button" className="stage-timer__cancel" aria-label={t("common.cancel", "Cancel")} title={t("common.cancel", "Cancel")} onClick={close}><Icon name="close" size={14} /></button>
      {bad && <p className="stage-timer__error" role="alert">{t("countdowns.badTime", "Type minutes and seconds, like 5:30.")}</p>}
    </form>
  );
}

/** A dropdown with the same coloured arrow as the folds, so it is plain that it opens. */
function PickList(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="stage-timer__pick">
      <select {...props} />
      <Icon name="expand_more" size={20} />
    </span>
  );
}

/** A section that opens in place. Closed, it says what is set inside. */
function Fold({ label, summary, onOpen, children }: { label: string; summary: string; onOpen?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="stage-timer__fold">
      <button type="button" className="stage-timer__fold-head" aria-expanded={open} onClick={() => { if (!open) onOpen?.(); setOpen(!open); }}>
        <Icon name={open ? "expand_less" : "expand_more"} size={20} />
        <span>{label}</span>
        {!open && <span className="stage-timer__fold-value">{summary}</span>}
      </button>
      {open && <div className="stage-timer__fold-body">{children}</div>}
    </div>
  );
}

// ── Title and bottom text ──────────────────────────────────────────────────

/** Saved on Enter or when the field is left, so half-typed words never reach the screen. */
function WordField({ label, value, placeholder, required, long, onSave }: {
  label: string;
  value: string;
  placeholder: string;
  /** Emptying it puts the old text back. */
  required?: boolean;
  /** Several lines: Enter starts a new one. */
  long?: boolean;
  onSave: (text: string) => void;
}) {
  const Input = long ? "textarea" : "input";
  const [draft, setDraft] = useState(value);
  const cancelled = useRef(false);
  useEffect(() => { setDraft(value); }, [value]);
  return (
    <label className="stage-timer__line">
      <span className="stage-timer__label">{label}</span>
      <Input
        {...(long ? { rows: 2 } : { type: "text" })}
        aria-label={label}
        className={`stage-timer__input${long ? " stage-timer__input--long" : ""}`}
        value={draft}
        placeholder={placeholder}
        onChange={(e: { target: { value: string } }) => setDraft(e.target.value)}
        onBlur={(e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
          const next = e.currentTarget.value.trim();
          if (cancelled.current || (required && !next)) { cancelled.current = false; setDraft(value); return; }
          if (next !== value) onSave(next);
        }}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
          if (e.key === "Escape") { e.stopPropagation(); cancelled.current = true; }
          if (e.key === "Escape" || (e.key === "Enter" && !long)) e.currentTarget.blur();
        }}
      />
    </label>
  );
}

/** One fold for the timer's words. Closed, it shows them, so each card can still be told apart. */
function WordsFold({ title, bottomText, onTitle, onBottomText }: {
  title: string;
  /** Null when the design draws no bottom text. */
  bottomText: string | null;
  onTitle: (text: string) => void;
  onBottomText: (text: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Fold
      label={bottomText === null ? t("countdowns.title", "Title") : t("countdowns.titleAndBottomText", "Title and bottom text")}
      summary={[title || t("countdowns.untitled", "Untitled countdown"), bottomText].filter(Boolean).join(" · ")}
    >
      <WordField label={t("countdowns.title", "Title")} value={title} placeholder={t("countdowns.titlePlaceholder", "e.g. Starting soon")} required onSave={onTitle} />
      {bottomText !== null && <WordField label={t("countdowns.bottomText", "Bottom text")} value={bottomText} placeholder={t("countdowns.bottomTextPlaceholder", "e.g. Until we begin")} onSave={onBottomText} />}
    </Fold>
  );
}

// ── Auto Scene Switch ──────────────────────────────────────────────────────

function AutoSceneSwitch({ obs, scenes, unavailable, onChange }: {
  obs: OBSSettings;
  scenes: string[];
  unavailable: boolean;
  onChange: (patch: Partial<OBSSettings>) => void;
}) {
  const { t } = useTranslation();
  const on = !unavailable && !!obs.autoSwitchEnabled;
  const at = obs.autoSwitchAtSeconds ?? 0;
  const chosen = obs.autoSwitchScene ?? "";
  return (
    <div className="stage-timer__switch">
      <span className="stage-timer__label">{t("countdowns.autoSceneSwitch", "Auto Scene Switch")}</span>
      {unavailable ? (
        <p className="stage-timer__hint">{t("countdowns.autoSwitchObsOnly", "This needs the Dock to control OBS. With the presentation link (OBS or vMix), switch scenes yourself.")}</p>
      ) : (
        <>
          <label className="stage-timer__check">
            <input type="checkbox" checked={on} onChange={(e) => onChange({ autoSwitchEnabled: e.target.checked })} />
            <span>{t("countdowns.autoSwitchOn", "Switch OBS to another scene when the timer reaches a set time")}</span>
          </label>
          {on && (
            <div className="stage-timer__fields">
              <label>
                <span>{t("countdowns.targetScene", "Switch to scene")}</span>
                <PickList value={chosen} onChange={(e) => onChange({ autoSwitchScene: e.target.value })}>
                  <option value="">{t("countdowns.selectScene", "Select scene...")}</option>
                  {chosen && !scenes.includes(chosen) && <option value={chosen}>{chosen}</option>}
                  {scenes.map((s) => <option key={s} value={s}>{s}</option>)}
                </PickList>
              </label>
              <label>
                <span>{t("countdowns.switchSecondsLeft", "Seconds left (0 = at 00:00)")}</span>
                <input type="number" min={0} step={1} value={at} onChange={(e) => onChange({ autoSwitchAtSeconds: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
              </label>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── One timer ──────────────────────────────────────────────────────────────

/** What happens at 00:00. */
export type RunOut = "stop" | "overtime" | "time-up";

export interface StageTimerActions {
  onAdjust: (id: string, delta: number) => void;
  /** The time typed on the card: the length, or the time left when it is on screen. */
  onTime: (id: string, seconds: number) => void;
  onTitle: (id: string, title: string) => void;
  onBottomText: (id: string, text: string) => void;
  onDesignWord: (id: string, key: string, text: string) => void;
  onRunOut: (id: string, runOut: RunOut) => void;
  /** The words shown with "Time up". */
  onTimeUpLabel: (id: string, text: string) => void;
  onTextSize: (id: string, size: CountdownTextSize) => void;
  onStart: (id: string) => void;
  onPause: (id: string) => void;
  onReset: (id: string) => void;
  onRemove: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  /** A locked design was pressed. */
  onUnlock: () => void;
  onOpenAutoSwitch: () => void;
  onAutoSwitch: (id: string, patch: Partial<OBSSettings>) => void;
}

interface CardProps {
  cd: CountdownConfig;
  phase: StageTimerPhase;
  /** Seconds left; below zero in overtime. The full time when it is not on screen. */
  remaining: number;
  busy: boolean;
  scenes: string[];
  autoSwitchUnavailable: boolean;
  actions: StageTimerActions;
}

const STEPS = [
  { delta: -60, text: "-1m", key: "minusOneMinute", get label() { return uiText("dock.ui.1Minute", "-1 minute"); } },
  { delta: -10, text: "-10s", key: "minusTenSeconds", get label() { return uiText("dock.ui.10Seconds", "-10 seconds"); } },
  { delta: 10, text: "+10s", key: "plusTenSeconds", get label() { return uiText("dock.ui.10Seconds2", "+10 seconds"); } },
  { delta: 60, text: "+1m", key: "plusOneMinute", get label() { return uiText("dock.ui.1Minute2", "+1 minute"); } },
];

/** Memoised: only the timer on screen is drawn again each second. */
const TimerCard = memo(function TimerCard({ cd, phase, remaining, busy, scenes, autoSwitchUnavailable, actions }: CardProps) {
  const { t } = useTranslation();
  const id = cd.id;
  const live = phase !== "idle";
  const running = phase === "running" || phase === "overtime";
  const duration = cd.timer.durationSeconds;
  const switches = !autoSwitchUnavailable && cd.obs.autoSwitchEnabled && cd.obs.autoSwitchScene;
  const takeOffFirst = t("countdowns.takeOffFirst", "Take the timer off screen first");
  const menu: MenuItem[] = [
    ...(cd.design ? [] : [{ id: "edit", icon: "tune", label: t("countdowns.editCountdownSettings", "Edit countdown settings"), disabled: live, hint: takeOffFirst, onClick: () => actions.onEdit(id) }]),
    // The built-ins are rebuilt on every open, so deleting one would only make it come back.
    ...(id.startsWith("hardcoded-") ? [] : [{
      id: "delete", icon: "delete", danger: true, disabled: live, hint: takeOffFirst,
      label: t("common.delete", "Delete"), confirm: t("countdowns.deleteConfirm", "Tap again to delete"),
      onClick: () => actions.onDelete(id),
    }]),
  ];

  return (
    <article className={`stage-timer__card${live ? " stage-timer__card--live" : ""}`} data-timer-id={id}>
      <div className="stage-timer__preview"><TimerPreview cd={cd} seconds={remaining} paused={!running} /></div>

      {cd.design ? (
        <Fold label={cd.title} summary={cd.design.fields.map((field) => cd.design!.words[field.key]).filter(Boolean).join(" · ")}>
          {cd.design.fields.map((field) => (
            <WordField key={field.key} label={field.label} value={cd.design!.words[field.key] ?? ""} placeholder={field.sample} long={field.long} onSave={(text) => actions.onDesignWord(id, field.key, text)} />
          ))}
        </Fold>
      ) : <WordsFold title={cd.title} bottomText={bottomTextOf(cd)} onTitle={(text) => actions.onTitle(id, text)} onBottomText={(text) => actions.onBottomText(id, text)} />}

      <label className="stage-timer__line">
        <span className="stage-timer__label">{t("countdowns.whenDone", "When time runs out")}</span>
        <PickList value={!cd.overtime ? "stop" : cd.timeUp ? "time-up" : "overtime"} onChange={(e) => actions.onRunOut(id, e.target.value as RunOut)}>
          <option value="stop">{t("countdowns.stopAtZero", "Stop at 00:00")}</option>
          <option value="overtime">{t("countdowns.countOvertime", "Count overtime")}</option>
          <option value="time-up">{t("countdowns.timeUp", "Time up")}</option>
        </PickList>
      </label>
      {cd.overtime && cd.timeUp && (
        <WordField label={t("countdowns.timeUpText", "Time up text")} value={cd.timeUpLabel ?? ""} placeholder={t("dock.ui.timesUp", "TIME'S UP")} required onSave={(text) => actions.onTimeUpLabel(id, text)} />
      )}

      <div className="stage-timer__clock" role="timer">
        <TimeEdit
          value={formatTimer(remaining)}
          onSave={(text) => {
            const next = parseTimer(text);
            if (next == null) return false;
            if (next !== remaining) actions.onTime(id, next);
            return true;
          }}
        />
        <span className="stage-timer__state">
          {phase === "paused" && <span className="stage-timer__length">{t("countdowns.phase.paused", "Paused")}</span>}
          {phase === "finished" && <span className="stage-timer__length">{t("countdowns.phase.finished", "Time is up")}</span>}
          {switches && <span className="stage-timer__badge">{t("countdowns.switchAtShort", "Switch @ {{time}}", { time: formatTimer(cd.obs.autoSwitchAtSeconds ?? 0) })}</span>}
          {live
            ? <span className="stage-timer__badge stage-timer__badge--live">{t("common.live", "Live")}</span>
            : <span className="stage-timer__length">{Math.round((duration / 60) * 10) / 10}min</span>}
          {menu.length > 0 && <TimerMenu items={menu} />}
        </span>
      </div>

      <div className="stage-timer__buttons">
        {STEPS.map((step) => (
          <button
            key={step.delta}
            type="button"
            className="dock-btn dock-btn--small"
            disabled={duration + step.delta < 1 || duration + step.delta > MAX_DURATION_SECONDS}
            title={t(`countdowns.${step.key}`, step.label)}
            aria-label={t(`countdowns.${step.key}`, step.label)}
            onClick={() => actions.onAdjust(id, step.delta)}
          >
            {step.text}
          </button>
        ))}
      </div>

      <div className="stage-timer__buttons stage-timer__buttons--actions">
        {!live ? (
          <button type="button" className="dock-btn dock-btn--success stage-timer__go" disabled={busy} onClick={() => actions.onStart(id)}><Icon name="play_arrow" size={20} /> {t("countdowns.pushAndStart", "Push & Start")}</button>
        ) : (
          <>
            <ActionButton
              icon={running ? "pause" : "play_arrow"}
              label={running ? t("countdowns.pause", "Pause")
                : phase === "paused" ? t("countdowns.resume", "Resume")
                  : phase === "finished" ? t("countdowns.startAgain", "Start again")
                    : t("common.start", "Start")}
              className={running ? "" : "dock-btn--success"}
              disabled={busy}
              onClick={() => (running ? actions.onPause : actions.onStart)(id)}
            />
            <ActionButton icon="restart_alt" label={t("countdowns.reset", "Reset")} disabled={phase === "ready"} onClick={() => actions.onReset(id)} />
            <ActionButton icon="stop" label={t("countdowns.stopAndRemove", "Stop & Remove")} className="stage-timer__remove" onClick={() => actions.onRemove(id)} />
          </>
        )}
      </div>

      <Fold
        label={t("countdowns.advanced", "Advanced")}
        summary={cd.design ? t("countdowns.autoSceneSwitch", "Auto Scene Switch") : t("countdowns.advancedSummary", "Text size, Auto Scene Switch")}
        onOpen={actions.onOpenAutoSwitch}
      >
        {!cd.design && <div className="stage-timer__line">
          <span className="stage-timer__label">{t("countdowns.textSize", "Text size")}</span>
          <div className="stage-timer__sizes" role="group" aria-label={t("countdowns.textSize", "Text size")}>
            {COUNTDOWN_TEXT_SIZES.map((size) => {
              const active = (cd.textSize ?? "normal") === size;
              return (
                <button key={size} type="button" aria-pressed={active} className={`stage-timer__size${active ? " stage-timer__size--on" : ""}`} onClick={() => { if (!active) actions.onTextSize(id, size); }}>
                  {t(`countdowns.textSizes.${size}`, TEXT_SIZE_LABELS[size])}
                </button>
              );
            })}
          </div>
        </div>}
        <AutoSceneSwitch obs={cd.obs} scenes={scenes} unavailable={autoSwitchUnavailable} onChange={(patch) => actions.onAutoSwitch(id, patch)} />
      </Fold>
    </article>
  );
});

/** A design the plan does not include: its look and name, and the way to unlock it. */
const LockedCard = memo(function LockedCard({ cd, actions }: { cd: CountdownConfig; actions: StageTimerActions }) {
  const { t } = useTranslation();
  const name = cd.title || t("countdowns.untitled", "Untitled countdown");
  return (
    <article className="stage-timer__card" data-timer-id={cd.id} data-locked="">
      <div className="stage-timer__preview"><TimerPreview cd={cd} seconds={cd.timer.durationSeconds} paused /></div>
      <div className="stage-timer__locked">
        <Icon name="lock" size={14} />
        <span>{name}</span>
        {!cd.id.startsWith("hardcoded-") && (
          <TimerMenu items={[{
            id: "delete", icon: "delete", danger: true,
            label: t("common.delete", "Delete"), confirm: t("countdowns.deleteConfirm", "Tap again to delete"),
            onClick: () => actions.onDelete(cd.id),
          }]} />
        )}
        <button type="button" className="dock-btn dock-btn--small" aria-label={`${t("themes.upgradeToUnlock", "Upgrade to unlock")}: ${name}`} onClick={actions.onUnlock}>
          {t("themes.upgradeToUnlock", "Upgrade to unlock")}
        </button>
      </div>
    </article>
  );
});

// ── The list ───────────────────────────────────────────────────────────────

export interface StageTimerPanelProps {
  timers: CountdownConfig[];
  /** Designs the plan does not include. */
  isLocked: (cd: CountdownConfig) => boolean;
  liveId: string | null;
  /** Of the timer on screen. */
  phase: StageTimerPhase;
  remaining: number;
  busy: boolean;
  error: string;
  scenes: string[];
  autoSwitchUnavailable: boolean;
  untitledCount: number;
  onClearUntitled: () => void;
  /** The Output button (which scenes it goes to). */
  output: ReactNode;
  actions: StageTimerActions;
}

export default function StageTimerPanel(p: StageTimerPanelProps) {
  const { t } = useTranslation();
  const [askClear, setAskClear] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Opened with a timer already on screen: go to its card, not the top of the list. The list grows while it
  // loads, so this holds until someone touches it.
  const touched = useRef(false);
  const touch = () => { touched.current = true; };
  useEffect(() => {
    if (touched.current || !p.liveId) return;
    const card = listRef.current?.querySelector<HTMLElement>(`[data-timer-id="${CSS.escape(p.liveId)}"]`);
    if (card) listRef.current!.scrollTop = card.offsetTop - listRef.current!.offsetTop - 8;
  }, [p.liveId, p.timers.length]);

  return (
    <div className="stage-timer">
      <header className="stage-timer__header">
        <Icon name="timer" size={16} />
        <h2>{t("countdowns.myCountdowns", "My Countdowns")}</h2>
        <span className="stage-timer__length">({p.timers.length})</span>
        {p.untitledCount > 0 && (
          <button
            type="button"
            className={`dock-btn dock-btn--small${askClear ? " dock-btn--danger" : ""}`}
            title={t("countdowns.clearUntitledHint", "Delete every countdown that has no title. Ones that are live are kept.")}
            onBlur={() => setAskClear(false)}
            onClick={() => { if (askClear) p.onClearUntitled(); setAskClear(!askClear); }}
          >
            {askClear
              ? t("countdowns.clearUntitledConfirm", "Delete {{count}}? Click again", { count: p.untitledCount })
              : t("countdowns.clearUntitled", "Remove {{count}} untitled", { count: p.untitledCount })}
          </button>
        )}
        <span className="stage-timer__output">{p.output}</span>
      </header>
      {p.error && <p className="stage-timer__error stage-timer__error--box" role="alert">{p.error}</p>}
      <div ref={listRef} className="stage-timer__list" onWheel={touch} onPointerDown={touch} onKeyDown={touch}>
        {p.timers.map((cd) => {
          const live = cd.id === p.liveId;
          if (p.isLocked(cd)) return <LockedCard key={cd.id} cd={cd} actions={p.actions} />;
          return (
            <TimerCard
              key={cd.id}
              cd={cd}
              phase={live ? p.phase : "idle"}
              remaining={live ? p.remaining : cd.timer.durationSeconds}
              busy={p.busy}
              scenes={p.scenes}
              autoSwitchUnavailable={p.autoSwitchUnavailable}
              actions={p.actions}
            />
          );
        })}
      </div>
    </div>
  );
}
