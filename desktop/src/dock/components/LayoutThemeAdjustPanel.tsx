/**
 * LayoutThemeAdjustPanel — the Dock's simple settings for a ready-made layer theme.
 *
 * Layer themes carry their own fonts, colours, effects and label style, so the
 * full Text / Layout editors don't apply to them. Operators only get what they
 * actually need on a Sunday: text size, the heading (on / off, size and
 * alignment) and (lower thirds) how high the graphic sits. Everything else is changed by customising the
 * theme on the app's Themes page.
 */
import { uiText } from "../../i18n/uiText";
import { useMemo, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import Icon from "../DockIcon";
import ThemeLayoutPreview, { SAMPLE_THEME_CONTENT } from "../../themes/layout/ThemeLayoutPreview";
import {
  applyLayoutAdjust,
  isLayoutAdjustDefault,
  layoutDesignFontSizes,
  LAYOUT_HEADING_ALIGNS,
  layoutHeadingAlignOf,
  type LayoutHeadingAlign,
  LAYOUT_LINE_MAX,
  LAYOUT_LINE_MIN,
  LAYOUT_OFFSET_MAX,
  LAYOUT_OFFSET_MIN,
  LAYOUT_SCALE_MAX,
  LAYOUT_SCALE_MIN,
  readLayoutAdjust,
  readLayoutHeadingAlign,
  readLayoutTextAlign,
  layoutTextAlignOf,
  readLayoutShowTitle,
} from "../../themes/layout/adjust";
import { hasHeading, isHeadingShown } from "../../themes/layout/heading";
import type { ThemeContent, ThemeLayout } from "../../themes/layout/types";
import type { DockFullscreenQuickThemeSettings } from "./DockFullscreenThemeQuickSettings";
import { useDockTabLabelMode } from "../useDockTabLabelMode";
import type { DockTabLabelMode } from "../dockObsClient";

const PREVIEW_CONTENT: Record<"bible" | "worship" | "notes", ThemeContent> = {
  bible: SAMPLE_THEME_CONTENT,
  worship: {
    get text() { return uiText("dock.ui.amazingGraceHowSweetTheSoundThat", "Amazing grace, how sweet the sound\nThat saved a wretch like me"); },
    reference: "Amazing Grace · Verse 1",
  },
  notes: {
    get text() { return uiText("dock.ui.faithGrowsWhenWeHearTheWord", "Faith grows when we hear the Word and act on it."); },
    reference: "Point 1",
  },
};

/** Sample title and section for each tab, so the preview shows what the chosen title will read. */
const PREVIEW_LABEL_PARTS: Record<"worship" | "notes", { title: string; section: string }> = {
  worship: { get title() { return uiText("dock.ui.amazingGrace", "Amazing Grace"); }, section: "Verse 1" },
  notes: { get title() { return uiText("dock.ui.sundayMessage", "Sunday Message"); }, section: "Point 1" },
};

/** The choices offered beside Show title ("Auto" behaves like Both on layer themes; Off is the switch). */
const TITLE_CONTENT_MODES: readonly DockTabLabelMode[] = ["title", "section", "title-section"];

function previewLabel(tab: "worship" | "notes", mode: DockTabLabelMode): string {
  const { title, section } = PREVIEW_LABEL_PARTS[tab];
  if (mode === "title") return title;
  if (mode === "section") return section;
  if (mode === "none") return "";
  return `${title} · ${section}`;
}

function sliderProgress(value: number, min: number, max: number): CSSProperties {
  const progress = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  return { "--dtb-slider-progress": `${progress}%` } as CSSProperties;
}

function AdjustSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  hint,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  /** Shown on hover over the value. */
  hint?: string;
  onChange: (value: number) => void;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className="dtb-slider-field dtb-layout-adjust__field">
      <div className="dtb-slider-field__head">
        <span>{label}</span>
        <span className="dtb-slider-field__value" title={hint}>{format(value)}</span>
      </div>
      <div className="dtb-layout-adjust__row">
        <button
          type="button"
          className="dtb-slider-field__step-button"
          onClick={() => onChange(clamp(value - step))}
          disabled={value <= min}
          aria-label={`${label} −`}
        >
          −
        </button>
        <input
          type="range"
          className="dtb-slider"
          min={min}
          max={max}
          step={step}
          value={value}
          style={sliderProgress(value, min, max)}
          onChange={(event) => onChange(clamp(Number(event.target.value)))}
          aria-label={label}
          aria-valuetext={format(value)}
        />
        <button
          type="button"
          className="dtb-slider-field__step-button"
          onClick={() => onChange(clamp(value + step))}
          disabled={value >= max}
          aria-label={`${label} +`}
        >
          +
        </button>
      </div>
    </div>
  );
}

