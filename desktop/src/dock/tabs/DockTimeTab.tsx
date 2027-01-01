import i18n from "../../i18n";
import { uiText } from "../../i18n/uiText";
import { useReportedProblem } from "../../services/activityTracking";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import DockSceneRoutingControl from "../components/DockSceneRoutingControl";
import Icon from "../DockIcon";
import { dockObsClient } from "../dockObsClient";
import { isPresentationLinkTarget, type DockPresentationOutputTarget } from "../dockPresentationTarget";
import { useDockSceneRoute } from "../dockSceneRouting";
import { settleRouteSends } from "../routeSends";
import { useApplySavedRoute } from "../useApplySavedRoute";
import { ensureObsConnected } from "../obsConnectionGuard";
import { readNativeDockSetting, writeNativeDockSetting } from "../../services/localDockSettings";
import DockCountdownsTab from "./DockCountdownsTab";
import { CLOCK_TEMPLATES, isSvgClockTheme, renderClockScene } from "../clockFaces";
import { showUpgradeModal } from "../dockEntitlement";
import { trackOutputShown } from "../../services/tracking";
import { isClockDesignLocked, lockedTimeDesignMessage } from "../../countdowns/timeLocks";
import {
  DOCK_TIME_LOWER_THIRD_SOURCE_NAME,
  DOCK_TIME_SOURCE_NAME,
  clockNow,
  getDockTimeSourceName,
  offsetForSetTime,
  sanitizeClockOffset,
  type DockClockOverlayState,
  type DockClockSize,
  type DockClockTheme,
  isClockSize,
  type DockTimeDisplayMode,
  type DockTimeOverlayData,
  type DockTimePlacement,
  type DockTimeTool,
  type DockTimerOverlayState,
} from "../timeOverlay";
import { DOCK_PRESENTATION_SCENE_NAME } from "./dockCountdownScene";

type TimeSubTab = "countdown" | "clock";

interface TimerSettings extends DockTimerOverlayState {
  label: string;
  mode: DockTimeDisplayMode;
  placement: DockTimePlacement;
}

interface ClockSettings extends DockClockOverlayState {
  label: string;
  mode: DockTimeDisplayMode;
  placement: DockTimePlacement;
}

interface TimeSettings {
  timer: TimerSettings;
  /** The clock that was last pushed (also read by Studio). */
  clock: ClockSettings;
  /** Each clock card's own settings, by theme id; the mode comes from the Full screen / Lower third tab. */
  cards?: Record<string, ClockSettings>;
  /** The single lower-third clock card (text only). */
  lowerThird?: ClockSettings;
}

interface TimeOutputTarget {
  sceneName: string;
  sourceName: string;
  mode: DockTimeDisplayMode;
}

const TIME_SETTINGS_KEY = "dock-time-tools-v1";

const DEFAULT_TIMER_SETTINGS: TimerSettings = {
  label: "",
  mode: "lower-third",
  placement: "left",
  elapsedSeconds: 0,
  startedAt: null,
  running: false,
};

const DEFAULT_CLOCK_SETTINGS: ClockSettings = {
  label: "",
  mode: "lower-third",
  placement: "bottom-right",
  theme: "digital-modern",
  color: "#ffffff",
  transparentBg: true,
  hour12: true,
  showSeconds: true,
  showDate: false,
};

function sanitizeCssColor(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().slice(0, 80);
  if (!trimmed) return undefined;
  if (/[;{}<>]/.test(trimmed)) return undefined;
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)) return trimmed;
  if (/^rgba?\(\s*(?:\d{1,3}\s*,\s*){2}\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(trimmed)) return trimmed;
  if (/^hsla?\(\s*\d{1,3}(?:deg)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(trimmed)) return trimmed;
  return undefined;
}

function colorInputValue(value: unknown, fallback: string = "#ffffff"): string {
  const color = sanitizeCssColor(value);
  if (!color) return fallback;
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (!hex) return fallback;
  if (hex.length === 3) {
    return `#${hex.split("").map((char) => char + char).join("")}`.toLowerCase();
  }
  return `#${hex}`.toLowerCase();
}

interface ClockThemeOption {
  id: DockClockTheme;
  name: string;
  icon: string;
  desc: string;
}

const CLOCK_THEMES: ClockThemeOption[] = [
  { id: "digital-modern", get name() { return i18n.t("ui.modernDigital2"); }, icon: "schedule", get desc() { return uiText("dock.ui.cleanBroadcastStyle", "Clean broadcast style"); } },
  { id: "analog-wall", get name() { return i18n.t("ui.wallClock2"); }, icon: "watch_later", get desc() { return i18n.t("ui.svgAnalogDial"); } },
  { id: "broadcast-pill", get name() { return i18n.t("ui.streamPill2"); }, icon: "radio_button_checked", get desc() { return uiText("dock.ui.compactRoundedCapsule", "Compact rounded capsule"); } },
  { id: "neon", get name() { return i18n.t("ui.neonLed"); }, icon: "wb_incandescent", get desc() { return uiText("dock.ui.glowingCyberDisplay", "Glowing cyber display"); } },
  { id: "elegant", get name() { return i18n.t("ui.elegantGold2"); }, icon: "auto_awesome", get desc() { return uiText("dock.ui.liturgicalSerifLayout", "Liturgical serif layout"); } },
  ...CLOCK_TEMPLATES.map((template) => ({
    id: template.id,
    name: template.name,
    icon: template.kind === "analog" ? "watch_later" : "schedule",
    desc: template.kind === "analog" ? uiText("dock.ui.analogClockTemplate", "Analog clock template") : uiText("dock.ui.digitalClockTemplate", "Digital clock template"),
  })),
];

/** The original five styles, offered as quick picks under the drawn templates. */
const SIMPLE_CLOCK_THEMES = CLOCK_THEMES.filter((theme) => !isSvgClockTheme(theme.id));

const CLOCK_COLOR_PRESETS = [
  { get label() { return uiText("dock.ui.white", "White"); }, value: "#ffffff" },
  { get label() { return uiText("dock.ui.warmGold", "Warm Gold"); }, value: "#fbbf24" },
  { get label() { return uiText("dock.ui.amberOrange", "Amber / Orange"); }, value: "#f97316" },
  { get label() { return uiText("dock.ui.cyan", "Cyan"); }, value: "#38bdf8" },
  { get label() { return uiText("dock.ui.emerald", "Emerald"); }, value: "#34d399" },
  { get label() { return uiText("dock.ui.rose", "Rose"); }, value: "#f43f5e" },
];

const PLACEMENT_OPTIONS: Array<{ id: DockTimePlacement; label: string; icon: string }> = [
  { id: "top-left", get label() { return uiText("dock.ui.topLeft", "Top Left"); }, icon: "north_west" },
  { id: "top-right", get label() { return uiText("dock.ui.topRight", "Top Right"); }, icon: "north_east" },
  { id: "bottom-left", get label() { return uiText("dock.ui.bottomLeft", "Bottom Left"); }, icon: "south_west" },
  { id: "bottom-right", get label() { return uiText("dock.ui.bottomRight", "Bottom Right"); }, icon: "south_east" },
];

function isDisplayMode(value: unknown): value is DockTimeDisplayMode {
  return value === "fullscreen" || value === "lower-third";
}

function isPlacement(value: unknown): value is DockTimePlacement {
  return (
    value === "left" ||
    value === "right" ||
    value === "top-left" ||
    value === "top-right" ||
    value === "bottom-left" ||
    value === "bottom-right" ||
    value === "center"
  );
}

function isClockTheme(value: unknown): value is DockClockTheme {
  return (
    value === "digital-modern" ||
    value === "analog-wall" ||
    value === "broadcast-pill" ||
    value === "neon" ||
    value === "elegant" ||
    isSvgClockTheme(value)
  );
}

function getStoredTimer(value: unknown): TimerSettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_TIMER_SETTINGS };
  const raw = value as Partial<TimerSettings>;
  return {
    label: typeof raw.label === "string" ? raw.label.slice(0, 80) : "",
    mode: isDisplayMode(raw.mode) ? raw.mode : DEFAULT_TIMER_SETTINGS.mode,
    placement: isPlacement(raw.placement) ? raw.placement : DEFAULT_TIMER_SETTINGS.placement,
    elapsedSeconds: Math.max(0, Math.floor(Number(raw.elapsedSeconds) || 0)),
    startedAt: typeof raw.startedAt === "number" && Number.isFinite(raw.startedAt) ? raw.startedAt : null,
    running: raw.running === true,
  };
}

