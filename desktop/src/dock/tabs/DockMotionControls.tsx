/**
 * DockMotionControls.tsx — extra settings for Motion lower thirds (public/kinetic).
 *
 * Shown inside the Dock lower-third editor (Ministry → Lower Thirds) in place of the
 * colour "Appearance" panel, because Motion straps are bare text with no background.
 * Everything about the look sits in one "Style & timing" section that starts folded, so the
 * text boxes and Send stay close together. Text fields, memory slots, Reset all and the Send /
 * Animate out buttons stay outside it.
 *
 *   Speaker  — pick from the church's speaker list to fill the name fields (outside the section)
 *   Dropdowns — the theme's own look choices (Text alignment, Text size, Layout…)
 *   Scale    — scales the strap, 20%–160% (kxScale)
 *   Duration — seconds on screen before it animates out by itself; 0 keeps it on (kxAutoOut)
 *   Cycles   — for graphics that run through a set (Social Handles): how many times the whole set
 *              plays before it animates out; 0 keeps looping (kxCycles). Replaces Duration.
 *   Speed    — animation speed (kxSpeed)
 *   Position — where the strap sits on the 1920×1080 canvas
 *   Text     — text colour (kxColor)
 *   Colours  — any other colour fields the theme declares (Church graphics: bar, panel, accent…)
 *
 * Every control is driven by the theme's own variables, so a strap only shows what it uses:
 * the Speaker picker appears on speaker straps, the Text colour only when the strap has kxColor.
 */

import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LowerThirdTheme, LTPosition, LTVariable } from "../../lowerthirds/types";
import { LT_POSITION_LABELS, LT_POSITIONS } from "../../lowerthirds/types";
import { isSpeakerTheme } from "../../lowerthirds/speakerThemeUtils";
import type { SlotStyleScope } from "../../lowerthirds/contentSlots";
import { CYCLES_KEY, CYCLE_PRESETS, DEFAULT_CYCLES, PER_KEY, formatSeconds, getCycleInfo, parseCycles } from "../../lowerthirds/cycleSet";
import Icon from "../DockIcon";
import "./DockMotionControls.css";

export interface DockMotionSpeaker {
  name: string;
  role: string;
  isMain?: boolean;
}

/** Internal animation switches that are never shown. */
const HIDDEN_SELECT_KEYS = new Set(["state", "animMode"]);

/** Dropdowns that say WHAT is shown, by key: how many, countdown or clock, 12 or 24 hours. */
const CONTENT_SELECT_KEYS = new Set(["count", "timerMode", "clockPeriod"]);

/**
 * Dropdowns that say WHAT is shown, not how it looks. They belong to one slot, so they never
 * follow "Apply to: All slots". Social networks and the icon beside a line of text (phone, mail,
 * bank…) are spotted by their options, because each graphic names those fields differently.
 */
function isContentSelect(variable: LTVariable): boolean {
  return CONTENT_SELECT_KEYS.has(variable.key)
    || (variable.options ?? []).some((o) => /^(facebook|instagram)$/i.test(o.label) || /^(globe|bank|phone|mail)$/i.test(o.value));
}

/** Look dropdowns (alignment, text size, layout…): shown inside "Style & timing". */
export function isStyleSelect(variable: LTVariable): boolean {
  return variable.type === "select" && !HIDDEN_SELECT_KEYS.has(variable.key) && !isContentSelect(variable);
}

/**
 * "Apply to: This slot | All slots" — style changes go to every memory slot of
 * the graphic by default; "This slot" keeps them on the open slot only.
 */