interface Props {
  themeName: string;
  layout: ThemeLayout;
  quickSettings: DockFullscreenQuickThemeSettings;
  onQuickSettingsChange: (updater: (prev: DockFullscreenQuickThemeSettings) => DockFullscreenQuickThemeSettings) => void;
  scope: "bible" | "worship" | "notes" | "global";
}

export default function LayoutThemeAdjustPanel({ themeName, layout, quickSettings, onQuickSettingsChange, scope }: Props) {
  const { t } = useTranslation();
  const isBible = scope === "bible";
  // Worship / Notes: which words the title line shows (shared with the quick controls' Heading choice).
  const labelTab = scope === "worship" || scope === "notes" ? scope : "worship";
  const { labelMode, setLabelMode, labelOptions } = useDockTabLabelMode(labelTab);
  const canChooseTitleContent = scope === "worship" || scope === "notes";
  const titleContentMode: DockTabLabelMode = labelMode === "auto" ? "title-section" : labelMode;
  const adjust = readLayoutAdjust(quickSettings);
  // Bible always shows its reference, so the Show title switch does not apply there.
  const titleOverride = isBible ? undefined : readLayoutShowTitle(quickSettings);
  const headingAlignOverride = readLayoutHeadingAlign(quickSettings);
  const textAlignOverride = readLayoutTextAlign(quickSettings);
  const hasThemeHeading = hasHeading(layout);
  const canToggleTitle = hasThemeHeading && !isBible;
  // What the output will do: the Dock's choice, else the theme's own Heading setting.
  const titleShown = titleOverride ?? isHeadingShown(layout);
  const headingAlign = headingAlignOverride ?? layoutHeadingAlignOf(layout);
  const textAlign = textAlignOverride ?? layoutTextAlignOf(layout);
  const isLowerThird = layout.format === "lower-third";
  // The sizes set in the theme editor, so the sliders show the real size, not just a percent.
  const designSizes = useMemo(() => layoutDesignFontSizes(layout), [layout]);
  const formatSize = (design: number | undefined) => (v: number) =>
    design ? `${v}% · ${Math.round((design * v) / 100)} px` : `${v}%`;
  const content = useMemo<ThemeContent>(() => {
    const base = PREVIEW_CONTENT[scope === "global" ? "bible" : scope];
    return canChooseTitleContent ? { ...base, reference: previewLabel(labelTab, titleContentMode) } : base;
  }, [scope, canChooseTitleContent, labelTab, titleContentMode]);
  // The same settings the output reads, so the preview also shows the chosen background.
  const previewLayout = useMemo(() => {
    const next = applyLayoutAdjust(layout, quickSettings);
    // Bible always shows its reference, whatever a shared Show title setting says.
    return isBible && next.showHeading !== layout.showHeading ? { ...next, showHeading: layout.showHeading } : next;
  }, [layout, quickSettings, isBible]);

  const set = (patch: Partial<DockFullscreenQuickThemeSettings>) =>
    onQuickSettingsChange((prev) => ({ ...prev, ...patch }));

  const referenceLabel = isBible
    ? t("bgPicker.layoutRefSize", "Reference size")
    : t("bgPicker.layoutHeadingSize", "Heading size");

  const titleLabel = t("bgPicker.layoutShowTitle", "Show title");
  const titleContentLabel = t("bgPicker.layoutTitleContent", "Title shows");

  const alignLabel = isBible
    ? t("bgPicker.layoutReferenceAlign", "Reference alignment")
    : t("bgPicker.layoutHeadingAlign", "Heading alignment");

  const textAlignLabel = isBible
    ? t("bgPicker.layoutVerseAlign", "Verse alignment")
    : t("bgPicker.layoutTextAlign", "Text alignment");

  const alignOptions: Record<LayoutHeadingAlign, { label: string; icon: string }> = {
    left: { label: t("bgPicker.alignLeft", "Left"), icon: "format_align_left" },
    center: { label: t("bgPicker.alignCenter", "Center"), icon: "format_align_center" },
    right: { label: t("bgPicker.alignRight", "Right"), icon: "format_align_right" },
  };

  return (
    <div className="dtb-layout-adjust">
      <div className="dtb-layout-adjust__preview" aria-hidden="true">
        <ThemeLayoutPreview layout={previewLayout} content={content} style={{ position: "absolute", inset: 0 }} />
      </div>

      <div className="dtb-layout-adjust__theme">
        <Icon name="palette" size={14} />
        <span>{themeName}</span>
      </div>

      <AdjustSlider
        label={t("bgPicker.layoutTextSize", "Text size")}
        value={adjust.layoutTextScale}
        min={LAYOUT_SCALE_MIN}
        max={LAYOUT_SCALE_MAX}
        step={5}
        format={formatSize(designSizes.text)}
        hint={designSizes.text
          ? t("bgPicker.layoutTextSizeHint", {
            size: designSizes.text,
            defaultValue: "100% is the size set in the theme editor ({{size}} px). Long verses still shrink to fit.",
          })
          : undefined}
        onChange={(v) => set({ layoutTextScale: v })}
      />

      <AdjustSlider
        label={t("bgPicker.layoutLineHeight", "Line height")}
        value={adjust.layoutLineHeight}
        min={LAYOUT_LINE_MIN}
        max={LAYOUT_LINE_MAX}
        step={5}
        format={(v) => `${v}%`}
        onChange={(v) => set({ layoutLineHeight: v })}
      />

      <div className="dtb-icon-segmented dtb-layout-adjust__field dtb-layout-adjust__choice">
        <div className="dtb-setting-info">
          <span className="dtb-position-label">{textAlignLabel}</span>
        </div>
        <div
          className="dtb-icon-segmented__options"
          role="group"
          aria-label={textAlignLabel}
          style={{ "--dtb-icon-segment-count": LAYOUT_HEADING_ALIGNS.length } as CSSProperties}
        >
          {LAYOUT_HEADING_ALIGNS.map((value) => (
            <button
              key={value}
              type="button"
              className={`dtb-icon-segmented__button${textAlign === value ? " dtb-icon-segmented__button--active" : ""}`}
              onClick={() => set({ layoutTextAlign: value })}
              title={alignOptions[value].label}
              aria-label={alignOptions[value].label}
              aria-pressed={textAlign === value}
            >
              <Icon name={alignOptions[value].icon} size={15} />
            </button>
          ))}
        </div>
      </div>

      {canToggleTitle && (
        <div className="dtb-toggle-field dtb-toggle-field--inline dtb-layout-adjust__toggle">
          <div className="dtb-toggle-field__copy">
            <span className="dtb-toggle-field__label">{titleLabel}</span>
          </div>
          <button
            type="button"
            className={`dtb-toggle${titleShown ? " dtb-toggle--on" : ""}`}
            onClick={() => set({ layoutShowTitle: !titleShown })}
            role="switch"
            aria-checked={titleShown}
            aria-label={titleLabel}
          >
            <span className="dtb-toggle__knob" />
          </button>
        </div>
      )}

      {/* The heading's size and alignment sit with its on / off switch. */}
      {canToggleTitle && titleShown && canChooseTitleContent && (
        <div className="dtb-icon-segmented dtb-layout-adjust__field dtb-layout-adjust__choice">
          <div className="dtb-setting-info">
            <span className="dtb-position-label">{titleContentLabel}</span>
          </div>
          <div
            className="dtb-icon-segmented__options"
            role="group"
            aria-label={titleContentLabel}
            style={{ "--dtb-icon-segment-count": TITLE_CONTENT_MODES.length } as CSSProperties}
          >
            {TITLE_CONTENT_MODES.map((mode) => {
              const option = labelOptions.find((o) => o.id === mode);
              const active = titleContentMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  className={`dtb-icon-segmented__button dtb-layout-adjust__choice-btn${active ? " dtb-icon-segmented__button--active" : ""}`}
                  onClick={() => setLabelMode(mode)}
                  title={option?.hint}
                  aria-pressed={active}
                >
                  {option?.label ?? mode}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(titleShown || !canToggleTitle) && (
        <AdjustSlider
          label={referenceLabel}
          value={adjust.layoutRefScale}
          min={LAYOUT_SCALE_MIN}
          max={LAYOUT_SCALE_MAX}
          step={5}
          format={formatSize(designSizes.reference)}
          hint={designSizes.reference
            ? t("bgPicker.layoutRefSizeHint", {
              size: designSizes.reference,
              defaultValue: "100% is the size set in the theme editor ({{size}} px).",
            })
            : undefined}
          onChange={(v) => set({ layoutRefScale: v })}
        />
      )}

      {hasThemeHeading && (titleShown || !canToggleTitle) && (
        <div className="dtb-icon-segmented dtb-layout-adjust__field dtb-layout-adjust__choice">
          <div className="dtb-setting-info">
            <span className="dtb-position-label">{alignLabel}</span>
          </div>
          <div
            className="dtb-icon-segmented__options"
            role="group"
            aria-label={alignLabel}
            style={{ "--dtb-icon-segment-count": LAYOUT_HEADING_ALIGNS.length } as CSSProperties}
          >
            {LAYOUT_HEADING_ALIGNS.map((value) => (
              <button
                key={value}
                type="button"
                className={`dtb-icon-segmented__button${headingAlign === value ? " dtb-icon-segmented__button--active" : ""}`}
                onClick={() => set({ layoutHeadingAlign: value })}
                title={alignOptions[value].label}
                aria-label={alignOptions[value].label}
                aria-pressed={headingAlign === value}
              >
                <Icon name={alignOptions[value].icon} size={15} />
              </button>
            ))}
          </div>
        </div>
      )}

      {isLowerThird && (
        <AdjustSlider
          label={t("bgPicker.layoutPosition", "Move up / down")}
          value={adjust.layoutOffsetY}
          min={LAYOUT_OFFSET_MIN}
          max={LAYOUT_OFFSET_MAX}
          step={4}
          format={(v) => (v === 0 ? t("bgPicker.layoutPositionDefault", "As designed") : `${v < 0 ? "↑" : "↓"} ${Math.abs(v)}px`)}
          onChange={(v) => set({ layoutOffsetY: v })}
        />
      )}

      <button
        type="button"
        className="dtb-layout-adjust__reset"
        disabled={isLayoutAdjustDefault({ ...adjust, layoutShowTitle: titleOverride, layoutHeadingAlign: headingAlignOverride, layoutTextAlign: textAlignOverride })}
        onClick={() => set({ layoutTextScale: 100, layoutRefScale: 100, layoutLineHeight: 100, layoutOffsetY: 0, layoutShowTitle: undefined, layoutHeadingAlign: undefined, layoutTextAlign: undefined })}
      >
        <Icon name="restart_alt" size={14} />
        <span>{t("bgPicker.layoutReset", "Back to the theme's sizes")}</span>
      </button>

      <p className="dtb-layout-adjust__note">
        <Icon name="info" size={13} />
        <span>
          {t(
            "bgPicker.layoutThemeNote",
            "This theme sets its own fonts, colours and effects. To change those, open Themes in the app and click Customize.",
          )}
        </span>
      </p>
    </div>
  );
}