function getStoredClock(value: unknown): ClockSettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_CLOCK_SETTINGS };
  const raw = value as Partial<ClockSettings>;
  const rawLabel = typeof raw.label === "string" ? raw.label.slice(0, 80) : "";
  const label = rawLabel.trim() === "Current time" ? "" : rawLabel;
  const color = sanitizeCssColor(raw.color) ?? DEFAULT_CLOCK_SETTINGS.color;
  const backgroundColor = sanitizeCssColor(raw.backgroundColor);
  return {
    label,
    mode: isDisplayMode(raw.mode) ? raw.mode : DEFAULT_CLOCK_SETTINGS.mode,
    placement: isPlacement(raw.placement) ? raw.placement : DEFAULT_CLOCK_SETTINGS.placement,
    theme: isClockTheme(raw.theme) ? raw.theme : DEFAULT_CLOCK_SETTINGS.theme,
    color,
    transparentBg: raw.transparentBg !== false,
    hour12: raw.hour12 !== false,
    showSeconds: raw.showSeconds !== false,
    showDate: raw.showDate === true,
    offsetMs: sanitizeClockOffset(raw.offsetMs),
    ...(isClockSize(raw.size) ? { size: raw.size } : {}),
    ...(backgroundColor ? { backgroundColor } : {}),
  };
}

function getStoredCards(value: unknown): Record<string, ClockSettings> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, ClockSettings> = {};
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isClockTheme(id)) continue;
    out[id] = { ...getStoredClock(raw), theme: id };
  }
  return out;
}

function loadTimeSettings(): TimeSettings {
  try {
    const raw = readNativeDockSetting<unknown>(TIME_SETTINGS_KEY);
    if (!raw || typeof raw !== "object") {
      return { timer: { ...DEFAULT_TIMER_SETTINGS }, clock: { ...DEFAULT_CLOCK_SETTINGS } };
    }
    const value = raw as { timer?: unknown; clock?: unknown; cards?: unknown; lowerThird?: unknown };
    const lowerThird = value.lowerThird ? getStoredClock(value.lowerThird) : undefined;
    return {
      timer: getStoredTimer(value.timer),
      clock: getStoredClock(value.clock),
      cards: getStoredCards(value.cards),
      ...(lowerThird ? { lowerThird } : {}),
    };
  } catch {
    return { timer: { ...DEFAULT_TIMER_SETTINGS }, clock: { ...DEFAULT_CLOCK_SETTINGS } };
  }
}

function formatClock(now: number, clock: ClockSettings): string {
  const options: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
    hour12: clock.hour12,
  };
  if (clock.showSeconds) options.second = "2-digit";
  return new Intl.DateTimeFormat(undefined, options).format(new Date(now));
}

function formatClockDate(now: number): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(now));
}

function AnalogClockFace({ now }: { now: number }) {
  const date = new Date(now);
  const ms = date.getMilliseconds();
  const sec = date.getSeconds() + ms / 1000;
  const min = date.getMinutes() + sec / 60;
  const hr = (date.getHours() % 12) + min / 60;

  const secDeg = sec * 6;
  const minDeg = min * 6;
  const hrDeg = hr * 30;

  return (
    <div className="dock-time-analog-wrap" aria-hidden="true">
      <svg className="dock-time-analog-dial" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" fill="rgba(15, 23, 42, 0.75)" stroke="#cbd5e1" strokeWidth="2" />
        <g stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round">
          <line x1="50" y1="8" x2="50" y2="14" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="92" y1="50" x2="86" y2="50" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="50" y1="92" x2="50" y2="86" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="8" y1="50" x2="14" y2="50" stroke="#f8fafc" strokeWidth="2.5" />
          <line x1="71" y1="13.5" x2="68" y2="18.7" />
          <line x1="86.5" y1="29" x2="81.3" y2="32" />
          <line x1="86.5" y1="71" x2="81.3" y2="68" />
          <line x1="71" y1="86.5" x2="68" y2="81.3" />
          <line x1="29" y1="86.5" x2="32" y2="81.3" />
          <line x1="13.5" y1="71" x2="18.7" y2="68" />
          <line x1="13.5" y1="29" x2="18.7" y2="32" />
          <line x1="29" y1="13.5" x2="32" y2="18.7" />
        </g>
        <line x1="50" y1="50" x2="50" y2="26" stroke="#f8fafc" strokeWidth="3.5" strokeLinecap="round" transform={`rotate(${hrDeg.toFixed(1)} 50 50)`} />
        <line x1="50" y1="50" x2="50" y2="16" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" transform={`rotate(${minDeg.toFixed(1)} 50 50)`} />
        <line x1="50" y1="58" x2="50" y2="12" stroke="#ea580c" strokeWidth="1.2" strokeLinecap="round" transform={`rotate(${secDeg.toFixed(1)} 50 50)`} />
        <circle cx="50" cy="50" r="3" fill="#ea580c" />
      </svg>
    </div>
  );
}