export function DockSlotScopeToggle({
  scope,
  onScopeChange,
  className,
  style,
}: {
  scope: SlotStyleScope;
  onScopeChange: (scope: SlotStyleScope) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { t } = useTranslation();
  const option = (value: SlotStyleScope, label: string, title: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={scope === value}
      title={title}
      className="dock-lt-scope__option"
      onClick={() => onScopeChange(value)}
    >
      {label}
    </button>
  );
  return (
    <div className={`dock-lt-scope${className ? ` ${className}` : ""}`} style={style}>
      <span className="dock-lt-scope__label">{t("lowerThird.applyTo", "Apply to")}</span>
      <div className="dock-lt-scope__options" role="radiogroup" aria-label={t("lowerThird.applyTo", "Apply to")}>
        {option("slot", t("lowerThird.applyThisSlot", "This slot"), t("lowerThird.applyThisSlotHint", "Only the open memory slot changes"))}
        {option("all", t("lowerThird.applyAllSlots", "All slots"), t("lowerThird.applyAllSlotsHint", "Size, timing, position and colours change on every memory slot"))}
      </div>
    </div>
  );
}

interface DockMotionControlsProps {
  theme: LowerThirdTheme;
  speakers: DockMotionSpeaker[];
  selectedSpeakerIdx: number | null;
  onSelectSpeaker: (index: number | null) => void;
  values: Record<string, string>;
  onValueChange: (key: string, value: string) => void;
  position: LTPosition;
  onPositionChange: (position: LTPosition) => void;
  styleScope: SlotStyleScope;
  onStyleScopeChange: (scope: SlotStyleScope) => void;
}

const SPEED_OPTIONS = ["0.5", "0.75", "1", "1.25", "1.5", "2"];

function hexOr(value: string | undefined, fallback: string): string {
  const v = (value || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) return `#${v.slice(1).split("").map((c) => c + c).join("")}`.toLowerCase();
  return fallback;
}

/** "Bar colour" → "Bar": the swatch already says it is a colour. */
function shortColourName(label: string): string {
  return label.replace(/\s+colou?r$/i, "").trim() || label;
}

function ColourButton({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="dock-lt-style__colour" htmlFor={id} title={label}>
      <input id={id} type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      <span>{shortColourName(label)}</span>
      <Icon name="chevron_right" size={16} />
    </label>
  );
}

export default function DockMotionControls({
  theme,
  speakers,
  selectedSpeakerIdx,
  onSelectSpeaker,
  values,
  onValueChange,
  position,
  onPositionChange,
  styleScope,
  onStyleScopeChange,
}: DockMotionControlsProps) {
  const { t } = useTranslation();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [customCycles, setCustomCycles] = useState(false);
  const defaultOf = (key: string, fallback: string) => theme.variables.find((v) => v.key === key)?.defaultValue ?? fallback;
  const value = (key: string, fallback: string) => {
    const v = values[key];
    return v !== undefined && v !== "" ? v : defaultOf(key, fallback);
  };
  const scale = Number(value("kxScale", "0.5")) || 0.5;
  // Subscribe straps colour the accent (buttons/icons) rather than the text.
  const colorVarLabel = theme.variables.find((v) => v.key === "kxColor")?.label || "";
  const colorLabel = /accent/i.test(colorVarLabel)
    ? t("lowerThird.accentColor", "Accent colour")
    : t("lowerThird.textColor", "Text colour");
  const hasKxColor = theme.variables.some((v) => v.key === "kxColor");
  const colourVars = theme.variables.filter((v) => v.type === "color" && v.key !== "kxColor");
  const showSpeaker = isSpeakerTheme(theme);
  const cycleInfo = getCycleInfo(theme, values);
  const cycles = parseCycles(values[CYCLES_KEY] ?? DEFAULT_CYCLES);
  const cyclesSelectValue = customCycles || (cycles !== 0 && !CYCLE_PRESETS.includes(String(cycles))) ? "custom" : String(cycles);
  const speed = value("kxSpeed", "1");
  const speedOptions = SPEED_OPTIONS.includes(speed) ? SPEED_OPTIONS : [...SPEED_OPTIONS, speed].sort((a, b) => Number(a) - Number(b));

  const colourButton = (v: LTVariable) => {
    const fallback = hexOr(v.defaultValue, "#ffffff");
    return (
      <ColourButton
        key={v.key}
        id={`dock-motion-colour-${v.key}`}
        label={v.label || v.key}
        value={hexOr(value(v.key, fallback), fallback)}
        onChange={(next) => onValueChange(v.key, next)}
      />
    );
  };
  const styleSelects = theme.variables.filter(isStyleSelect);
  const speedField = (
    <div>
      <label htmlFor="dock-motion-speed">{t("lowerThird.motionSpeed", "Speed")}</label>
      <select id="dock-motion-speed" value={speed} onChange={(e) => onValueChange("kxSpeed", e.target.value)}>
        {speedOptions.map((s) => <option key={s} value={s}>{s}×</option>)}
      </select>
    </div>
  );

  return (
    <>
      {showSpeaker && speakers.length > 0 && (
        <div className="dock-lt-style__speaker">
          <label htmlFor="dock-motion-speaker">{t("lowerThird.speaker", "Speaker")}</label>
          <select
            id="dock-motion-speaker"
            value={selectedSpeakerIdx ?? ""}
            onChange={(e) => {
              const idx = Number(e.target.value);
              onSelectSpeaker(e.target.value === "" || Number.isNaN(idx) ? null : idx);
            }}
          >
            <option value="">—</option>
            {speakers.map((sp, i) => (
              <option key={`${sp.name}-${i}`} value={i}>
                {sp.name}{sp.isMain ? " ★" : ""}{sp.role ? ` — ${sp.role}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <section className={`dock-lt-style${open ? " dock-lt-style--open" : ""}`}>
        <button
          type="button"
          className="dock-lt-style__head"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          <Icon name="tune" size={20} />
          <span>{t("lowerThird.styleAndTiming", "Style & timing")}</span>
          <Icon name={open ? "expand_less" : "chevron_right"} size={20} />
        </button>

        {open && (
          <div className="dock-lt-style__body" id={panelId}>
            <DockSlotScopeToggle scope={styleScope} onScopeChange={onStyleScopeChange} className="dock-lt-style__wide" />

            {styleSelects.map((v, i) => (
              <div key={v.key} className={styleSelects.length % 2 === 1 && i === styleSelects.length - 1 ? "dock-lt-style__wide" : undefined}>
                <label htmlFor={`dock-lt-field-${v.key}`}>{v.label || v.key}</label>
                <select id={`dock-lt-field-${v.key}`} value={values[v.key] ?? ""} onChange={(e) => onValueChange(v.key, e.target.value)}>
                  {(v.options ?? []).map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </div>
            ))}

            <div className="dock-lt-style__wide">
              <div className="dock-lt-style__scale-head">
                <label htmlFor="dock-motion-size">{t("lowerThird.scale", "Scale")}</label>
                <span>{Math.round(scale * 100)}%</span>
              </div>
              <input
                id="dock-motion-size"
                type="range"
                min={0.2}
                max={1.6}
                step={0.05}
                value={scale}
                aria-valuetext={`${Math.round(scale * 100)}%`}
                onChange={(e) => onValueChange("kxScale", e.target.value)}
              />
            </div>

            <div className="dock-lt-style__wide">
              <label htmlFor="dock-motion-position">{t("lowerThird.position", "Position")}</label>
              <select id="dock-motion-position" value={position} onChange={(e) => onPositionChange(e.target.value as LTPosition)}>
                {LT_POSITIONS.map((p) => (
                  <option key={p} value={p}>{t(`lowerThird.positions.${p}`, LT_POSITION_LABELS[p])}</option>
                ))}
              </select>
            </div>

            {cycleInfo ? (
              <>
                <div>
                  <label htmlFor="dock-motion-cycles" title={t("lowerThird.cyclesHint", "How many times the whole set plays before it animates out by itself. Keep looping stays on until you press Animate out.")}>
                    {t("lowerThird.cycles", "Cycles")}
                  </label>
                  <select
                    id="dock-motion-cycles"
                    value={cyclesSelectValue}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next === "custom") {
                        // Keep the number input open while typing, even when the value matches a preset.
                        setCustomCycles(true);
                        if (cycles === 0) onValueChange(CYCLES_KEY, DEFAULT_CYCLES);
                        return;
                      }
                      setCustomCycles(false);
                      onValueChange(CYCLES_KEY, next);
                    }}
                  >
                    <option value="0">{t("lowerThird.cyclesLoop", "Keep looping")}</option>
                    {CYCLE_PRESETS.map((n) => <option key={n} value={n}>{n}</option>)}
                    <option value="custom">{t("lowerThird.cyclesCustom", "Custom…")}</option>
                  </select>
                  {cyclesSelectValue === "custom" && (
                    <input
                      className="dock-lt-style__custom"
                      aria-label={t("lowerThird.cyclesCustomValue", "Number of cycles")}
                      type="number"
                      min={1}
                      max={99}
                      step={1}
                      value={String(cycles)}
                      onChange={(e) => {
                        const n = Math.round(Number(e.target.value));
                        onValueChange(CYCLES_KEY, Number.isFinite(n) && n >= 1 ? String(Math.min(n, 99)) : "1");
                      }}
                    />
                  )}
                </div>
                {speedField}
                <div className="dock-lt-style__wide">
                  <label htmlFor="dock-motion-per">
                    {t("lowerThird.secondsPer", { defaultValue: "Seconds per {{noun}}", noun: cycleInfo.noun })}
                  </label>
                  <input
                    id="dock-motion-per"
                    type="number"
                    min={2.5}
                    max={60}
                    step={0.5}
                    value={value(PER_KEY, "4")}
                    onChange={(e) => onValueChange(PER_KEY, e.target.value)}
                  />
                </div>
                <p className="dock-lt-style__wide dock-lt-style__hint">
                  {cycles === 0
                    ? t("lowerThird.cyclesLoopHint", "Keeps looping until Animate out")
                    : t("lowerThird.cyclesSummary", {
                        defaultValue: "{{items}} {{noun}} × {{per}}s = {{cycle}} a cycle · about {{total}} in total",
                        items: cycleInfo.items,
                        noun: cycleInfo.items === 1 ? cycleInfo.noun : `${cycleInfo.noun}s`,
                        per: cycleInfo.secondsPerItem,
                        cycle: formatSeconds(cycleInfo.cycleSeconds),
                        total: formatSeconds(cycleInfo.cycleSeconds * cycles),
                      })}
                </p>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="dock-motion-hold" title={t("lowerThird.durationHint", "How many seconds the lower third stays on screen before it animates out by itself. 0 keeps it on until you press Animate out.")}>
                    {t("lowerThird.durationShort", "Duration (sec)")}
                  </label>
                  <input
                    id="dock-motion-hold"
                    type="number"
                    min={0}
                    max={600}
                    step={1}
                    value={value("kxAutoOut", "5")}
                    onChange={(e) => onValueChange("kxAutoOut", e.target.value)}
                  />
                </div>
                {speedField}
                <p className="dock-lt-style__wide dock-lt-style__hint">
                  {t("lowerThird.durationZeroHint", "0 stays on screen until removed.")}
                </p>
              </>
            )}

            {(hasKxColor || colourVars.length > 0) && (
              <div className="dock-lt-style__wide dock-lt-style__colours">
                {colourVars.length > 0 && colourButton(colourVars[0])}
                {hasKxColor && (
                  <ColourButton
                    id="dock-motion-color"
                    label={colorLabel}
                    value={hexOr(value("kxColor", "#ffffff"), "#ffffff")}
                    onChange={(next) => onValueChange("kxColor", next)}
                  />
                )}
                {colourVars.slice(1).map(colourButton)}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