function TimePreview({
  mode,
  size = "md",
  placement,
  theme = "digital-modern",
  color = "#ffffff",
  transparent = true,
  backgroundColor,
  label,
  value,
  date,
  now,
}: {
  mode: DockTimeDisplayMode;
  size?: DockClockSize;
  placement: DockTimePlacement;
  theme?: DockClockTheme;
  color?: string;
  transparent?: boolean;
  backgroundColor?: string;
  label: string;
  value: string;
  date?: string;
  now: number;
}) {
  const { t } = useTranslation();
  const normPlacement = placement === "left" ? "bottom-left" : placement === "right" ? "bottom-right" : placement;
  const cleanLabel = label.trim();
  // Fullscreen simple-theme cards stay backdrop-free (see .dock-time-preview--fullscreen in dock.css);
  // only the lower-third card gets a solid fill to override.
  const cardStyle = mode === "lower-third" && !transparent && backgroundColor ? { background: backgroundColor } : undefined;

  return (
    <div
      className={`dock-time-preview dock-time-preview--${mode} dock-time-preview--size-${size} dock-time-preview--${normPlacement} dock-time-preview--theme-${theme}${transparent ? " dock-time-preview--transparent" : ""}`}
      aria-label={t("dock.ui.clockPreview", "Clock preview")}
    >
      <div className="dock-time-preview__card" style={cardStyle}>
        {theme === "analog-wall" && <AnalogClockFace now={now} />}
        <div className="dock-time-preview__content">
          {cleanLabel ? <span className="dock-time-preview__label">{cleanLabel}</span> : null}
          <strong className="dock-time-preview__value" style={{ color: color || undefined }}>
            {theme === "broadcast-pill" && <span className="dock-time-pill-dot" aria-hidden="true" />}
            {value}
          </strong>
          {date ? <span className="dock-time-preview__date">{date}</span> : null}
        </div>
      </div>
    </div>
  );
}

function ClockColorControl({
  value,
  onChange,
  themeValue,
  onThemeChange,
}: {
  value?: string;
  onChange: (color: string) => void;
  themeValue?: DockClockTheme;
  onThemeChange?: (theme: DockClockTheme) => void;
}) {
  const { t } = useTranslation();
  const currentColor = sanitizeCssColor(value) ?? "#ffffff";
  const hexInput = colorInputValue(currentColor, "#ffffff");
  const activeTheme = CLOCK_THEMES.find((theme) => theme.id === themeValue);

  return (
    <div className="dock-time-field">
      <div className="dock-time-field__header">
        <label htmlFor="dock-clock-color-input" className="dock-time-field__label">
          {t("dock.ui.timeColor", "Time Color")}
        </label>
        <span className="dock-time-field__hint">{hexInput.toUpperCase()}</span>
      </div>

      <div className="dock-time-color-row">
        {/* Color picker box */}
        <input
          id="dock-clock-color-input"
          type="color"
          className="dock-time-color-input"
          value={hexInput}
          onChange={(e) => onChange(e.target.value)}
          title={t("dock.ui.pickCustomClockColor", "Pick custom clock color")}
          aria-label={t("dock.ui.pickCustomClockColor", "Pick custom clock color")}
        />

        {/* Quick swatch button */}
        <button
          type="button"
          className="dock-time-color-swatch-btn"
          onClick={() => {
            const input = document.getElementById("dock-clock-color-input") as HTMLInputElement | null;
            input?.click();
          }}
          title={t("dock.ui.clickToCustomizeTimeColor", "Click to customize time color")}
        >
          <span className="dock-time-color-dot" style={{ backgroundColor: currentColor }} />
          <span>{hexInput.toUpperCase()}</span>
        </button>

        {/* Reset to white */}
        {hexInput.toLowerCase() !== "#ffffff" && (
          <button
            type="button"
            className="dock-btn dock-btn--sm"
            onClick={() => onChange("#ffffff")}
            title={t("dock.ui.resetColorToWhite", "Reset color to White")}
            style={{ padding: "0 8px", fontSize: 10 }}
          >
            {t("dock.ui.reset", "Reset")}
          </button>
        )}
      </div>

      {/* Preset Swatches */}
      <div className="dock-time-color-presets" role="radiogroup" aria-label={t("dock.ui.colorPresets", "Color presets")}>
        {CLOCK_COLOR_PRESETS.map((preset) => {
          const isSelected = hexInput.toLowerCase() === preset.value.toLowerCase();
          return (
            <button
              key={preset.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={`dock-time-preset-dot${isSelected ? " dock-time-preset-dot--active" : ""}`}
              style={{ backgroundColor: preset.value }}
              onClick={() => onChange(preset.value)}
              title={preset.label}
            />
          );
        })}
      </div>

      {/* Hidden theme select preserving compatibility & automated tests */}
      <select
        id="dock-clock-theme-select"
        className="dock-time-select"
        value={themeValue ?? "digital-modern"}
        onChange={(e) => onThemeChange?.(e.target.value as DockClockTheme)}
        style={{ display: "none" }}
        aria-hidden="true"
        tabIndex={-1}
      >
        {CLOCK_THEMES.map((theme) => (
          <option key={theme.id} value={theme.id}>
            {theme.name}
          </option>
        ))}
      </select>
      <span style={{ display: "none" }}>{activeTheme?.desc}</span>
    </div>
  );
}

function BackgroundColorControl({
  value,
  onChange,
  fallback,
}: {
  value?: string;
  onChange: (color: string | undefined) => void;
  /** The theme's own built-in solid-background colour, shown until the operator picks one. */
  fallback: string;
}) {
  const { t } = useTranslation();
  const currentColor = sanitizeCssColor(value) ?? fallback;
  const hexInput = colorInputValue(currentColor, fallback);

  return (
    <div className="dock-time-field">
      <div className="dock-time-field__header">
        <label htmlFor="dock-clock-bg-color-input" className="dock-time-field__label">
          {t("dock.ui.backgroundColor", "Background Color")}
        </label>
        <span className="dock-time-field__hint">{hexInput.toUpperCase()}</span>
      </div>

      <div className="dock-time-color-row">
        <input
          id="dock-clock-bg-color-input"
          type="color"
          className="dock-time-color-input"
          value={hexInput}
          onChange={(e) => onChange(e.target.value)}
          title={t("dock.ui.pickCustomBackgroundColor", "Pick custom background color")}
          aria-label={t("dock.ui.pickCustomBackgroundColor", "Pick custom background color")}
        />

        <button
          type="button"
          className="dock-time-color-swatch-btn"
          onClick={() => {
            const input = document.getElementById("dock-clock-bg-color-input") as HTMLInputElement | null;
            input?.click();
          }}
          title={t("dock.ui.clickToCustomizeBackgroundColor", "Click to customize background color")}
        >
          <span className="dock-time-color-dot" style={{ backgroundColor: currentColor }} />
          <span>{hexInput.toUpperCase()}</span>
        </button>

        {sanitizeCssColor(value) && (
          <button
            type="button"
            className="dock-btn dock-btn--sm"
            onClick={() => onChange(undefined)}
            title={t("dock.ui.resetToTheThemesDefaultBackground", "Reset to the theme's default background")}
            style={{ padding: "0 8px", fontSize: 10 }}
          >
            {t("dock.ui.reset", "Reset")}
          </button>
        )}
      </div>
    </div>
  );
}

/** The lower-third clock is plain text: no dial, no style choice. */
const LOWER_THIRD_STYLE: ClockThemeOption = { ...CLOCK_THEMES.find((theme) => theme.id === "digital-modern")!, get name() { return i18n.t("ui.lowerThirdClock"); } };

/** All clock designs as cards: the drawn templates first, then the original five styles. */
const CLOCK_CARD_THEMES: ClockThemeOption[] = [
  ...CLOCK_THEMES.filter((theme) => isSvgClockTheme(theme.id)),
  ...SIMPLE_CLOCK_THEMES,
];

function toTimeInputValue(ms: number): string {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
}

/** One clock design as a card, like the countdown cards: live preview, its time, Push. */
function ClockCard({
  option,
  clock,
  now,
  isLive,
  sending,
  disabled,
  expanded,
  onToggleOptions,
  onChange,
  onPush,
  onBlank,
  singleCard,
  onUnlock,
}: {
  option: ClockThemeOption;
  clock: ClockSettings;
  now: number;
  isLive: boolean;
  sending: boolean;
  disabled: boolean;
  expanded: boolean;
  onToggleOptions: () => void;
  onChange: (patch: Partial<ClockSettings>) => void;
  onPush: () => void;
  onBlank: () => void;
  /** The lower-third card: options always open and the buttons at the very bottom. */
  singleCard?: boolean;
  /** Set when the plan locks this design: the card only offers the upgrade. */
  onUnlock?: () => void;
}) {
  const { t } = useTranslation();
  const [editingTime, setEditingTime] = useState(false);
  const [draftTime, setDraftTime] = useState("");
  const shown = clockNow(clock, now);
  const second = Math.floor(shown / 1000);
  const timeText = formatClock(shown, clock);
  const dateText = clock.showDate ? formatClockDate(shown) : "";
  const isSetTime = sanitizeClockOffset(clock.offsetMs) !== 0;
  const drawn = isSvgClockTheme(option.id);

  const svg = useMemo(() => drawn ? renderClockScene({
    theme: option.id as Parameters<typeof renderClockScene>[0]["theme"],
    mode: clock.mode,
    placement: clock.placement,
    label: clock.label,
    color: clock.color,
    transparent: clock.transparentBg !== false,
    backgroundColor: clock.backgroundColor,
    hour12: clock.hour12,
    showSeconds: clock.showSeconds,
    showDate: clock.showDate,
    now: second * 1000,
    zoomToCard: true,
  }) : "", [drawn, option.id, clock, second]);

  const [prefilledTime, setPrefilledTime] = useState("");
  const startEdit = () => {
    const value = toTimeInputValue(shown);
    setDraftTime(value);
    setPrefilledTime(value);
    setEditingTime(true);
  };
  const saveSetTime = () => {
    // Saving the time exactly as it was filled in changes nothing (no tiny drift from the seconds that passed).
    if (draftTime === prefilledTime) { setEditingTime(false); return; }
    const offset = offsetForSetTime(draftTime);
    if (offset == null) return;
    onChange({ offsetMs: Math.abs(offset) < 1000 ? 0 : offset });
    setEditingTime(false);
  };

  // The single lower-third card ends with its buttons, like the other Ministry panels.
  const single = Boolean(singleCard);
  const actions = (
    <div className="dock-clock-card__actions">
      <button
        type="button"
        className={`dock-btn dock-btn--small ${isLive ? "dock-btn--primary" : "dock-btn--success"}`}
        onClick={onPush}
        disabled={disabled || sending}
      >
        {sending ? t("common.sending", "Sending...") : isLive ? t("time.updateInObs", "Update in OBS") : t("time.pushToObs", "Push to OBS")}
      </button>
      {isLive ? (
        <button type="button" className="dock-btn dock-btn--small" onClick={onBlank} disabled={disabled || sending} title={t("time.blankClock", "Blank / Hide Clock")}>
          <Icon name="visibility_off" size={12} />
          <span>{t("common.blank", "Blank")}</span>
        </button>
      ) : null}
    </div>
  );

  return (
    <div className={`dock-clock-card${isLive ? " dock-clock-card--live" : ""}${single ? " dock-clock-card--single" : ""}`}>
      {drawn ? (
        <div className="dock-time-scene dock-clock-card__preview" aria-label={t("dock.ui.preview4", "{{name}} preview", { name: option.name })} dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <TimePreview
          mode={clock.mode}
          size={clock.size}
          placement={clock.placement}
          theme={option.id}
          color={clock.color}
          transparent={clock.transparentBg !== false}
          backgroundColor={clock.backgroundColor}
          label={clock.label}
          value={timeText}
          date={dateText}
          now={shown}
        />
      )}

      <div className="dock-clock-card__header">
        <span className="dock-clock-card__name">{option.name}</span>
        {isLive ? (
          <span className="dock-time-live">{t("common.live", "Live")}</span>
        ) : onUnlock ? (
          <Icon name="lock" size={14} />
        ) : (
          <span className="dock-clock-card__source">{isSetTime ? t("time.setTime", "Set time") : t("time.automatic", "Automatic")}</span>
        )}
      </div>

      {onUnlock ? (
        <div className="dock-clock-card__actions">
          <button type="button" className="dock-btn dock-btn--small" onClick={onUnlock} aria-label={`${t("themes.upgradeToUnlock", "Upgrade to unlock")}: ${option.name}`}>
            {t("themes.upgradeToUnlock", "Upgrade to unlock")}
          </button>
        </div>
      ) : (<>
      {editingTime ? (
        <div className="dock-clock-card__edit">
          <div className="dock-time-mode-switch" role="group" aria-label={t("time.clockTimeSource", "Clock time")}>
            <button
              type="button"
              className="dock-time-mode-btn"
              onClick={() => { onChange({ offsetMs: 0 }); setEditingTime(false); }}
            >
              <Icon name="schedule" size={12} />
              <span>{t("time.useAutomatic", "Use automatic time")}</span>
            </button>
          </div>
          <div className="dock-clock-card__edit-row">
            <input
              type="time"
              step={1}
              autoFocus
              value={draftTime}
              onChange={(e) => setDraftTime(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); saveSetTime(); }
                else if (e.key === "Escape") { e.preventDefault(); setEditingTime(false); }
              }}
              aria-label={t("time.setTimeInput", "Set the clock time")}
            />
            <button type="button" className="dock-btn dock-btn--small dock-btn--success" onClick={saveSetTime}>
              {t("time.setTimeSave", "Set time")}
            </button>
            <button type="button" className="dock-btn dock-btn--small" onClick={() => setEditingTime(false)} aria-label={t("common.cancel", "Cancel")} title={t("common.cancel", "Cancel")}>
              <Icon name="close" size={12} />
            </button>
          </div>
          <span className="dock-clock-card__hint">
            {t("time.setTimeHint", "The clock keeps running from the time you set. Automatic follows this computer's clock.")}
          </span>
        </div>
      ) : (
        <div className="dock-clock-card__time">
          <button type="button" className="dock-clock-card__time-value" onClick={startEdit} title={t("time.editClockTime", "Choose automatic time or set a time")}>
            {timeText}
          </button>
          <button
            type="button"
            className="dock-edit-pen"
            onClick={startEdit}
            title={t("time.editClockTime", "Choose automatic time or set a time")}
            aria-label={t("time.editClockTime", "Choose automatic time or set a time")}
          >
            <Icon name="edit" size={13} />
          </button>
        </div>
      )}

      <div className="dock-clock-card__options">
        {single ? null : (
          <button type="button" className="dock-clock-card__options-toggle" onClick={onToggleOptions} aria-expanded={expanded}>
            <Icon name={expanded ? "expand_less" : "expand_more"} size={12} />
            <span>{t("time.clockOptionsShort", "Clock options")}</span>
          </button>
        )}
        {expanded ? (
          <div className="dock-clock-card__options-body">
            <ClockColorControl value={clock.color} onChange={(color) => onChange({ color })} themeValue={option.id} />
            {clock.transparentBg === false ? (
              <BackgroundColorControl
                value={clock.backgroundColor}
                onChange={(backgroundColor) => onChange({ backgroundColor })}
                fallback={drawn ? (clock.mode === "fullscreen" ? "#0c0c0e" : "#0e0e10") : "#0f172a"}
              />
            ) : null}
            {clock.mode === "lower-third" ? (
              <>
                <SizeControl value={clock.size ?? "md"} onChange={(size) => onChange({ size })} />
                <PlacementControl value={clock.placement} onChange={(placement) => onChange({ placement })} />
              </>
            ) : null}
            <div className="dock-time-field">
              <label htmlFor="dock-clock-label-input" className="dock-time-field__label">{t("time.labelOptional", "Label (optional)")}</label>
              <input
                id="dock-clock-label-input"
                type="text"
                maxLength={80}
                value={clock.label}
                onChange={(e) => onChange({ label: e.target.value })}
                placeholder={t("time.labelPlaceholder", "Optional label (e.g. SERVICE TIME)")}
              />
            </div>
            <div className="dock-time-field">
              <label htmlFor="dock-clock-options-select" className="dock-time-field__label">{t("time.clockOptions", "Display & Time Options")}</label>
              <select
                id="dock-clock-options-select"
                className="dock-time-select"
                value={getOptionsPresetKey(clock)}
                onChange={(e) => onChange(parseOptionsPresetKey(e.target.value))}
                aria-label={t("dock.ui.displayAndTimeFormatOptions", "Display and time format options")}
              >
                <option value="transparent-12h-sec">{t("dock.ui.noBackground12HourWithSeconds", "No background • 12-hour with seconds")}</option>
                <option value="transparent-12h-nosec">{t("dock.ui.noBackground12Hour", "No background • 12-hour")}</option>
                <option value="transparent-24h-sec">{t("dock.ui.noBackground24HourWithSeconds", "No background • 24-hour with seconds")}</option>
                <option value="transparent-24h-nosec">{t("dock.ui.noBackground24Hour", "No background • 24-hour")}</option>
                <option value="card-12h-sec">{t("dock.ui.solidBackground12HourWithSeconds", "Solid background • 12-hour with seconds")}</option>
                <option value="card-12h-nosec">{t("dock.ui.solidBackground12Hour", "Solid background • 12-hour")}</option>
                <option value="card-24h-sec">{t("dock.ui.solidBackground24HourWithSeconds", "Solid background • 24-hour with seconds")}</option>
                <option value="card-24h-nosec">{t("dock.ui.solidBackground24Hour", "Solid background • 24-hour")}</option>
              </select>
            </div>
            <label className="dock-time-checkbox-row">
              <input type="checkbox" checked={clock.showDate} onChange={(e) => onChange({ showDate: e.target.checked })} />
              <span>{t("time.showDate", "Show Date beneath clock")}</span>
            </label>
          </div>
        ) : null}
      </div>

      {actions}
      </>)}
    </div>
  );
}

function PlacementControl({
  value,
  onChange,
}: {
  value: DockTimePlacement;
  onChange: (value: DockTimePlacement) => void;
}) {
  const { t } = useTranslation();
  const norm = value === "left" ? "bottom-left" : value === "right" ? "bottom-right" : value;

  return (
    <div className="dock-time-field">
      <label htmlFor="dock-clock-corner-select" className="dock-time-field__label">{t("dock.ui.cornerPosition", "Corner position")}</label>
      <select
        id="dock-clock-corner-select"
        className="dock-time-select"
        value={norm}
        onChange={(e) => onChange(e.target.value as DockTimePlacement)}
      >
        {PLACEMENT_OPTIONS.map((opt) => (
          <option key={opt.id} value={opt.id}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}

const CLOCK_SIZES: Array<{ id: DockClockSize; label: string }> = [
  { id: "xs", get label() { return uiText("dock.ui.xs", "XS"); } },
  { id: "sm", get label() { return uiText("dock.ui.sm", "SM"); } },
  { id: "md", get label() { return uiText("dock.ui.md", "MD"); } },
  { id: "lg", get label() { return uiText("dock.ui.lg", "LG"); } },
];

function SizeControl({ value, onChange }: { value: DockClockSize; onChange: (size: DockClockSize) => void }) {
  const { t } = useTranslation();
  return (
    <div className="dock-time-field">
      <span className="dock-time-field__label">{t("dock.ui.size", "Size")}</span>
      <div className="dock-time-mode-switch dock-time-mode-switch--sizes" role="radiogroup" aria-label={t("dock.ui.clockSize", "Clock size")}>
        {CLOCK_SIZES.map((size) => (
          <button
            key={size.id}
            type="button"
            role="radio"
            aria-checked={value === size.id}
            className={`dock-time-mode-btn${value === size.id ? " dock-time-mode-btn--active" : ""}`}
            onClick={() => onChange(size.id)}
          >
            {size.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function getOptionsPresetKey(clock: ClockSettings): string {
  const bg = clock.transparentBg !== false ? "transparent" : "card";
  const h = clock.hour12 ? "12h" : "24h";
  const s = clock.showSeconds ? "sec" : "nosec";
  return `${bg}-${h}-${s}`;
}

function parseOptionsPresetKey(key: string): Partial<ClockSettings> {
  const [bg, h, s] = key.split("-");
  return {
    transparentBg: bg === "transparent",
    hour12: h === "12h",
    showSeconds: s === "sec",
  };
}

export default function DockTimeTab({
  presentationOutputTarget = "obs",
  designLimit = -1,
}: {
  presentationOutputTarget?: DockPresentationOutputTarget;
  /** Ready-made designs the plan opens, of each kind (-1 = all). */
  designLimit?: number;
} = {}) {
  const { t } = useTranslation();
  const presentationLinkMode = isPresentationLinkTarget(presentationOutputTarget);
  const [activeTab, setActiveTab] = useState<TimeSubTab>("countdown");
  const [settings, setSettings] = useState<TimeSettings>(loadTimeSettings);
  const [clockMode, setClockMode] = useState<DockTimeDisplayMode>(() => settings.clock.mode);
  const [optionsOpenFor, setOptionsOpenFor] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [liveTool, setLiveTool] = useState<DockTimeTool | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  useReportedProblem("dock", error, "Showing a timer or clock from the Dock");
  const [sceneRoute, updateSceneRoute] = useDockSceneRoute("time");
  const hasSceneRoute = sceneRoute.enabled && sceneRoute.targets.length > 0;

  // The clock cards only change once a second, and only tick while the Clock tab is open.
  useEffect(() => {
    if (activeTab !== "clock") return;
    let interval = 0;
    setNow(Date.now());
    const align = window.setTimeout(() => {
      setNow(Date.now());
      interval = window.setInterval(() => setNow(Date.now()), 1000);
    }, 1000 - (Date.now() % 1000) + 5);
    return () => { window.clearTimeout(align); window.clearInterval(interval); };
  }, [activeTab]);

  useEffect(() => {
    writeNativeDockSetting(TIME_SETTINGS_KEY, settings);
  }, [settings]);

  /** A card's own settings; new cards start from the last pushed clock's look. */
  const cardSettings = useCallback((theme: DockClockTheme): ClockSettings => ({
    ...settings.clock,
    label: "",
    offsetMs: 0,
    ...settings.cards?.[theme],
    theme,
    mode: clockMode,
  }), [clockMode, settings.cards, settings.clock]);

  const updateCard = useCallback((theme: DockClockTheme, patch: Partial<ClockSettings>) => {
    setSettings((current) => {
      const base: ClockSettings = { ...current.clock, label: "", offsetMs: 0, ...current.cards?.[theme], theme };
      return { ...current, cards: { ...current.cards, [theme]: { ...base, ...patch, theme } } };
    });
  }, []);

  const getOutputTargets = useCallback((mode: DockTimeDisplayMode, route = sceneRoute): TimeOutputTarget[] => {
    const routed = route.enabled && route.targets.length > 0;
    const result: TimeOutputTarget[] = [];
    const addTarget = (target: TimeOutputTarget) => {
      if (!result.some((item) => item.sceneName === target.sceneName && item.sourceName === target.sourceName)) {
        result.push(target);
      }
    };

    if (routed) {
      for (const target of route.targets) {
        if (!target.sceneName.trim()) continue;
        addTarget({
          sceneName: target.sceneName,
          sourceName: dockObsClient.getSceneRouteSourceName("time", target.sceneName),
          mode: target.mode === "fullscreen" || target.mode === "lower-third" ? target.mode : mode,
        });
      }
    }

    if (!routed || route.syncPresentation) {
      addTarget({
        sceneName: DOCK_PRESENTATION_SCENE_NAME,
        sourceName: getDockTimeSourceName(mode),
        mode,
      });
    }

    return result;
  }, [sceneRoute]);

  const buildPacket = useCallback((tool: DockTimeTool, timer = settings.timer, clock = settings.clock): DockTimeOverlayData => ({
    tool,
    mode: tool === "timer" ? timer.mode : clock.mode,
    placement: tool === "timer" ? timer.placement : clock.placement,
    label: tool === "timer" ? timer.label.trim() : clock.label.trim(),
    ...(tool === "timer" ? { timer } : { clock }),
    timestamp: Date.now(),
  }), [settings.clock, settings.timer]);

  const hideInactivePresentationTimeSource = useCallback(async (activeSourceName: string) => {
    const timeSources = [DOCK_TIME_SOURCE_NAME, DOCK_TIME_LOWER_THIRD_SOURCE_NAME];
    await Promise.all(timeSources
      .filter((sourceName) => sourceName !== activeSourceName)
      .map((sourceName) => dockObsClient.clearTimeOverlayFromScene(
        DOCK_PRESENTATION_SCENE_NAME,
        { sourceName },
      )));
  }, []);

  const publish = useCallback(async (
    tool: DockTimeTool,
    timerOverride?: TimerSettings,
    clockOverride?: ClockSettings,
    route?: typeof sceneRoute,
  ) => {
    if (presentationLinkMode) {
      setError(t("time.obsRequired", "Time cards are available when the Dock is connected to OBS."));
      return;
    }

    const packet = buildPacket(tool, timerOverride ?? settings.timer, clockOverride ?? settings.clock);
    const targets = getOutputTargets(packet.mode, route);
    setSending(true);
    setError("");
    setNotice("");

    try {
      await ensureObsConnected();
      if (!dockObsClient.isConnected) throw new Error(i18n.t("ui.obsIsNotConnected"));

      // Every output starts at the same moment; one that fails does not stop the others.
      const { sent, error: failed } = await dockObsClient.liveSend(() => settleRouteSends(targets.map((target) => ({
        name: target.sceneName,
        run: async () => {
          if (target.sceneName === DOCK_PRESENTATION_SCENE_NAME) {
            await hideInactivePresentationTimeSource(target.sourceName);
          }
          const targetPacket = target.mode === packet.mode
            ? packet
            : { ...packet, mode: target.mode, timestamp: Date.now() };
          await dockObsClient.pushTimeOverlayToScene(targetPacket, target.sceneName, {
            sourceName: target.sourceName,
            // With chosen scenes, those are where it shows. A Save in Output (`route`) is not a click to show it.
            keepProgramScene: targets.length > 1 || Boolean(route),
          });
        },
      }))));
      if (sent.length > 0) {
        setLiveTool(tool);
        // A Save in Output (`route`) only adds a scene: nothing new was shown.
        if (!route) {
          const clockTheme = CLOCK_THEMES.find((theme) => theme.id === packet.clock?.theme);
          trackOutputShown(tool === "clock" ? "clock_shown" : "countdown_shown", "dock", { themeName: clockTheme?.name, overlayMode: packet.mode });
        }
      }
      if (failed) throw new Error(failed);
      setNotice(t("time.sent", "Time card is live in OBS."));
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : t("time.sendFailed", "Could not send the time card to OBS."));
    } finally {
      setSending(false);
    }
  }, [buildPacket, getOutputTargets, hideInactivePresentationTimeSource, presentationLinkMode, settings.clock, settings.timer, t]);

  const onRouteSaved = useApplySavedRoute("time", sceneRoute, {
    apply: ({ added }) => {
      if (liveTool && added) return publish(liveTool, undefined, undefined, added);
    },
  });

  const clearTime = useCallback(async () => {
    if (presentationLinkMode) return;
    setSending(true);
    setError("");
    setNotice("");

    try {
      await ensureObsConnected();
      if (!dockObsClient.isConnected) throw new Error(i18n.t("ui.obsIsNotConnected"));

      const routeTargets = hasSceneRoute
        ? sceneRoute.targets.filter((target) => target.sceneName.trim())
        : [];
      await Promise.all([
        ...routeTargets.map((target) => dockObsClient.clearTimeOverlayFromScene(target.sceneName)),
        dockObsClient.clearTimeOverlayFromScene(DOCK_PRESENTATION_SCENE_NAME, { sourceName: DOCK_TIME_SOURCE_NAME }),
        dockObsClient.clearTimeOverlayFromScene(DOCK_PRESENTATION_SCENE_NAME, { sourceName: DOCK_TIME_LOWER_THIRD_SOURCE_NAME }),
      ]);
      await dockObsClient.returnToSceneBeforeSend().catch(() => { });

      setLiveTool(null);
      setNotice(t("time.cleared", "Time card cleared from OBS."));
    } catch (clearError) {
      setError(clearError instanceof Error ? clearError.message : t("time.clearFailed", "Could not clear the time card from OBS."));
    } finally {
      setSending(false);
    }
  }, [hasSceneRoute, presentationLinkMode, sceneRoute.targets, t]);

  /** The lower-third card: one text clock, starting from the last pushed clock's options. */
  const lowerThirdClock: ClockSettings = useMemo(() => {
    const base = settings.lowerThird ?? { ...settings.clock, label: "", offsetMs: 0 };
    return { ...base, theme: "digital-modern", mode: "lower-third" };
  }, [settings.clock, settings.lowerThird]);

  const updateLowerThird = useCallback((patch: Partial<ClockSettings>) => {
    setSettings((current) => {
      const base = current.lowerThird ?? { ...current.clock, label: "", offsetMs: 0, theme: "digital-modern" as DockClockTheme };
      return { ...current, lowerThird: { ...base, ...patch, mode: "lower-third" } };
    });
  }, []);

  const handlePushClock = useCallback(async (clock: ClockSettings) => {
    setSettings((current) => ({ ...current, clock }));
    await publish("clock", undefined, clock);
  }, [publish]);

  const renderToolPanel = () => {
    if (activeTab === "countdown") return null;
    const liveTheme = liveTool === "clock" ? settings.clock.theme : null;

    return (
      <div className="dock-time-panel">
        <div className="dock-time-panel__intro">
          <div>
            <div className="dock-time-panel__title">
              <Icon name="schedule" size={15} />
              <span>{t("dock.ui.clock", "Clock")}</span>
              {liveTool === "clock" ? <span className="dock-time-live">{t("dock.ui.live2", "Live")}</span> : null}
            </div>
            <p>{t("dock.ui.pickAClockDesignAndPushIt", "Pick a clock design and push it. Each one can follow this computer's time or a time you set.")}</p>
          </div>
          <DockSceneRoutingControl
            module="time"
            route={sceneRoute}
            onRouteChange={updateSceneRoute}
            onSaved={onRouteSaved}
            disabled={presentationLinkMode}
            title={t("sceneRouting.whereItShows", "Choose where this shows")}
            placement="below"
          />
        </div>

        {/* Full screen / Lower third: every card is shown laid out for that output */}
        <div className="dock-time-tabs dock-time-tabs--mode" role="tablist" aria-label={t("dock.ui.clockOutput", "Clock output")}>
          <button
            type="button"
            role="tab"
            aria-selected={clockMode === "fullscreen"}
            className={clockMode === "fullscreen" ? "dock-time-tabs__button dock-time-tabs__button--active" : "dock-time-tabs__button"}
            onClick={() => setClockMode("fullscreen")}
          >
            <Icon name="fullscreen" size={12} />
            <span>{t("time.fullscreenTab", "Full screen")}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={clockMode === "lower-third"}
            className={clockMode === "lower-third" ? "dock-time-tabs__button dock-time-tabs__button--active" : "dock-time-tabs__button"}
            onClick={() => setClockMode("lower-third")}
          >
            <Icon name="branding_watermark" size={12} />
            <span>{t("time.lowerThirdTab", "Lower third")}</span>
          </button>
        </div>

        {presentationLinkMode ? (
          <div className="dock-time-message dock-time-message--info">
            {t("dock.ui.timeCardsAreAvailableWhenThisDock", "Time cards are available when this Dock is connected directly to OBS.")}
          </div>
        ) : null}
        {error ? <div className="dock-time-message dock-time-message--error">{error}</div> : null}
        {notice ? <div className="dock-time-message dock-time-message--success">{notice}</div> : null}

        {clockMode === "lower-third" ? (
          // Lower third: one text clock with all its options open, like the old panel.
          <ClockCard
            option={LOWER_THIRD_STYLE}
            clock={lowerThirdClock}
            now={now}
            isLive={liveTool === "clock" && settings.clock.mode === "lower-third"}
            sending={sending}
            disabled={presentationLinkMode}
            expanded
            onToggleOptions={() => undefined}
            onChange={updateLowerThird}
            onPush={() => void handlePushClock(lowerThirdClock)}
            onBlank={() => void clearTime()}
            singleCard
          />
        ) : (
          <div className="dock-clock-list">
            {CLOCK_CARD_THEMES.map((option) => (
              <ClockCard
                key={option.id}
                onUnlock={isClockDesignLocked(option.id, designLimit) && !(liveTheme === option.id && settings.clock.mode === "fullscreen")
                  ? () => showUpgradeModal(lockedTimeDesignMessage("clock", designLimit))
                  : undefined}
                option={option}
                clock={cardSettings(option.id)}
                now={now}
                isLive={liveTheme === option.id && settings.clock.mode === "fullscreen"}
                sending={sending}
                disabled={presentationLinkMode}
                expanded={optionsOpenFor === option.id}
                onToggleOptions={() => setOptionsOpenFor((current) => current === option.id ? null : option.id)}
                onChange={(patch) => updateCard(option.id, patch)}
                onPush={() => void handlePushClock(cardSettings(option.id))}
                onBlank={() => void clearTime()}
              />
            ))}
          </div>
        )}

        {/* Kept for older tests and tools that look the theme up by id */}
        <select
          id="dock-clock-theme-select"
          className="dock-time-select"
          value={settings.clock.theme ?? "digital-modern"}
          onChange={() => undefined}
          style={{ display: "none" }}
          aria-hidden="true"
          tabIndex={-1}
        >
          {CLOCK_THEMES.map((theme) => (
            <option key={theme.id} value={theme.id}>{theme.name}</option>
          ))}
        </select>
      </div>
    );
  };

  return (
    <div className="dock-time-shell">
      <div className="dock-time-shell__header">
        <div>
          <div className="dock-time-shell__title">
            <Icon name="schedule" size={15} />
            <span>{t("ministry.time", "Time")}</span>
          </div>
          <p>{t("dock.ui.countdownsAndClocksForYourScreen", "Countdowns and clocks for your screen.")}</p>
        </div>
      </div>

      <div className="dock-time-tabs" role="tablist" aria-label={t("dock.ui.timeTools", "Time tools")}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "countdown"}
          className={activeTab === "countdown" ? "dock-time-tabs__button dock-time-tabs__button--active" : "dock-time-tabs__button"}
          onClick={() => setActiveTab("countdown")}
        >
          <Icon name="timer" size={14} />
          <span>{t("dock.ui.countdown", "Countdown")}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "clock"}
          className={activeTab === "clock" ? "dock-time-tabs__button dock-time-tabs__button--active" : "dock-time-tabs__button"}
          onClick={() => setActiveTab("clock")}
        >
          <Icon name="schedule" size={14} />
          <span>{t("dock.ui.clock", "Clock")}</span>
        </button>
      </div>

      <div className="dock-time-shell__body">
        {/* Kept mounted (just hidden) on the Clock sub-tab: the countdown's timer lives in it. */}
        <div hidden={activeTab !== "countdown"} className="dock-time-countdown-host">
          <DockCountdownsTab presentationOutputTarget={presentationOutputTarget} designLimit={designLimit} />
        </div>
        {renderToolPanel()}
      </div>
    </div>
  );
}
