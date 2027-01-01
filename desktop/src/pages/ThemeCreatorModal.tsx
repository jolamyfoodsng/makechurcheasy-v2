/**
 * ThemeCreatorModal.tsx — Theme Designer V3
 *
 * Full-screen editor with independent Fullscreen + Lower Third variants.
 * 3-panel layout: Theme Library | Live Preview | Theme Settings.
 * Top toolbar with Undo/Redo, variant tabs, sync, and Save/Close.
 */

import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import {
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import type { ChangeEvent } from "react";
import Icon from "../components/Icon";
import { useThemeCreateGate } from "../hooks/useThemeCreateGate";
import {
  X,
  ChevronDown,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  LayoutGrid,
  Plus,
  Undo2,
  Redo2,
  RotateCcw,
  Copy,
  Trash2,
  Save,
  Search,
  Monitor,
  Upload,
  Download,
  Eye,
  Grid3X3,
  ArrowRightLeft,
} from "../components/icons/NativeIcons";
import type {
  BibleTheme,
  BibleThemeCategory,
  BibleThemeSettings,
  BibleThemeRawTemplate,
  LowerThirdSize,
  LowerThirdWidthPreset,
} from "../bible/types";
import { DEFAULT_THEME_SETTINGS } from "../bible/types";
import {
  saveCustomTheme,
  getCustomThemes,
  deleteCustomTheme,
} from "../bible/bibleDb";
import { addBibleFavorite } from "../services/favoriteThemes";
import { getAllMedia } from "../library/libraryDb";
import { BACKGROUND_PATTERNS } from "../library/backgroundAssets";
import type { MediaItem } from "../library/libraryTypes";
import {
  downloadTemplateVideoToLibrary,
  fetchTemplateVideos,
  type TemplateVideoAsset,
} from "../services/templateVideos";
import { saveLibraryMediaFile, MEDIA_FILE_ACCEPT } from "../library/MediaTab";
import { findMissingReferenceItems, getCopyImportedMediaPreference, importMediaPaths, isTauriRuntime, mediaKindForPath, pickMediaPaths, relinkReferenceItem } from "../library/mediaReferences";
import { COMMON_IMAGE_EXTENSIONS, COMMON_VIDEO_EXTENSIONS } from "../services/mediaValidation";
import { useAuth } from "../contexts/AuthContext";
import { getRemainingImageSlots, getRemainingVideoSlots, getUserPlanLimits } from "../services/licenseService";
import { capToPlanRoom, planLimitReason } from "../themes/layout/editor/mediaUpload";
import type { LayerMediaAddResult } from "../themes/layout/editor/LayerPanel";
import { resolveOverlayAssetUrl } from "../services/overlayUrl";
import { getBibleThemePreviewHtml } from "../bible/bibleThemes";
import { LAYOUT_PRESET_THEMES } from "../themes/layout/presetThemes";
import { BLANK_FULLSCREEN, BLANK_LOWER_THIRD } from "../themes/layout/blankTheme";
import { fullscreenFromLowerThird, lowerThirdFromFullscreen } from "../themes/layout/companions";
import ThemeLayoutPreview from "../themes/layout/ThemeLayoutPreview";
import ModalDialog from "../components/ModalDialog";
import { exportThemeBundle, importThemeFile } from "../themes/themeBundle";
import LayerPanel from "../themes/layout/editor/LayerPanel";
import LayerCanvasOverlay from "../themes/layout/editor/LayerCanvasOverlay";
import { continuesLastEdit, historyShortcut, isTextEntryTarget, type LastEdit } from "../themes/layout/editor/editHistory";
import { isMacPlatform } from "../studio/shortcuts";
import {
  alignLayerPatch, applyLayerPatches, autoCentrePatches, duplicateLayer, getLayer, isBackdropLayer, moveLayer, moveLayerTo,
  moveLayersPatches, removeLayer, updateLayer, type AlignHow, type LayerRect,
} from "../themes/layout/editor/layoutOps";
import LayerContextMenu from "../themes/layout/editor/LayerContextMenu";
import type { ThemeContent, ThemeLayer, ThemeLayout } from "../themes/layout/types";
import { SectionHelp } from "../themes/layout/editor/editorHelp";
import { fuzzyFilter } from "../services/fuzzySearch";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type VariantType = "fullscreen" | "lower-third";

type BackgroundPickerTab =
  | "my-images"
  | "my-videos"
  | "patterns"
  | "color"
  | "transparent";

type InspectorTab =
  | "text"
  | "background"
  | "position"
  | "effects";

interface PreviewOptions {
  showVerse: boolean;
  showRef: boolean;
  abbreviateBooks: boolean;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** What the layer editor previews: a verse, a song section or a sermon note. */
const LAYER_PREVIEW_SAMPLES: Record<"verse" | "song" | "note", { label: string; content: ThemeContent }> = {
  verse: {
    get label() { return i18n.t("ui.verse"); },
    content: {
      get text() { return i18n.t("ui.16ForGodSoLovedTheWorld"); },
      reference: "John 3:16 (NKJV)",
    },
  },
  song: {
    get label() { return i18n.t("ui.song"); },
    content: { get text() { return i18n.t("ui.amazingGraceHowSweetTheSoundThat"); }, reference: "Amazing Grace · Verse 1", lineCount: 1 },
  },
  note: {
    get label() { return i18n.t("ui.note"); },
    content: { get text() { return i18n.t("ui.faithGrowsWhenWeActOnWhat"); }, reference: "Point 1", lineCount: 1 },
  },
};

type LayerSampleKey = keyof typeof LAYER_PREVIEW_SAMPLES;
const LAYER_SAMPLE_TEXT_KEY = "mce-theme-editor-sample-text";

/** The user's own preview words (per sample), kept between visits. */
function loadCustomLayerSamples(): Partial<Record<LayerSampleKey, { text: string; reference: string }>> {
  try {
    const raw = localStorage.getItem(LAYER_SAMPLE_TEXT_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

const CATEGORY_OPTIONS: Array<{ value: BibleThemeCategory; label: string; icon: string }> = [
  { value: "bible", get label() { return i18n.t("ui.bible"); }, icon: "auto_stories" },
  { value: "worship", get label() { return i18n.t("ui.worship"); }, icon: "music_note" },
  { value: "general", get label() { return i18n.t("ui.general"); }, icon: "dashboard" },
];

const FONT_FAMILIES = [
  '"CMG Sans", sans-serif',
  '"Montserrat", sans-serif',
  '"Poppins", sans-serif',
  '"Lora", serif',
  '"Merriweather", serif',
  "Georgia, serif",
  "system-ui, sans-serif",
];

const FONT_FAMILY_LABELS: Record<string, string> = {
  '"CMG Sans", sans-serif': "CMG Sans",
  '"Montserrat", sans-serif': "Montserrat",
  '"Inter", sans-serif': "Inter",
  '"Playfair Display", serif': "Playfair Display",
  '"Lora", serif': "Lora",
  '"Merriweather", serif': "Merriweather",
  '"Roboto", sans-serif': "Roboto",
  '"Open Sans", sans-serif': "Open Sans",
  '"Poppins", sans-serif': "Poppins",
  '"Oswald", sans-serif': "Oswald",
  '"Raleway", sans-serif': "Raleway",
  '"Bebas Neue", sans-serif': "Bebas Neue",
  '"DM Sans", sans-serif': "DM Sans",
  '"Source Serif 4", serif': "Source Serif 4",
  '"Libre Baskerville", serif': "Libre Baskerville",
  "Georgia, serif": "Georgia",
  "system-ui, sans-serif": "System",
};

const BACKGROUND_PICKER_TABS: Array<{ value: BackgroundPickerTab; label: string }> = [
  { value: "my-images", get label() { return i18n.t("ui.images"); } },
  { value: "my-videos", get label() { return i18n.t("ui.videos"); } },
  { value: "patterns", get label() { return i18n.t("ui.patterns"); } },
  { value: "color", get label() { return i18n.t("ui.color"); } },
  { value: "transparent", get label() { return i18n.t("ui.transparent"); } },
];

const BACKGROUND_COLOR_SWATCHES = [
  "#000000",
  "#0F1115",
  "#181D29",
  "#1B2D57",
  "#1D4ED8",
  "#FFFFFF",
  "#2D4A3E",
  "#3A516D",
  "#8B4513",
  "#4A2C2A",
];

const LT_WIDTHS: Array<{ value: LowerThirdWidthPreset; label: string; reduction: number }> = [
  { value: "full", get label() { return i18n.t("ui.full"); }, reduction: 0 },
  { value: "sm", label: "SM", reduction: 120 },
  { value: "md", label: "MD", reduction: 240 },
  { value: "lg", label: "LG", reduction: 360 },
  { value: "xl", label: "XL", reduction: 520 },
  { value: "xxl", label: "XXL", reduction: 680 },
];

const SIMPLE_LT_WIDTHS: Array<{ value: LowerThirdWidthPreset; label: string }> = [
  { value: "full", get label() { return i18n.t("ui.wide"); } },
  { value: "md", get label() { return i18n.t("ui.medium"); } },
  { value: "xl", get label() { return i18n.t("ui.compact"); } },
];

const SIMPLE_LT_SIZES: Array<{ value: LowerThirdSize; label: string }> = [
  { value: "small", get label() { return i18n.t("ui.small"); } },
  { value: "medium", get label() { return i18n.t("ui.normal"); } },
  { value: "big", get label() { return i18n.t("ui.large"); } },
];

const LT_WIDTH_REDUCTION = LT_WIDTHS.reduce<Record<LowerThirdWidthPreset, number>>(
  (acc, option) => {
    acc[option.value] = option.reduction;
    return acc;
  },
  { full: 0, sm: 120, md: 240, lg: 360, xl: 520, xxl: 680 }
);

const OBS_CANVAS_WIDTH = 1920;
const LT_MIN_WIDTH = 480;

const INSPECTOR_TABS: Array<{ key: InspectorTab; label: string }> = [
  { key: "text", get label() { return i18n.t("ui.text"); } },
  { key: "background", get label() { return i18n.t("ui.background"); } },
  { key: "position", get label() { return i18n.t("ui.position"); } },
  { key: "effects", get label() { return i18n.t("ui.effects"); } },
];

const SAMPLE_CONTENT: Record<
  BibleThemeCategory,
  { verse: string; ref: string; refAbbr: string; verseShort: string }
> = {
  bible: {
    verse: "\u201CFor God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.\u201D",
    ref: "John 3:16 (KJV)",
    refAbbr: "Jn 3:16 (KJV)",
    verseShort: "\u201CFor God so loved the world, that he gave his only begotten Son\u2026\u201D",
  },
  worship: {
    verse: "Amazing grace, how sweet the sound\nThat saved a wretch like me\nI once was lost, but now I\u2019m found\nWas blind, but now I see",
    ref: "Amazing Grace \u2014 John Newton",
    refAbbr: "Amazing Grace \u2014 John Newton",
    verseShort: "Amazing grace, how sweet the sound\nThat saved a wretch like me\u2026",
  },
  general: {
    verse: "Join us this Sunday for a special time of worship and fellowship. All are welcome!",
    ref: "Sunday Service \u2014 10:30 AM",
    refAbbr: "Sunday Service \u2014 10:30 AM",
    verseShort: "Join us this Sunday for a special time\u2026",
  },
};

const DEFAULT_PREVIEW_OPTIONS: PreviewOptions = {
  showVerse: true,
  showRef: true,
  abbreviateBooks: false,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function uid(): string {
  return `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function getLowerThirdLayout(settings: BibleThemeSettings, canvasWidth = OBS_CANVAS_WIDTH) {
  const safeArea = Math.max(0, Number(settings.safeArea) || 40);
  const paddedWidth = Math.max(LT_MIN_WIDTH, canvasWidth - safeArea * 2);
  const requestedReduction = LT_WIDTH_REDUCTION[settings.lowerThirdWidthPreset || "md"] ?? 0;
  const maxReduction = Math.max(0, paddedWidth - LT_MIN_WIDTH);
  const reduction = clamp(requestedReduction, 0, maxReduction);
  const barWidth = Math.max(LT_MIN_WIDTH, paddedWidth - reduction);
  const freeSpace = Math.max(0, paddedWidth - barWidth);

  let minOffset = 0;
  let maxOffset = 0;

  if (settings.lowerThirdPosition === "center") {
    minOffset = -freeSpace / 2;
    maxOffset = freeSpace / 2;
  } else if (settings.lowerThirdPosition === "right") {
    minOffset = -freeSpace;
    maxOffset = 0;
  } else {
    minOffset = 0;
    maxOffset = freeSpace;
  }

  return {
    safeArea,
    paddedWidth,
    reduction,
    barWidth,
    freeSpace,
    justify:
      settings.lowerThirdPosition === "center"
        ? "center"
        : settings.lowerThirdPosition === "right"
          ? "flex-end"
          : "flex-start",
    minOffset: Math.round(minOffset),
    maxOffset: Math.round(maxOffset),
    offsetX: Math.round(clamp(Number(settings.lowerThirdOffsetX) || 0, minOffset, maxOffset)),
  };
}

function normalizeThemeSettings(settings: BibleThemeSettings): BibleThemeSettings {
  const normalized = {
    ...settings,
    lowerThirdPosition: settings.lowerThirdPosition || "center",
    lowerThirdWidthPreset: settings.lowerThirdWidthPreset || "md",
    lineHeight: clamp(Number(settings.lineHeight) || 1.6, 1, 3),
  };
  const layout = getLowerThirdLayout(normalized);
  return {
    ...normalized,
    lowerThirdOffsetX: layout.offsetX,
  };
}

function normalizeCategories(values: Array<BibleThemeCategory | null | undefined>): BibleThemeCategory[] {
  const ordered = CATEGORY_OPTIONS.map((option) => option.value);
  const set = new Set<BibleThemeCategory>();
  for (const value of values) {
    if (value && ordered.includes(value)) {
      set.add(value);
    }
  }
  // A theme with no category is for every area; it used to default to Bible only, which
  // kept new themes out of Worship and Notes.
  if (set.size === 0) for (const value of ordered) set.add(value);
  return ordered.filter((value) => set.has(value));
}

function resolveMediaPreviewSrc(item: MediaItem): string {
  if (item.url) return item.url;
  if (item.filePath) return resolveOverlayAssetUrl(item.filePath);
  return "";
}

/** A new theme starts as a black layer theme, like the ready-made ones: every piece is selectable. */
function defaultSettingsForVariant(variant: VariantType): BibleThemeSettings {
  return {
    ...DEFAULT_THEME_SETTINGS,
    layout: variant === "fullscreen" ? BLANK_FULLSCREEN : BLANK_LOWER_THIRD,
  };
}

// ---------------------------------------------------------------------------
// TemplateVideoPreview sub-component
// ---------------------------------------------------------------------------

/**
 * Cloud template videos are full-size files with no poster frame, so the grid
 * never streams them by itself. A still (the saved thumbnail once downloaded)
 * is shown, and only the one tile under the pointer plays.
 */
function TemplateVideoPreview({ asset, poster, playing }: { asset: TemplateVideoAsset; poster?: string; playing: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (!playing) setFailed(false); }, [playing]);

  if (playing && !failed) {
    return (
      <video
        src={asset.videoUrl}
        poster={poster}
        muted
        loop
        autoPlay
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
    );
  }
  if (poster) return <img src={poster} alt={asset.fileName} loading="lazy" decoding="async" />;
  return (
    <div className="tc-template-video-placeholder" style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Icon name={failed ? "videocam_off" : "videocam"} size={24} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Preview HTML builders
// ---------------------------------------------------------------------------

function buildFullscreenPreviewHtml(settings: BibleThemeSettings, category: BibleThemeCategory, _opts: PreviewOptions): string {
  const content = SAMPLE_CONTENT[category] || SAMPLE_CONTENT.bible;
  const shadowCss = settings.textShadow && settings.textShadow !== "none" ? `text-shadow: ${settings.textShadow};` : "";
  const outlineCss = settings.textOutline ? `-webkit-text-stroke: ${settings.textOutlineWidth || 4}px ${settings.textOutlineColor || "#000000"};` : "";
  const transformCss = settings.textTransform && settings.textTransform !== "none" ? `text-transform: ${settings.textTransform};` : "";
  const alignCss = `text-align: ${settings.textAlign || "center"};`;
  const shadeCss = settings.fullscreenShadeEnabled
    ? `background: ${settings.fullscreenShadeColor || "#000000"}; opacity: ${settings.fullscreenShadeOpacity ?? 0.42}; position: absolute; inset: 0;`
    : "";

  let bgHtml = "";
  if (settings.backgroundVideo) {
    bgHtml = `<video src="${settings.backgroundVideo}" autoplay loop muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:${settings.backgroundOpacity ?? 1};"></video>`;
  } else if (settings.backgroundImage) {
    bgHtml = `<div class="bg" style="position:absolute;inset:0;background-image:url('${settings.backgroundImage}');background-size:cover;background-position:center;opacity:${settings.backgroundOpacity ?? 1};"></div>`;
  } else if (settings.backgroundPattern) {
    const patUrl = settings.backgroundPattern.startsWith("data:") || settings.backgroundPattern.startsWith("http")
      ? `url('${settings.backgroundPattern}')`
      : settings.backgroundPattern;
    const baseColor = settings.backgroundColor && settings.backgroundColor !== "transparent" ? settings.backgroundColor : "#0B1426";
    bgHtml = `<div class="bg" style="position:absolute;inset:0;background-color:${baseColor};background-image:${patUrl};background-repeat:repeat;opacity:${settings.backgroundOpacity ?? 1};"></div>`;
  } else if (settings.backgroundColor && settings.backgroundColor !== "transparent") {
    if (settings.backgroundColorEnd) {
      const angle = settings.bgGradientAngle ?? 135;
      bgHtml = `<div class="bg" style="position:absolute;inset:0;background:linear-gradient(${angle}deg, ${settings.backgroundColor}, ${settings.backgroundColorEnd});opacity:${settings.backgroundOpacity ?? 1};"></div>`;
    } else {
      bgHtml = `<div class="bg" style="position:absolute;inset:0;background-color:${settings.backgroundColor};opacity:${settings.backgroundOpacity ?? 1};"></div>`;
    }
  } else {
    bgHtml = `<div class="bg" style="position:absolute;inset:0;background-color:#0B1426;"></div>`;
  }

  const refAlign = settings.refTextAlign === "match" ? settings.textAlign : settings.refTextAlign;
  const refSpacing = settings.refSpacing ?? 24;
  const refMarginTop = settings.refPosition === "top" ? `0 0 ${refSpacing}px 0` : `${refSpacing}px 0 0 0`;
  const refBgCss = settings.referenceBackgroundEnabled
    ? (() => {
      const bg = settings.referenceBackgroundColor || "#F4D17B";
      const r = settings.referenceBackgroundRadius ?? 12;
      if (settings.referenceBackgroundStyle === "pill") return `background:${bg};border-radius:999px;padding:4px 16px;display:inline-block;`;
      if (settings.referenceBackgroundStyle === "outline") return `border:1px solid ${bg};border-radius:${r}px;padding:4px 16px;display:inline-block;`;
      return `background:${bg};border-radius:${r}px;padding:4px 16px;display:inline-block;`;
    })()
    : "";
  const refHtmlTop = settings.refPosition === "top"
    ? `<p class="reference" style="margin:${refMarginTop};${refBgCss}">${content.ref}</p>`
    : "";
  const refHtmlBottom = settings.refPosition === "bottom"
    ? `<p class="reference" style="margin:${refMarginTop};${refBgCss}">${content.ref}</p>`
    : "";

  return `<!DOCTYPE html><html><head><style>
@import url('/fonts/google/google-fonts.css');
@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700;900&family=Playfair+Display:ital,wght@0,400;0,700;0,900;1,400&family=Montserrat:ital,wght@0,300;0,400;0,700;0,900;1,400&family=Inter:wght@300;400;600;700;900&display=swap');
*{margin:0;padding:0;box-sizing:border-box}
body{width:1920px;height:1080px;overflow:hidden;font-family:${settings.fontFamily || "Inter, sans-serif"};${alignCss}}
.bg{position:absolute;inset:0;}
.shade{${shadeCss}}
.content{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:${settings.padding || 80}px;${alignCss}}
.verse{font-size:${settings.fontSize ? settings.fontSize / 2 : 48}px;font-weight:${settings.fontWeight || "normal"};font-style:${settings.fontStyle || "normal"};color:${settings.fontColor || "#FFFFFF"};line-height:${settings.lineHeight || 1.5};${shadowCss}${outlineCss}${transformCss}}
.reference{font-size:${settings.refFontSize ? settings.refFontSize / 2 : 24}px;font-weight:${settings.refFontWeight === "light" ? "300" : (settings.refFontWeight || "bold")};color:${settings.refFontColor || "#FACC15"};text-transform:${settings.refTextTransform !== "none" ? (settings.refTextTransform || "none") : "none"};text-align:${refAlign || "center"};letter-spacing:${settings.refLetterSpacing || 0}px;opacity:${settings.refOpacity ?? 1}}
</style></head><body>
${bgHtml}
<div class="shade"></div>
<div class="content">
  ${refHtmlTop}
  <p class="verse">${content.verse}</p>
  ${refHtmlBottom}
</div>
</body></html>`;
}

function buildLowerThirdPreviewHtml(settings: BibleThemeSettings, _category: BibleThemeCategory, _opts: PreviewOptions): string {
  const content = SAMPLE_CONTENT.bible;
  const shadowCss = settings.textShadow && settings.textShadow !== "none" ? `text-shadow: ${settings.textShadow};` : "";
  const outlineCss = settings.textOutline ? `-webkit-text-stroke: ${settings.textOutlineWidth || 4}px ${settings.textOutlineColor || "#000000"};` : "";
  const transformCss = settings.textTransform && settings.textTransform !== "none" ? `text-transform: ${settings.textTransform};` : "";
  const alignCss = `text-align: ${settings.textAlign || "center"};`;
  const boxBg = settings.boxBackgroundImage
    ? `background-image: url('${settings.boxBackgroundImage}'); background-size: cover; background-position: center;`
    : settings.boxBackground && settings.boxBackground !== "transparent"
      ? `background-color: ${settings.boxBackground};`
      : "background: rgba(15, 23, 42, 0.85);";
  const isFullWidth = settings.lowerThirdWidthPreset === "full";
  const borderRadius = isFullWidth ? 0 : (settings.borderRadius ?? 16);
  const ltHeight = settings.lowerThirdHeight ? `height: ${settings.lowerThirdHeight}px;` : "";
  const refFontFam = settings.refFontFamily ? `font-family: ${settings.refFontFamily};` : "";

  const refAlign = settings.refTextAlign === "match" ? settings.textAlign : settings.refTextAlign;
  const refSpacing = settings.refSpacing ?? 16;
  const refMargin = settings.refPosition === "top" ? `0 0 ${refSpacing}px 0` : `${refSpacing}px 0 0 0`;
  const refBgCss = settings.referenceBackgroundEnabled
    ? (() => {
      const bg = settings.referenceBackgroundColor || "#000000";
      const r = settings.referenceBackgroundRadius ?? 4;
      if (settings.referenceBackgroundStyle === "pill") return `background:${bg};border-radius:999px;padding:5px 18px;display:inline-block;`;
      if (settings.referenceBackgroundStyle === "outline") return `border:1.5px solid ${bg};border-radius:${r}px;padding:5px 16px;display:inline-block;background:transparent;`;
      return `background:${bg};border-radius:${r}px;padding:5px 16px;display:inline-block;`;
    })()
    : "";
  const refSelfAlign = refAlign === "right" ? "flex-end" : refAlign === "left" ? "flex-start" : "center";
  const refHtml = `<div style="display:flex;justify-content:${refSelfAlign};width:100%;"><p class="reference" style="margin:${refMargin};${refBgCss}${refFontFam}">${content.refAbbr}</p></div>`;

  // Placement styles
  let positionStyle = "left: 50%; transform: translateX(-50%);";
  if (isFullWidth) {
    positionStyle = "left: 0; right: 0; bottom: 0; width: 100%; max-width: 100%; border-radius: 0;";
  } else if (settings.lowerThirdPosition === "left") {
    positionStyle = `left: ${settings.safeArea || 40}px; right: auto; transform: none;`;
  } else if (settings.lowerThirdPosition === "right") {
    positionStyle = `right: ${settings.safeArea || 40}px; left: auto; transform: none;`;
  }

  // Width preset
  let widthLimit = "max-width: 1500px;";
  if (isFullWidth) {
    widthLimit = "max-width: 100%; width: 100%;";
  } else if (settings.lowerThirdWidthPreset === "sm") {
    widthLimit = "max-width: 900px;";
  } else if (settings.lowerThirdWidthPreset === "md") {
    widthLimit = "max-width: 1100px;";
  } else if (settings.lowerThirdWidthPreset === "lg") {
    widthLimit = "max-width: 1450px;";
  } else if (settings.lowerThirdWidthPreset === "xl") {
    widthLimit = "max-width: 1650px;";
  }

  // Cyan wave / top glow accent banner if full width
  const isCyanWave = isFullWidth && (settings.boxBackground.toLowerCase().includes("0a1838") || settings.boxBackground.toLowerCase().includes("0a193b"));
  const waveTopHtml = isCyanWave
    ? `<div style="position:absolute;top:0;left:0;right:0;height:4px;background:linear-gradient(90deg, #0284C7 0%, #22D3EE 30%, #38BDF8 70%, #0284C7 100%);box-shadow:0 0 16px rgba(34,211,238,0.65), 0 0 30px rgba(6,182,212,0.4);"></div>`
    : "";

  return `<!DOCTYPE html><html><head><style>
@import url('/fonts/google/google-fonts.css');
@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700;900&family=Playfair+Display:ital,wght@0,400;0,700;0,900;1,400&family=Montserrat:ital,wght@0,300;0,400;0,700;0,900;1,400&family=Inter:wght@300;400;600;700;900&display=swap');
*{margin:0;padding:0;box-sizing:border-box}
body{width:1920px;height:1080px;overflow:hidden;font-family:${settings.fontFamily || "Inter, sans-serif"};background:transparent}
.lt{position:absolute;bottom:${isFullWidth ? 0 : 36}px;${positionStyle}width:calc(100% - ${(settings.safeArea || 40) * 2}px);${widthLimit}padding:${settings.padding || 24}px 36px;${boxBg}border-radius:${borderRadius}px;border:1px solid rgba(255,255,255,0.12);box-shadow:0 20px 50px rgba(0,0,0,0.45);${ltHeight}display:flex;flex-direction:column;justify-content:center;position:relative;overflow:hidden;}
.verse{font-size:${settings.fontSize ? settings.fontSize / 2 : 36}px;font-weight:${settings.fontWeight || "normal"};font-style:${settings.fontStyle || "normal"};color:${settings.fontColor || "#FFFFFF"};line-height:${settings.lineHeight || 1.3};${shadowCss}${outlineCss}${transformCss}${alignCss}}
.reference{font-size:${settings.refFontSize ? settings.refFontSize / 2 : 20}px;font-weight:${settings.refFontWeight === "light" ? "300" : (settings.refFontWeight || "bold")};color:${settings.refFontColor || "#FACC15"};text-transform:${settings.refTextTransform !== "none" ? (settings.refTextTransform || "none") : "none"};text-align:${refAlign || "left"};letter-spacing:${settings.refLetterSpacing || 0}px;opacity:${settings.refOpacity ?? 1}}
</style></head><body>
<div class="lt">
  ${waveTopHtml}
  ${settings.refPosition === "top" ? refHtml : ""}
  <p class="verse">${content.verse}</p>
  ${settings.refPosition === "bottom" ? refHtml : ""}
</div>
</body></html>`;
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface Props {
  onClose: () => void;
  onSaved?: (theme: BibleTheme) => void;
  editTheme?: BibleTheme | null;
  initialCategory?: BibleThemeCategory;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ThemeCreatorModal({ onClose, onSaved, editTheme, initialCategory }: Props) {
  const { t: tr } = useTranslation();
  const isEditing = !!editTheme;
  const themeGate = useThemeCreateGate();
  const { user } = useAuth();

  // Hide the app sidebar while this modal is open
  useEffect(() => {
    const sidebar = document.querySelector(".sidebar") as HTMLElement | null;
    const main = document.querySelector(".app-main") as HTMLElement | null;
    if (sidebar) sidebar.style.display = "none";
    if (main) main.style.marginLeft = "0";
    return () => {
      if (sidebar) sidebar.style.display = "";
      if (main) main.style.marginLeft = "";
    };
  }, []);

  // ── Variant state ──
  const [activeVariant, setActiveVariant] = useState<VariantType>(
    editTheme?.templateType === "lower-third" ? "lower-third" : "fullscreen"
  );
  // Every theme has both looks — full screen and lower third.
  const enabledVariants = useMemo(() => new Set<VariantType>(["fullscreen", "lower-third"]), []);

  // ── Per-variant settings ──
  const initFsSettings = useMemo(() => {
    if (editTheme?.variants?.fullscreen) {
      return normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, ...editTheme.variants.fullscreen.settings });
    }
    if (editTheme?.templateType === "fullscreen" && editTheme?.settings) {
      return normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, ...editTheme.settings });
    }
    return defaultSettingsForVariant("fullscreen");
  }, []);

  const initLtSettings = useMemo(() => {
    if (editTheme?.variants?.lowerThird) {
      return normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, ...editTheme.variants.lowerThird.settings });
    }
    if (editTheme?.templateType === "lower-third" && editTheme?.settings) {
      return normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, ...editTheme.settings });
    }
    return defaultSettingsForVariant("lower-third");
  }, []);

  const [fullscreenSettings, setFullscreenSettings] = useState<BibleThemeSettings>(initFsSettings);
  const [lowerThirdSettings, setLowerThirdSettings] = useState<BibleThemeSettings>(initLtSettings);
  const [fullscreenRawTemplate, setFullscreenRawTemplate] = useState<BibleThemeRawTemplate | null>(
    editTheme?.variants?.fullscreen?.rawTemplate ?? (editTheme?.templateType === "fullscreen" ? editTheme?.rawTemplate ?? null : null)
  );
  const [lowerThirdRawTemplate, setLowerThirdRawTemplate] = useState<BibleThemeRawTemplate | null>(
    editTheme?.variants?.lowerThird?.rawTemplate ?? (editTheme?.templateType === "lower-third" ? editTheme?.rawTemplate ?? null : null)
  );

  // Derived: current active settings for the inspector/preview
  const settings = activeVariant === "fullscreen" ? fullscreenSettings : lowerThirdSettings;
  const activeRawTemplate = activeVariant === "fullscreen" ? fullscreenRawTemplate : lowerThirdRawTemplate;

  const setActiveSettings = useCallback((partial: BibleThemeSettings | ((prev: BibleThemeSettings) => BibleThemeSettings)) => {
    if (activeVariant === "fullscreen") {
      setFullscreenSettings((prev) => typeof partial === "function" ? partial(prev) : partial);
    } else {
      setLowerThirdSettings((prev) => typeof partial === "function" ? partial(prev) : partial);
    }
  }, [activeVariant]);

  // ── Core state ──
  const [saving, setSaving] = useState(false);
  const [baselineEpoch, setBaselineEpoch] = useState(0);
  const [name, setName] = useState(editTheme?.name || "");
  const [description] = useState(editTheme?.description || "");
  const [categories, setCategories] = useState<BibleThemeCategory[]>(
    () => normalizeCategories(editTheme?.categories || (initialCategory ? [initialCategory] : []))
  );

  // ── Undo / Redo (per variant) ──
  const undoStackRef = useRef<BibleThemeSettings[]>([]);
  const redoStackRef = useRef<BibleThemeSettings[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  // The settings on screen, readable without waiting for a render (rapid edits chain on it).
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const lastEditRef = useRef<LastEdit | null>(null);

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current[undoStackRef.current.length - 1];
    if (!prev) return;
    undoStackRef.current = undoStackRef.current.slice(0, -1);
    redoStackRef.current = [...redoStackRef.current, settingsRef.current];
    lastEditRef.current = null;
    settingsRef.current = prev;
    setActiveSettings(prev);
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(true);
  }, [setActiveSettings]);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current[redoStackRef.current.length - 1];
    if (!next) return;
    redoStackRef.current = redoStackRef.current.slice(0, -1);
    undoStackRef.current = [...undoStackRef.current, settingsRef.current];
    lastEditRef.current = null;
    settingsRef.current = next;
    setActiveSettings(next);
    setCanUndo(true);
    setCanRedo(redoStackRef.current.length > 0);
  }, [setActiveSettings]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const action = historyShortcut(e);
      // In a text field the field's own undo wins.
      if (!action || e.isComposing || isTextEntryTarget(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (action === "undo") handleUndo();
      else handleRedo();
    };
    // Capture phase, so nothing else on the page can swallow the shortcut first.
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [handleUndo, handleRedo]);

  // ── Variant Management ──

  const handleSwitchVariant = useCallback((variant: VariantType) => {
    setActiveVariant(variant);
    undoStackRef.current = [];
    redoStackRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
  }, []);

  const handleSyncVariant = useCallback(() => {
    const source = activeVariant === "fullscreen" ? fullscreenSettings : lowerThirdSettings;
    if (source.layout) {
      // Layer themes: rebuild the other look from this one's colours, fonts and labels.
      if (activeVariant === "fullscreen") {
        setLowerThirdSettings(normalizeThemeSettings({ ...lowerThirdSettings, layout: lowerThirdFromFullscreen(source.layout) }));
      } else {
        setFullscreenSettings(normalizeThemeSettings({ ...fullscreenSettings, layout: fullscreenFromLowerThird(source.layout) }));
      }
      return;
    }
    if (activeVariant === "fullscreen") {
      const ltLayout = {
        boxBackground: lowerThirdSettings.boxBackground,
        boxOpacity: lowerThirdSettings.boxOpacity,
        boxBackgroundImage: lowerThirdSettings.boxBackgroundImage,
        borderRadius: lowerThirdSettings.borderRadius,
        lowerThirdSize: lowerThirdSettings.lowerThirdSize,
        lowerThirdPosition: lowerThirdSettings.lowerThirdPosition,
        lowerThirdHeight: lowerThirdSettings.lowerThirdHeight,
        lowerThirdWidthPreset: lowerThirdSettings.lowerThirdWidthPreset,
        lowerThirdOffsetX: lowerThirdSettings.lowerThirdOffsetX,
        padding: lowerThirdSettings.padding,
        safeArea: lowerThirdSettings.safeArea,
      };
      setLowerThirdSettings(normalizeThemeSettings({ ...source, ...ltLayout }));
    } else {
      const fsLayout = {
        padding: fullscreenSettings.padding,
        safeArea: fullscreenSettings.safeArea,
        borderRadius: 0,
      };
      setFullscreenSettings(normalizeThemeSettings({ ...source, ...fsLayout }));
    }
  }, [activeVariant, fullscreenSettings, lowerThirdSettings]);

  // ── Theme Library ──
  const [themeLibrary, setThemeLibrary] = useState<BibleTheme[]>([]);
  const [librarySearch, setLibrarySearch] = useState("");
  // "My themes" are the ones made here; "Built-in" ships with the app.
  const [libraryTab, setLibraryTab] = useState<"mine" | "builtin">(editTheme && editTheme.source !== "builtin" ? "mine" : "builtin");

  const loadThemeLibrary = useCallback(async () => {
    try {
      const customThemes = await getCustomThemes();
      setThemeLibrary([...LAYOUT_PRESET_THEMES, ...customThemes]);
    } catch {
      setThemeLibrary([...LAYOUT_PRESET_THEMES]);
    }
  }, []);

  useEffect(() => {
    loadThemeLibrary();
  }, [loadThemeLibrary]);

  /** The layout a library card shows: its look for the format being edited, else its own. */
  const cardLayout = useCallback((theme: BibleTheme) => {
    const variant = activeVariant === "fullscreen" ? theme.variants?.fullscreen : theme.variants?.lowerThird;
    return variant?.settings?.layout ?? theme.settings.layout;
  }, [activeVariant]);
  const [previewTheme, setPreviewTheme] = useState<BibleTheme | null>(null);

  const filteredThemes = useMemo(() => {
    // Layout themes are listed in both variants; picking one switches to its format.
    let list = themeLibrary
      .filter((t) => (libraryTab === "builtin") === (t.source === "builtin"))
      .filter((t) => t.templateType === activeVariant || Boolean(t.settings.layout));
    if (librarySearch.trim()) {
      list = fuzzyFilter(list, librarySearch, (t) => [t.name, t.description ?? ""]);
    }
    return list;
  }, [themeLibrary, librarySearch, activeVariant, libraryTab]);

  const handleLoadTheme = useCallback((theme: BibleTheme) => {
    const fsVariant = theme.variants?.fullscreen;
    const ltVariant = theme.variants?.lowerThird;
    if (fsVariant && ltVariant) {
      setFullscreenSettings(normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, ...fsVariant.settings }));
      setFullscreenRawTemplate(fsVariant.rawTemplate || null);
      setLowerThirdSettings(normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, ...ltVariant.settings }));
      setLowerThirdRawTemplate(ltVariant.rawTemplate || null);
      if (theme.name) setName(theme.name);
      if (theme.categories) setCategories(normalizeCategories(theme.categories));
      undoStackRef.current = [];
      redoStackRef.current = [];
      setCanUndo(false);
      setCanRedo(false);
      setBaselineEpoch((n) => n + 1);
      return;
    }
    const incomingSettings = normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, ...theme.settings });
    const incomingRawTemplate = theme.rawTemplate || null;
    const layoutFormat = theme.settings.layout?.format;
    const targetVariant: VariantType = layoutFormat ?? activeVariant;
    if (layoutFormat && layoutFormat !== activeVariant) setActiveVariant(layoutFormat);
    if (targetVariant === "fullscreen") {
      setFullscreenSettings(incomingSettings);
      setFullscreenRawTemplate(incomingRawTemplate);
    } else {
      setLowerThirdSettings(incomingSettings);
      setLowerThirdRawTemplate(incomingRawTemplate);
    }
    if (theme.name) setName(theme.name);
    if (theme.categories) setCategories(normalizeCategories(theme.categories));
    undoStackRef.current = [];
    redoStackRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    setBaselineEpoch((n) => n + 1);
  }, [activeVariant]);

  /**
   * Clicking a theme in the library swaps in its look for ONE format only — the
   * look on screen (or the theme's own format when it has only the other one).
   * The other look, the name and the categories stay as they are, and the swap
   * is an edit like any other: Undo brings the old look back, and closing asks to save.
   */
  const handlePickLibraryTheme = useCallback((theme: BibleTheme) => {
    const lookFor = (variant: VariantType) => {
      const v = variant === "fullscreen" ? theme.variants?.fullscreen : theme.variants?.lowerThird;
      if (v?.settings) return { settings: v.settings, rawTemplate: v.rawTemplate ?? null };
      if (theme.templateType === variant && theme.settings) return { settings: theme.settings, rawTemplate: theme.rawTemplate ?? null };
      return null;
    };
    const ownFormat: VariantType = theme.settings?.layout?.format ?? (theme.templateType === "lower-third" ? "lower-third" : "fullscreen");
    const target: VariantType = lookFor(activeVariant) ? activeVariant : ownFormat;
    const look = lookFor(target) ?? { settings: theme.settings, rawTemplate: theme.rawTemplate ?? null };
    const next = normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, ...look.settings });
    const before = target === "fullscreen" ? fullscreenSettings : lowerThirdSettings;

    if (target !== activeVariant) handleSwitchVariant(target); // clears the other format's history
    undoStackRef.current = [...undoStackRef.current.slice(-49), before];
    redoStackRef.current = [];
    lastEditRef.current = null;
    if (target === activeVariant) settingsRef.current = next;
    if (target === "fullscreen") {
      setFullscreenSettings(next);
      setFullscreenRawTemplate(look.rawTemplate);
    } else {
      setLowerThirdSettings(next);
      setLowerThirdRawTemplate(look.rawTemplate);
    }
    setCanUndo(true);
    setCanRedo(false);
    // A new, unnamed theme takes the picked theme's name; a named one keeps its own.
    if (!name.trim() && theme.name) setName(theme.name);
  }, [activeVariant, fullscreenSettings, lowerThirdSettings, handleSwitchVariant, name]);

  // Each look as it was when the editor opened (or a theme was loaded / started new): what Reset goes back to.
  type Looks = Record<VariantType, { settings: BibleThemeSettings; rawTemplate: BibleThemeRawTemplate | null }>;
  const currentLooks: Looks = {
    fullscreen: { settings: fullscreenSettings, rawTemplate: fullscreenRawTemplate },
    "lower-third": { settings: lowerThirdSettings, rawTemplate: lowerThirdRawTemplate },
  };
  const latestLooksRef = useRef(currentLooks);
  latestLooksRef.current = currentLooks;
  const [openedLooks, setOpenedLooks] = useState<Looks>(currentLooks);
  const openedLooksRef = useRef(openedLooks);
  openedLooksRef.current = openedLooks;
  const openedLook = openedLooks[activeVariant];
  const canResetLook = JSON.stringify([settings, activeRawTemplate]) !== JSON.stringify([openedLook.settings, openedLook.rawTemplate]);

  /** Puts the look on screen back to how it was when the editor opened. The other look is left alone; Undo brings the changes back. */
  const handleResetLook = useCallback(() => {
    const opened = openedLooksRef.current[activeVariant];
    undoStackRef.current = [...undoStackRef.current.slice(-49), settingsRef.current];
    redoStackRef.current = [];
    lastEditRef.current = null;
    settingsRef.current = opened.settings;
    setActiveSettings(opened.settings);
    if (activeVariant === "fullscreen") setFullscreenRawTemplate(opened.rawTemplate);
    else setLowerThirdRawTemplate(opened.rawTemplate);
    setCanUndo(true);
    setCanRedo(false);
  }, [activeVariant, setActiveSettings]);

  const handleNewTheme = useCallback(() => {
    setFullscreenSettings(defaultSettingsForVariant("fullscreen"));
    setLowerThirdSettings(defaultSettingsForVariant("lower-third"));
    setFullscreenRawTemplate(null);
    setLowerThirdRawTemplate(null);
    setName("");
    setCategories(normalizeCategories([]));
    setActiveVariant("fullscreen");
    undoStackRef.current = [];
    redoStackRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    setBaselineEpoch((n) => n + 1);
  }, []);

  const handleDeleteTheme = useCallback(async (themeId: string) => {
    try {
      await deleteCustomTheme(themeId);
      await loadThemeLibrary();
    } catch { /* silent */ }
  }, [loadThemeLibrary]);

  const [transferNotice, setTransferNotice] = useState<{ tone: "info" | "warning" | "danger"; title: string; text: string; lines?: string[] } | null>(null);

  const exportThemeToFile = useCallback(async (theme: BibleTheme) => {
    try {
      const result = await exportThemeBundle(theme);
      if (result.cancelled) return;
      const lines: string[] = [];
      if (result.missingMedia.length) {
        lines.push(tr("ui.themeMediaMissing", { number: result.missingMedia.length, names: `${result.missingMedia.slice(0, 3).join(", ")}${result.missingMedia.length > 3 ? "…" : ""}` }));
      }
      setTransferNotice({
        tone: lines.length ? "warning" : "info",
        title: lines.length ? tr("ui.themeExportedWithAProblem") : tr("ui.themeExported"),
        text: result.format === "zip"
          ? tr("ui.themeZipSaved", { name: theme.name, number: result.mediaCount })
          : tr("ui.wasSavedAsAFile", { name: theme.name }),
        lines,
      });
    } catch (err) {
      setTransferNotice({ tone: "danger", title: tr("ui.couldnTExportTheTheme"), text: err instanceof Error ? err.message : tr("ui.somethingWentWrongWhileSavingTheFile") });
    }
  }, []);

  const handleExportTheme = useCallback(() => {
    const theme: BibleTheme = {
      id: uid(),
      name: name.trim() || "My Theme",
      description: description.trim(),
      source: "custom",
      templateType: activeVariant,
      categories,
      settings: { ...settings },
      ...(activeRawTemplate ? { rawTemplate: activeRawTemplate } : {}),
      variants: {
        ...(enabledVariants.has("fullscreen") ? { fullscreen: { settings: { ...fullscreenSettings }, ...(fullscreenRawTemplate ? { rawTemplate: fullscreenRawTemplate } : {}) } } : {}),
        ...(enabledVariants.has("lower-third") ? { lowerThird: { settings: { ...lowerThirdSettings }, ...(lowerThirdRawTemplate ? { rawTemplate: lowerThirdRawTemplate } : {}) } } : {}),
      },
      enabledVariants: Array.from(enabledVariants),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    void exportThemeToFile(theme);
  }, [name, description, activeVariant, categories, settings, activeRawTemplate, enabledVariants, fullscreenSettings, fullscreenRawTemplate, lowerThirdSettings, lowerThirdRawTemplate, exportThemeToFile]);

  const handleImportTheme = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".zip,.json,application/zip,application/json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const { theme, warnings } = await importThemeFile(file);
        // It opens in the editor like any other theme; saving it is what counts against the plan.
        handleLoadTheme(theme);
        setTransferNotice({
          tone: warnings.length ? "warning" : "info",
          title: warnings.length ? tr("ui.themeImportedWithAProblem") : tr("ui.themeImported"),
          text: tr("ui.isOpenInTheEditorPressSave", { name: theme.name }),
          lines: warnings,
        });
      } catch (err) {
        setTransferNotice({ tone: "danger", title: tr("ui.couldnTImportTheTheme"), text: err instanceof Error ? err.message : tr("ui.thisFileCouldNotBeRead") });
      }
    };
    input.click();
  }, [handleLoadTheme]);

  // ── Inspector ──
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("text");

  // ── Preview state ──
  const [previewOpts] = useState<PreviewOptions>(DEFAULT_PREVIEW_OPTIONS);
  type ZoomMode = "fit" | 50 | 75 | 100 | 125;
  const [previewZoom, setPreviewZoom] = useState<ZoomMode>("fit");
  const previewWrapperRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(0.4);
  const [showSafeArea, setShowSafeArea] = useState(false);
  const [showGrid, setShowGrid] = useState(false);

  // ── Layer editor (themes built from layers) ──
  // Every selected layer (Shift / Ctrl / Cmd-click picks several); the last one is shown in the settings panel.
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>([]);
  const selectedLayerId = selectedLayerIds.length ? selectedLayerIds[selectedLayerIds.length - 1] : null;
  const setSelectedLayerId = useCallback((id: string | null) => setSelectedLayerIds(id ? [id] : []), []);
  /** Select a layer; `toggle` adds it to the selection or takes it out. */
  const selectLayer = useCallback((id: string | null, mode?: "toggle") => {
    if (!id) { setSelectedLayerIds([]); return; }
    if (mode === "toggle") setSelectedLayerIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    else setSelectedLayerIds([id]);
  }, []);
  const [layerMenu, setLayerMenu] = useState<{ x: number; y: number } | null>(null);
  const [draftLayout, setDraftLayout] = useState<ThemeLayout | null>(null);
  const [layerSample, setLayerSample] = useState<"verse" | "song" | "note">("verse");
  const [customSamples, setCustomSamples] = useState(loadCustomLayerSamples);
  const [sampleEditorOpen, setSampleEditorOpen] = useState(false);
  const updateCustomSample = useCallback((key: LayerSampleKey, patch: Partial<{ text: string; reference: string }> | null) => {
    setCustomSamples((prev) => {
      const next = { ...prev };
      if (patch === null) delete next[key];
      else {
        const base = prev[key] ?? {
          text: LAYER_PREVIEW_SAMPLES[key].content.text ?? "",
          reference: LAYER_PREVIEW_SAMPLES[key].content.reference ?? "",
        };
        next[key] = { ...base, ...patch };
      }
      try { localStorage.setItem(LAYER_SAMPLE_TEXT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);
  const layerPreviewContent = useMemo<ThemeContent>(() => {
    const own = customSamples[layerSample];
    const sample = LAYER_PREVIEW_SAMPLES[layerSample].content;
    return own ? { ...sample, text: own.text, reference: own.reference } : sample;
  }, [customSamples, layerSample]);
  const [layerPlaying, setLayerPlaying] = useState(0);
  const layerCanvasRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = previewWrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const availW = Math.max(100, rect.width - 48);
      const availH = Math.max(100, rect.height - 48);
      setFitScale(Math.max(0.05, Math.min(availW / 1920, availH / 1080)));
    }
  }, []);

  useEffect(() => {
    const wrapper = previewWrapperRef.current;
    if (!wrapper) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          const availW = Math.max(100, width - 48);
          const availH = Math.max(100, height - 48);
          const target = Math.max(0.05, Math.min(availW / 1920, availH / 1080));
          setFitScale((prev) => (Math.abs(prev - target) > 0.005 ? target : prev));
        }
      }
    });
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  const currentScale = useMemo(() => {
    if (previewZoom === "fit") {
      return fitScale;
    }
    return previewZoom / 100;
  }, [previewZoom, fitScale]);

  const tvWidth = Math.max(10, Math.round(1920 * currentScale));
  const tvHeight = Math.max(10, Math.round(1080 * currentScale));

  // ── Background picker state ──
  const [showBackgroundModal, setShowBackgroundModal] = useState(false);
  const [bgTab, setBgTab] = useState<BackgroundPickerTab>("color");
  const [backgroundMediaLibrary, setBackgroundMediaLibrary] = useState<MediaItem[]>([]);
  const [templateVideoAssets, setTemplateVideoAssets] = useState<TemplateVideoAsset[]>([]);
  const bgImportInputRef = useRef<HTMLInputElement>(null);
  const [bgImporting, setBgImporting] = useState(false);
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const previewTimerRef = useRef<number | undefined>(undefined);

  const animKeyRef = useRef(0);
  const prevAnimRef = useRef<string>(settings.animation);
  const prevDurRef = useRef<number>(settings.animationDuration);

  if (prevAnimRef.current !== settings.animation || prevDurRef.current !== settings.animationDuration) {
    animKeyRef.current += 1;
    prevAnimRef.current = settings.animation;
    prevDurRef.current = settings.animationDuration;
  }

  const backgroundColorValue = activeVariant === "fullscreen" ? settings.backgroundColor : settings.boxBackground;
  const backgroundImageValue = activeVariant === "fullscreen" ? settings.backgroundImage : settings.boxBackgroundImage;
  const backgroundVideoValue = activeVariant === "fullscreen" ? settings.backgroundVideo : "";
  const activeBackgroundOpacity = activeVariant === "fullscreen" ? settings.backgroundOpacity : settings.boxOpacity;
  const backgroundOpacityPercent = Math.round(activeBackgroundOpacity * 100);

  const selectedBackgroundImageAsset = useMemo(
    () => backgroundMediaLibrary.find((item) => item.type === "image" && item.url === backgroundImageValue),
    [backgroundMediaLibrary, backgroundImageValue]
  );
  const selectedBackgroundVideoAsset = useMemo(
    () => backgroundMediaLibrary.find((item) => item.type === "video" && item.url === backgroundVideoValue),
    [backgroundMediaLibrary, backgroundVideoValue]
  );
  const selectedBackgroundPattern = useMemo(
    () => BACKGROUND_PATTERNS.find((p) => p.src === backgroundImageValue),
    [backgroundImageValue]
  );

  const activeBackgroundPreviewSrc = useMemo(() => {
    if (selectedBackgroundImageAsset) return resolveMediaPreviewSrc(selectedBackgroundImageAsset);
    if (selectedBackgroundVideoAsset?.thumbnailUrl) return selectedBackgroundVideoAsset.thumbnailUrl;
    if (selectedBackgroundPattern) return selectedBackgroundPattern.src;
    return "";
  }, [selectedBackgroundImageAsset, selectedBackgroundVideoAsset, selectedBackgroundPattern]);

  const backgroundPreviewTypeLabel = useMemo(() => {
    if (selectedBackgroundPattern) return i18n.t("ui.patternBackground");
    if (selectedBackgroundImageAsset) return i18n.t("ui.imageBackground");
    if (selectedBackgroundVideoAsset) return i18n.t("ui.videoBackground");
    if (backgroundColorValue && backgroundColorValue !== "transparent") return i18n.t("ui.colorBackground");
    return i18n.t("ui.transparent");
  }, [selectedBackgroundPattern, selectedBackgroundImageAsset, selectedBackgroundVideoAsset, backgroundColorValue]);

  const backgroundPreviewNameLabel = useMemo(() => {
    if (selectedBackgroundPattern) return selectedBackgroundPattern.label;
    if (selectedBackgroundImageAsset) return selectedBackgroundImageAsset.name;
    if (selectedBackgroundVideoAsset) return selectedBackgroundVideoAsset.diskFileName ?? selectedBackgroundVideoAsset.name;
    if (backgroundColorValue && backgroundColorValue !== "transparent") return backgroundColorValue;
    return i18n.t("ui.noBackgroundSet");
  }, [selectedBackgroundPattern, selectedBackgroundImageAsset, selectedBackgroundVideoAsset, backgroundColorValue]);

  const hasPreviewBackgroundVideo = backgroundVideoValue !== "" && activeVariant === "fullscreen";

  const previewHtml = useMemo(() => {
    if (activeRawTemplate) return getBibleThemePreviewHtml({ rawTemplate: activeRawTemplate } as BibleTheme, settings) || "";
    if (activeVariant === "fullscreen") return buildFullscreenPreviewHtml(settings, categories[0] || "bible", previewOpts);
    return buildLowerThirdPreviewHtml(settings, categories[0] || "bible", previewOpts);
  }, [activeVariant, settings, categories, previewOpts, activeRawTemplate]);

  const previewFrameKey = useMemo(() => {
    if (activeRawTemplate) {
      return `raw-${activeRawTemplate.html.slice(0, 80)}-${settings.fontSize}-${settings.fontWeight}-${settings.fontStyle}-${settings.fontColor}-${settings.lineHeight}-${settings.textAlign}-${settings.textShadow}-${settings.textTransform}-${settings.refFontSize}-${settings.refFontWeight}-${settings.refFontColor}-${settings.refTextTransform}-${settings.refLetterSpacing}-${settings.refOpacity}-${settings.refTextAlign}-${settings.boxBackground}-${settings.borderRadius}-${settings.fontFamily}-${settings.referenceBackgroundEnabled}-${settings.referenceBackgroundColor}-${settings.referenceBackgroundStyle}-${settings.referenceBackgroundRadius}`;
    }
    return `${activeVariant}-${animKeyRef.current}-${settings.fontFamily}-${settings.fontSize}-${settings.fontWeight}-${settings.fontStyle}-${settings.fontColor}-${settings.textAlign}-${settings.lineHeight}-${settings.textShadow}-${settings.textOutline}-${settings.textOutlineWidth}-${settings.textOutlineColor}-${settings.textTransform}-${settings.padding}-${settings.backgroundColor}-${settings.backgroundImage}-${settings.backgroundOpacity}-${settings.animation}-${settings.animationDuration}-${settings.boxBackground}-${settings.boxBackgroundImage}-${settings.borderRadius}-${settings.safeArea}-${settings.refPosition}-${settings.refFontSize}-${settings.refFontWeight}-${settings.refFontColor}-${settings.refTextTransform}-${settings.refTextAlign}-${settings.refLetterSpacing}-${settings.refSpacing}-${settings.refOpacity}-${settings.referenceBackgroundEnabled}-${settings.referenceBackgroundColor}-${settings.referenceBackgroundStyle}-${settings.referenceBackgroundRadius}-${settings.logoUrl}-${settings.logoSize}-${settings.logoPosition}-${settings.fullscreenShadeEnabled}-${settings.fullscreenShadeColor}-${settings.fullscreenShadeOpacity}-${settings.lowerThirdWidthPreset}-${settings.lowerThirdPosition}-${settings.lowerThirdOffsetX}-${settings.lowerThirdSize}-${settings.lowerThirdHeight}-${backgroundVideoValue}-${hasPreviewBackgroundVideo}`;
  }, [activeVariant, settings, backgroundVideoValue, hasPreviewBackgroundVideo, activeRawTemplate]);

  // ── Handlers ──

  const patch = useCallback((partial: Partial<BibleThemeSettings>) => {
    const prev = settingsRef.current;
    const next = normalizeThemeSettings({ ...prev, ...partial });
    // A slider drag or a burst of typing is one undo step.
    const editKey = Object.keys(partial).sort().join(",");
    const now = Date.now();
    if (!continuesLastEdit(lastEditRef.current, editKey, now) || undoStackRef.current.length === 0) {
      undoStackRef.current = [...undoStackRef.current.slice(-49), prev];
    }
    lastEditRef.current = { key: editKey, at: now };
    redoStackRef.current = [];
    settingsRef.current = next;
    setActiveSettings(next);
    setCanUndo(true);
    setCanRedo(false);
  }, [setActiveSettings]);

  const activeLayout = settings.layout ?? null;
  const previewLayout = draftLayout ?? activeLayout;

  const commitLayout = useCallback((next: ThemeLayout) => {
    setDraftLayout(null);
    patch({ layout: next });
  }, [patch]);

  // Selection belongs to the layout on screen; drop layers that are gone.
  useEffect(() => {
    setSelectedLayerIds((prev) => {
      const kept = activeLayout ? prev.filter((id) => getLayer(activeLayout, id)) : [];
      return kept.length === prev.length ? prev : kept;
    });
  }, [activeLayout]);

  const playLayerAnimation = useCallback(() => {
    setSelectedLayerId(null);
    setLayerPlaying((n) => n + 1);
    window.setTimeout(() => setLayerPlaying(0), 3200);
  }, []);

  // Keyboard, for every selected layer: arrows nudge (Shift = 10 px), Delete removes, Esc clears,
  // Ctrl/Cmd+D duplicates, ] / [ move forward / backward (with Ctrl/Cmd: to front / back),
  // Ctrl/Cmd+Shift+H hides or shows, Ctrl/Cmd+Shift+L locks or unlocks, Ctrl/Cmd+A selects all.
  useEffect(() => {
    if (!activeLayout) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.shiftKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setSelectedLayerIds(activeLayout.layers.filter((l) => !l.hidden && !isBackdropLayer(l)).map((l) => l.id));
        return;
      }
      if (!selectedLayerIds.length) return;
      if (e.key === "Escape") { setSelectedLayerIds([]); return; }
      // The background stays put and stays there: no nudging, no delete key.
      const layers = selectedLayerIds.map((id) => getLayer(activeLayout, id)).filter((l): l is ThemeLayer => Boolean(l) && !isBackdropLayer(l as ThemeLayer));
      if (!layers.length) return;
      const ids = layers.map((l) => l.id);
      const step = e.shiftKey ? 10 : 1;
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[e.key] && !mod) {
        e.preventDefault();
        const [dx, dy] = moves[e.key];
        commitLayout(applyLayerPatches(activeLayout, moveLayersPatches(activeLayout, ids, dx, dy)));
      } else if ((e.key === "Delete" || e.key === "Backspace") && !mod) {
        e.preventDefault();
        commitLayout(ids.reduce((acc, id) => removeLayer(acc, id), activeLayout));
        setSelectedLayerIds([]);
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        let next = activeLayout;
        const copies: string[] = [];
        for (const id of ids) { const r = duplicateLayer(next, id); next = r.layout; copies.push(r.id); }
        commitLayout(next);
        setSelectedLayerIds(copies);
      } else if (e.key === "]" || e.key === "[") {
        e.preventDefault();
        const order = activeLayout.layers.map((l) => l.id);
        const bottomUp = [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b));
        const up = e.key === "]";
        const seq = up === Boolean(mod) ? bottomUp : [...bottomUp].reverse();
        let next = activeLayout;
        for (const id of seq) next = mod ? moveLayerTo(next, id, up ? "front" : "back") : moveLayer(next, id, up ? "up" : "down");
        commitLayout(next);
      } else if (mod && e.shiftKey && (e.key.toLowerCase() === "h" || e.key.toLowerCase() === "l")) {
        e.preventDefault();
        const key = e.key.toLowerCase() === "h" ? "hidden" : "locked";
        const on = !layers.every((l) => l[key]);
        commitLayout(ids.reduce((acc, id) => updateLayer(acc, id, { [key]: on }), activeLayout));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeLayout, selectedLayerIds, commitLayout]);

  const [missingMediaIds, setMissingMediaIds] = useState<Set<string>>(() => new Set());
  const refreshBackgroundMediaLibrary = useCallback(async () => {
    try {
      const items = await getAllMedia();
      setBackgroundMediaLibrary(items);
      // Linked files (not copied) can be moved or deleted: flag the ones that are gone.
      setMissingMediaIds(await findMissingReferenceItems(items));
    } catch { /* silent */ }
  }, []);

  const loadTemplateVideoAssets = useCallback(async () => {
    if (activeVariant !== "fullscreen") return;
    try {
      const assets = await fetchTemplateVideos();
      setTemplateVideoAssets(assets);
    } catch { /* silent */ }
  }, [activeVariant]);

  // Layer themes: the Background picker in the layer panel lists the Media Library.
  useEffect(() => {
    if (activeLayout) refreshBackgroundMediaLibrary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(activeLayout), refreshBackgroundMediaLibrary]);

  useEffect(() => {
    if (!showBackgroundModal) return;
    refreshBackgroundMediaLibrary();
    if (activeVariant === "fullscreen") loadTemplateVideoAssets();
  }, [loadTemplateVideoAssets, refreshBackgroundMediaLibrary, showBackgroundModal, activeVariant]);

  const findTemplateVideoDownload = useCallback(
    (asset: TemplateVideoAsset) => backgroundMediaLibrary.find((item) => item.name === asset.fileName && item.type === "video"),
    [backgroundMediaLibrary]
  );

  const handleTemplateVideoDownload = useCallback(async (asset: TemplateVideoAsset) => {
    try {
      await downloadTemplateVideoToLibrary(asset);
      await refreshBackgroundMediaLibrary();
    } catch { /* silent */ }
  }, [refreshBackgroundMediaLibrary]);

  const openBackgroundModal = useCallback(() => {
    if (backgroundColorValue && backgroundColorValue !== "transparent" && !backgroundImageValue && !backgroundVideoValue) {
      setBgTab("color");
    } else if (backgroundImageValue) {
      if (backgroundMediaLibrary.some((item) => item.type === "image" && item.url === backgroundImageValue)) {
        setBgTab("my-images");
      } else {
        setBgTab("patterns");
      }
    } else if (backgroundVideoValue) {
      setBgTab("my-videos");
    } else {
      setBgTab("color");
    }
    refreshBackgroundMediaLibrary();
    setShowBackgroundModal(true);
  }, [backgroundColorValue, backgroundImageValue, backgroundVideoValue, backgroundMediaLibrary, refreshBackgroundMediaLibrary]);

  // Hover plays one cloud video at a time, after a short pause so sweeping the
  // mouse across the grid doesn't start a download for every tile it crosses.
  const startAssetPreview = useCallback((id: string) => {
    window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = window.setTimeout(() => setPreviewAssetId(id), 250);
  }, []);
  const stopAssetPreview = useCallback((id: string) => {
    window.clearTimeout(previewTimerRef.current);
    setPreviewAssetId((current) => (current === id ? null : current));
  }, []);
  useEffect(() => {
    window.clearTimeout(previewTimerRef.current);
    setPreviewAssetId(null);
  }, [bgTab, showBackgroundModal]);
  useEffect(() => () => window.clearTimeout(previewTimerRef.current), []);

  /** Desktop: pick by path and keep a reference to the original file (no copy, no memory load). Returns what was added. */
  /**
   * Room left on the church's plan for pictures or videos. Adding is free, but the plan's limits
   * still apply; if the library can't be counted, a limited plan adds nothing.
   */
  const remainingMediaRoom = useCallback(async (kind: "image" | "video"): Promise<number> => {
    const limits = getUserPlanLimits(user ?? null);
    const limit = kind === "video" ? limits.videos : limits.images;
    try {
      return await (kind === "video" ? getRemainingVideoSlots(user ?? null) : getRemainingImageSlots(user ?? null));
    } catch {
      return limit === -1 || limit === Infinity ? Infinity : 0;
    }
  }, [user]);

  /**
   * Desktop: adds files by path, keeping a reference to the original file (no copy, no
   * memory load). Used by the system file picker and by files dropped on the Upload tab.
   */
  const importThemeMediaPaths = useCallback(async (kind: "image" | "video", rawPaths: string[]): Promise<LayerMediaAddResult> => {
    const fileName = (path: string) => path.split(/[\\/]/).pop() || path;
    try {
      if (rawPaths.length === 0) return { added: [], notAdded: [] };
      // A dropped video on the picture dialog (or the other way round) is not added.
      const notAdded: LayerMediaAddResult["notAdded"] = [];
      const paths = rawPaths.filter((path) => {
        const pathKind = mediaKindForPath(path);
        if (pathKind === kind) return true;
        notAdded.push({ name: fileName(path), reason: i18n.t(kind === "video" ? "ui.notAVideoFile" : "ui.notAPictureFile") });
        return false;
      });
      if (paths.length === 0) return { added: [], notAdded };
      setBgImporting(true);
      const { allowed, overLimit } = capToPlanRoom(paths, await remainingMediaRoom(kind));
      notAdded.push(...overLimit.map((path) => ({ name: fileName(path), reason: planLimitReason(kind) })));
      if (allowed.length === 0) return { added: [], notAdded };
      const result = await importMediaPaths(allowed, {
        copyIntoLibrary: getCopyImportedMediaPreference(),
        onItemUpdated: () => { void refreshBackgroundMediaLibrary(); },
      });
      for (const failure of result.failed) {
        console.warn("[ThemeCreator] Import failed:", failure);
        notAdded.push({
          name: fileName(failure.path),
          reason: failure.error === "unsupported" ? tr("ui.thisFileTypeIsnTSupported") : tr("ui.couldnTAddThisFile"),
        });
      }
      await refreshBackgroundMediaLibrary();
      return { added: result.saved, notAdded };
    } catch (err) {
      console.error("[ThemeCreator] Import failed:", err);
      throw err instanceof Error ? err : new Error(i18n.t("ui.couldnTAddTheChosenFiles"));
    } finally {
      setBgImporting(false);
    }
  }, [refreshBackgroundMediaLibrary, remainingMediaRoom]);

  const importLinkedMedia = useCallback(async (kind: "image" | "video"): Promise<LayerMediaAddResult> => {
    const paths = await pickMediaPaths({
      multiple: true,
      extensions: [...(kind === "video" ? COMMON_VIDEO_EXTENSIONS : COMMON_IMAGE_EXTENSIONS)],
    });
    return importThemeMediaPaths(kind, paths);
  }, [importThemeMediaPaths]);

  /** Files dropped on the theme background Upload tab: copied into the Media Library, one at a time. */
  const uploadThemeMediaFiles = useCallback(async (kind: "image" | "video", files: File[]): Promise<LayerMediaAddResult> => {
    setBgImporting(true);
    try {
      const { allowed, overLimit } = capToPlanRoom(files, await remainingMediaRoom(kind));
      const result: LayerMediaAddResult = {
        added: [],
        notAdded: overLimit.map((file) => ({ name: file.name, reason: planLimitReason(kind) })),
      };
      for (const file of allowed) {
        const before = new Set((await getAllMedia()).map((item) => item.id));
        try {
          await saveLibraryMediaFile(file);
          const made = (await getAllMedia()).filter((item) => !before.has(item.id) && item.type === kind);
          const item = made[0];
          if (item) result.added.push({ ...item, name: file.name });
          else result.notAdded.push({ name: file.name, reason: tr("ui.couldnTAddThisFile") });
        } catch (err) {
          console.error("[ThemeCreator] Import failed:", err);
          result.notAdded.push({ name: file.name, reason: err instanceof Error && err.message ? err.message : tr("ui.couldnTAddThisFile") });
        }
      }
      await refreshBackgroundMediaLibrary();
      return result;
    } finally {
      setBgImporting(false);
    }
  }, [refreshBackgroundMediaLibrary, remainingMediaRoom]);

  const handleBgImportClick = useCallback(async (kind: "image" | "video") => {
    if (!isTauriRuntime()) {
      bgImportInputRef.current?.click();
      return;
    }
    try {
      await importLinkedMedia(kind);
    } catch { /* already logged */ }
  }, [importLinkedMedia]);

  const handleRelinkMedia = useCallback(async (id: string) => {
    const item = backgroundMediaLibrary.find((m) => m.id === id);
    if (!item) return;
    try {
      await relinkReferenceItem(item);
    } catch (err) {
      console.error("[ThemeCreator] Could not locate the file:", err);
    }
    await refreshBackgroundMediaLibrary();
  }, [backgroundMediaLibrary, refreshBackgroundMediaLibrary]);

  const handleBgImportFile = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await saveLibraryMediaFile(file);
      await refreshBackgroundMediaLibrary();
    } catch (err) {
      console.error("[ThemeCreator] Import failed:", err);
    }
    if (bgImportInputRef.current) bgImportInputRef.current.value = "";
  }, [refreshBackgroundMediaLibrary]);

  const saveTheme = useCallback(async (duplicate: boolean) => {
    setSaving(true);
    try {
      const resolvedVariants = new Set(enabledVariants);
      resolvedVariants.add(activeVariant);
      resolvedVariants.add("fullscreen");
      resolvedVariants.add("lower-third");
      const primaryType = activeVariant || (resolvedVariants.has("fullscreen") ? "fullscreen" : "lower-third");
      const primarySettings = primaryType === "fullscreen" ? fullscreenSettings : lowerThirdSettings;
      const primaryRawTemplate = primaryType === "fullscreen" ? fullscreenRawTemplate : lowerThirdRawTemplate;

      const themeToSave: BibleTheme = {
        id: isEditing && !duplicate ? editTheme!.id : uid(),
        name: name.trim() || "My Theme",
        description: description.trim(),
        source: "custom",
        templateType: primaryType,
        categories,
        settings: { ...primarySettings },
        ...(primaryRawTemplate ? { rawTemplate: primaryRawTemplate } : {}),
        variants: {
          fullscreen: { settings: { ...fullscreenSettings }, ...(fullscreenRawTemplate ? { rawTemplate: fullscreenRawTemplate } : {}) },
          lowerThird: { settings: { ...lowerThirdSettings }, ...(lowerThirdRawTemplate ? { rawTemplate: lowerThirdRawTemplate } : {}) },
        },
        enabledVariants: Array.from(resolvedVariants),
        createdAt: isEditing && !duplicate ? editTheme!.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await saveCustomTheme(themeToSave);
      try { await addBibleFavorite(themeToSave.id); } catch { /* ok */ }
      await loadThemeLibrary();
      onSaved?.(themeToSave);
      onClose();
    } catch {
      // save failed
    } finally {
      setSaving(false);
    }
  }, [name, description, categories, activeVariant, enabledVariants, fullscreenSettings, fullscreenRawTemplate, lowerThirdSettings, lowerThirdRawTemplate, onSaved, onClose, isEditing, editTheme, loadThemeLibrary, settings, activeRawTemplate]);

  // A new or duplicated theme counts against the plan (Free = 2); editing one you own never does.
  const guardNewTheme = themeGate.guard;
  const handleSave = useCallback(() => {
    if (isEditing) { void saveTheme(false); return; }
    void guardNewTheme().then((ok) => { if (ok) void saveTheme(false); });
  }, [isEditing, saveTheme, guardNewTheme]);
  const handleDuplicate = useCallback(() => {
    void guardNewTheme().then((ok) => { if (ok) void saveTheme(true); });
  }, [saveTheme, guardNewTheme]);

  // ── Unsaved changes ──
  // The theme as it was opened (or last loaded / saved); closing with anything different asks first.
  const themeSnapshot = useMemo(
    () => JSON.stringify([name, categories, fullscreenSettings, lowerThirdSettings, fullscreenRawTemplate, lowerThirdRawTemplate]),
    [name, categories, fullscreenSettings, lowerThirdSettings, fullscreenRawTemplate, lowerThirdRawTemplate],
  );
  const baselineSnapshotRef = useRef<string | null>(null);
  const latestSnapshotRef = useRef(themeSnapshot);
  latestSnapshotRef.current = themeSnapshot;
  useEffect(() => {
    baselineSnapshotRef.current = latestSnapshotRef.current;
    setOpenedLooks(latestLooksRef.current);
    // The editor normalises a few settings right after it opens or loads a theme: that is not an edit.
    const settle = window.setTimeout(() => {
      baselineSnapshotRef.current = latestSnapshotRef.current;
      setOpenedLooks(latestLooksRef.current);
    }, 500);
    return () => window.clearTimeout(settle);
  }, [baselineEpoch]);
  const [confirmClose, setConfirmClose] = useState(false);
  const requestClose = useCallback(() => {
    const dirty = baselineSnapshotRef.current !== null && baselineSnapshotRef.current !== latestSnapshotRef.current;
    if (dirty && !saving) setConfirmClose(true);
    else onClose();
  }, [onClose, saving]);

  const handleDelete = useCallback(async () => {
    if (isEditing && editTheme) {
      await handleDeleteTheme(editTheme.id);
      handleNewTheme();
    }
  }, [isEditing, editTheme, handleDeleteTheme, handleNewTheme]);

  // ── Background Picker helpers ──
  const [bgPickerColor, setBgPickerColor] = useState(settings.backgroundColor);
  const bgPickerInputColor = /^#(?:[0-9a-fA-F]{3}){1,2}$/.test(bgPickerColor) ? bgPickerColor : "#000000";

  const handleBgColorPickerConfirm = useCallback(() => {
    patch(activeVariant === "fullscreen" ? { backgroundColor: bgPickerColor } : { boxBackground: bgPickerColor });
    setShowBackgroundModal(false);
  }, [bgPickerColor, patch, activeVariant]);

  const handleBgTransparent = useCallback(() => {
    patch(
      activeVariant === "fullscreen"
        ? { backgroundColor: "transparent", backgroundImage: "", backgroundVideo: "" }
        : { boxBackground: "transparent", boxBackgroundImage: "" }
    );
    setShowBackgroundModal(false);
  }, [patch, activeVariant]);

  const handleBgSelectImage = useCallback(
    (url: string) => {
      patch(activeVariant === "fullscreen" ? { backgroundImage: url, backgroundColor: "transparent" } : { boxBackgroundImage: url, boxBackground: "transparent" });
      setShowBackgroundModal(false);
    },
    [patch, activeVariant],
  );

  const handleBgSelectVideo = useCallback(
    (url: string) => {
      patch({ backgroundVideo: url, backgroundImage: "" });
      setShowBackgroundModal(false);
    },
    [patch],
  );

  const handleBgSelectPattern = useCallback(
    (src: string) => {
      patch(activeVariant === "fullscreen" ? { backgroundImage: src, backgroundColor: "transparent", backgroundVideo: "" } : { boxBackgroundImage: src, boxBackground: "transparent" });
      setShowBackgroundModal(false);
    },
    [patch, activeVariant],
  );

  const [fontDropdownOpen, setFontDropdownOpen] = useState(false);

  // ════════════════════════════════════════════════════════════════════════
  // RENDER
  // ════════════════════════════════════════════════════════════════════════

  /** Align buttons: move the selected layer to a side / the middle of the screen (or of its parent box). */
  const handleAlignLayer = useCallback((how: AlignHow) => {
    const canvas = layerCanvasRef.current;
    if (!activeLayout || !selectedLayerId || !canvas) return;
    const layer = getLayer(activeLayout, selectedLayerId);
    if (!layer) return;
    const base = canvas.getBoundingClientRect();
    const k = currentScale || 1;
    const rectOf = (id: string) => {
      const el = canvas.querySelector<HTMLElement>(`[data-layer-id="${id}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: (r.left - base.left) / k, y: (r.top - base.top) / k, w: r.width / k, h: r.height / k };
    };
    const rect = rectOf(layer.id);
    if (!rect) return;
    const container = (layer.parentId ? rectOf(layer.parentId) : null) ?? { x: 0, y: 0, w: 1920, h: 1080 };
    commitLayout(updateLayer(activeLayout, layer.id, alignLayerPatch(layer, rect, container, how)));
  }, [activeLayout, selectedLayerId, currentScale, commitLayout]);

  /** Every layer's box on the canvas, in design pixels (measured from the renderer's own DOM). */
  const measureLayerRects = useCallback((): Record<string, LayerRect> => {
    const canvas = layerCanvasRef.current;
    const out: Record<string, LayerRect> = {};
    if (!canvas) return out;
    const base = canvas.getBoundingClientRect();
    const k = currentScale || 1;
    canvas.querySelectorAll<HTMLElement>("[data-layer-id]").forEach((el) => {
      const id = el.dataset.layerId;
      if (!id || el.classList.contains("mtl-hidden")) return;
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) return;
      out[id] = { x: (r.left - base.left) / k, y: (r.top - base.top) / k, w: r.width / k, h: r.height / k };
    });
    return out;
  }, [currentScale]);

  /** "Auto": centre what is inside the selected box or bar (or the selected layers inside the biggest one). */
  const handleAutoCentre = useCallback(() => {
    if (!activeLayout || !selectedLayerIds.length) return;
    const result = autoCentrePatches(activeLayout, selectedLayerIds, measureLayerRects());
    if (result && Object.keys(result.patches).length) commitLayout(applyLayerPatches(activeLayout, result.patches));
  }, [activeLayout, selectedLayerIds, measureLayerRects, commitLayout]);

  const modalContent = (
    <div className="tc-editor">
      {/* ── Top Toolbar ── */}
      <div className="tc-toolbar">
        <div className="tc-toolbar-left">
          <button className="tc-toolbar-btn" onClick={handleUndo} disabled={!canUndo} title={isMacPlatform() ? tr("ui.undoZ") : tr("ui.undoCtrlZ")}>
            <Undo2 size={16} />
          </button>
          <button className="tc-toolbar-btn" onClick={handleRedo} disabled={!canRedo} title={isMacPlatform() ? tr("ui.redoZ") : tr("ui.redoCtrlY")}>
            <Redo2 size={16} />
          </button>
          <div className="tc-toolbar-separator" />
          <label className="tc-theme-name" title={tr("ui.typeANameForThisThemeThen")}>
            <span className="tc-theme-name__label">{tr("ui.themeNameTypeItThenSave")}</span>
            <input className="tc-theme-name-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("ui.nameThisTheme")} />
          </label>
        </div>

        <div className="tc-toolbar-center">
          {/* Variant Tabs */}
          <div className="tc-variant-tabs">
            {(["fullscreen", "lower-third"] as VariantType[]).map((v) => (
              <button
                key={v}
                className={`tc-variant-tab${activeVariant === v ? " active" : ""}`}
                onClick={() => handleSwitchVariant(v)}
                title={tr("ui.edit", { value: v === "fullscreen" ? tr("ui.fullscreen") : tr("ui.lowerThird") })}
              >
                {v === "fullscreen" ? <Monitor size={14} /> : <LayoutGrid size={14} />}
                {v === "fullscreen" ? tr("ui.fullscreen") : tr("ui.lowerThird")}
              </button>
            ))}
          </div>

          {/* Sync Button */}
          <button
            className="tc-toolbar-btn tc-sync-btn"
            onClick={handleSyncVariant}
            title={tr("ui.syncStyleFrom", { value: activeVariant === "fullscreen" ? tr("ui.fullscreenLowerThird") : tr("ui.lowerThirdFullscreen") })}
          >
            <ArrowRightLeft size={14} />
            <span className="tc-sync-label">
              {activeVariant === "fullscreen" ? tr("ui.fsLt") : tr("ui.ltFs")}
            </span>
          </button>
        </div>

        <div className="tc-toolbar-right">
          <button className="tc-toolbar-btn" onClick={handleDuplicate} title={tr("ui.duplicate")}>
            <Copy size={16} />
          </button>
          <button className="tc-toolbar-btn" onClick={handleDelete} title={i18n.t("ui.delete4")} disabled={!isEditing}>
            <Trash2 size={16} />
          </button>
          <button className="tc-toolbar-btn tc-toolbar-btn--save" onClick={handleSave} disabled={saving} title={tr("ui.save")}>
            <Save size={16} />
            {saving ? tr("ui.saving") : tr("ui.save")}
          </button>
          <button className="tc-toolbar-btn tc-close-btn" onClick={requestClose} title={tr("ui.close")}>
            <X size={20} />
          </button>
        </div>
      </div>

      {/* ── 3-Panel Layout ── */}
      <div className="tc-panels">
        {/* Left Panel: Theme Library */}
        <aside className="tc-library">
          <div className="tc-library-header">
            <span className="tc-library-title le-title-with-help">{tr("ui.themeLibrary")} <SectionHelp topic="themeLibrary" /></span>
            <span className="tc-library-variant-label">
              {activeVariant === "fullscreen" ? tr("ui.fullscreen") : tr("ui.lowerThird")} {tr("ui.presets")}
            </span>
          </div>

          <div className="tc-library-tabs" role="tablist">
            {([["mine", i18n.t("ui.myThemes")], ["builtin", i18n.t("ui.builtIn")]] as const).map(([value, label]) => (
              <button
                key={value}
                role="tab"
                aria-selected={libraryTab === value}
                className={`tc-library-tab${libraryTab === value ? " active" : ""}`}
                onClick={() => setLibraryTab(value)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="tc-library-search">
            <Search size={14} className="tc-library-search-icon" />
            <input
              value={librarySearch}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder={tr("ui.searchThemes")}
              className="tc-library-search-input"
            />
          </div>

          <div className="tc-library-grid">
            {filteredThemes.length === 0 && (
              <div className="tc-library-empty">
                <Monitor size={32} />
                <span>{libraryTab === "mine" ? tr("ui.noThemesOfYourOwnYetClick") : tr("ui.noThemesFound")}</span>
              </div>
            )}
            {filteredThemes.map((theme) => (
              <div
                key={theme.id}
                className={`tc-theme-card${editTheme?.id === theme.id ? " active" : ""}`}
                onClick={() => handlePickLibraryTheme(theme)}
              >
                <div
                  className="tc-theme-card-thumb"
                  style={{
                    backgroundColor: theme.rawTemplate?.accentColor
                      ? `${theme.rawTemplate.accentColor}22`
                      : theme.settings.backgroundColor !== "transparent"
                        ? theme.settings.backgroundColor
                        : "#1a1a2e",
                  }}
                >
                  {cardLayout(theme) ? (
                    <ThemeLayoutPreview layout={cardLayout(theme)!} />
                  ) : theme.preview ? (
                    <img src={theme.preview} alt={theme.name} />
                  ) : (
                    <div className="tc-theme-card-thumb-placeholder">
                      <Monitor size={20} />
                    </div>
                  )}
                  {theme.source === "builtin" && (
                    <div className="tc-theme-card-badge">{tr("ui.builtIn")}</div>
                  )}
                  {theme.source !== "builtin" && (
                    <div className="tc-theme-card-overlay">
                      <button
                        className="tc-theme-card-action tc-theme-card-action--export"
                        title={tr("ui.exportTheme")}
                        onClick={(e) => { e.stopPropagation(); void exportThemeToFile(theme); }}
                      >
                        <Download size={12} />
                      </button>
                      <button
                        className="tc-theme-card-action"
                        title={tr("ui.deleteTheme")}
                        onClick={(e) => { e.stopPropagation(); handleDeleteTheme(theme.id); }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </div>
                <div className="tc-theme-card-info">
                  <div className="tc-theme-card-name">{theme.name}</div>
                  <div className="tc-theme-card-meta">
                    <span className="tc-theme-card-category">
                      {theme.variants?.fullscreen && theme.variants?.lowerThird
                        ? (activeVariant === "fullscreen" ? tr("ui.fullscreen") : tr("ui.lowerThird2"))
                        : theme.templateType}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="tc-theme-card-preview"
                    onClick={(e) => { e.stopPropagation(); setPreviewTheme(theme); }}
                  >
                    <Eye size={12} /> {tr("ui.preview")}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="tc-library-footer">
            <button className="tc-library-action-btn" onClick={handleNewTheme} title={tr("ui.add")}>
              <Plus size={14} />
              {tr("ui.new")}
            </button>
            <button className="tc-library-action-btn" onClick={handleImportTheme} title={tr("ui.import")}>
              <Upload size={14} />
              {tr("ui.import")}
            </button>
            <button className="tc-library-action-btn" onClick={handleExportTheme} title={tr("ui.export")}>
              <Download size={14} />
              {tr("ui.export")}
            </button>
          </div>
        </aside>

        {previewTheme && cardLayout(previewTheme) && (
          <ModalDialog
            tone="info"
            icon={<Eye size={26} />}
            title={previewTheme.name}
            width={720}
            zIndex={100010}
            onClose={() => setPreviewTheme(null)}
            extra={
              <div className="tc-theme-preview-stage">
                <ThemeLayoutPreview layout={cardLayout(previewTheme)!} animate />
              </div>
            }
            hint={activeVariant === "fullscreen" ? tr("ui.fullscreenLookSwitchToLowerThirdAbove") : tr("ui.lowerThirdLookSwitchToFullscreenAbove")}
            actions={[
              { label: tr("ui.close"), variant: "ghost", onClick: () => setPreviewTheme(null) },
              { label: tr("ui.useThisTheme"), variant: "primary", onClick: () => { handlePickLibraryTheme(previewTheme); setPreviewTheme(null); } },
            ]}
          >
            {tr("ui.aLivePreviewWithSampleTextNothing")}
          </ModalDialog>
        )}

        {transferNotice && (
          <ModalDialog
            tone={transferNotice.tone}
            icon={<Download size={26} />}
            title={transferNotice.title}
            zIndex={100010}
            onClose={() => setTransferNotice(null)}
            extra={transferNotice.lines && transferNotice.lines.length > 0 ? (
              <ul className="tc-transfer-notice-list">
                {transferNotice.lines.map((line) => <li key={line}>{line}</li>)}
              </ul>
            ) : undefined}
            actions={[{ label: "OK", variant: "primary", onClick: () => setTransferNotice(null) }]}
          >
            {transferNotice.text}
          </ModalDialog>
        )}

        {/* Center Panel: Live Preview */}
        <main className="tc-preview-area">
          <div
            className="tc-preview-wrapper"
            ref={previewWrapperRef}
            style={{
              overflow: previewZoom === "fit" ? "hidden" : "auto",
            }}
          >
            <div
              className="tv-screen"
              style={{
                width: `${tvWidth}px`,
                height: `${tvHeight}px`,
                position: "relative",
                overflow: "hidden",
                borderRadius: "var(--radius)",
                backgroundColor: activeVariant === "fullscreen"
                  ? (settings.backgroundColor && settings.backgroundColor !== "transparent" ? settings.backgroundColor : "#0f1118")
                  : "#0f1118",
                boxShadow: "0 25px 60px -12px rgba(0, 0, 0, 0.7), inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
                flexShrink: 0,
              }}
            >
              {/* Background Plate layer simulating broadcast video for lower-thirds */}
              {activeVariant === "lower-third" && (
                <>
                  <div
                    className="tv-bg-plate"
                    style={{
                      backgroundImage: "url('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&q=80&w=2000')",
                    }}
                  />
                  <div className="tv-gradient" />
                </>
              )}

              <div
                className="preview-canvas"
                ref={layerCanvasRef}
                style={{
                  width: "1920px",
                  height: "1080px",
                  position: "absolute",
                  top: 0,
                  left: 0,
                  transformOrigin: "top left",
                  transform: `scale(${currentScale})`,
                }}
              >
                {previewLayout ? (
                  <>
                    <ThemeLayoutPreview
                      key={layerPlaying ? `play-${layerPlaying}` : "still"}
                      layout={previewLayout}
                      content={layerPreviewContent}
                      animate={layerPlaying > 0}
                      style={{ width: "1920px", height: "1080px" }}
                    />
                    {!layerPlaying && (
                      <LayerCanvasOverlay
                        canvasRef={layerCanvasRef}
                        layout={previewLayout}
                        scale={currentScale}
                        selectedIds={selectedLayerIds}
                        contentKey={layerSample}
                        onSelect={selectLayer}
                        onDraft={(patches) => activeLayout && setDraftLayout(applyLayerPatches(activeLayout, patches))}
                        onCommit={(patches) => activeLayout && commitLayout(applyLayerPatches(activeLayout, patches))}
                        onContextMenu={(_id, x, y) => setLayerMenu({ x, y })}
                      />
                    )}
                    {layerMenu && activeLayout && selectedLayerIds.length > 0 && (() => {
                      const auto = autoCentrePatches(activeLayout, selectedLayerIds, measureLayerRects());
                      return (
                        <LayerContextMenu
                          layout={activeLayout}
                          ids={selectedLayerIds}
                          x={layerMenu.x}
                          y={layerMenu.y}
                          onChange={commitLayout}
                          onSelect={setSelectedLayerIds}
                          onAutoCentre={auto && Object.keys(auto.patches).length ? handleAutoCentre : undefined}
                          onClose={() => setLayerMenu(null)}
                        />
                      );
                    })()}
                  </>
                ) : (
                <iframe
                  key={previewFrameKey}
                  srcDoc={previewHtml}
                  sandbox="allow-same-origin"
                  style={{ width: "1920px", height: "1080px", border: "none", pointerEvents: "none", display: "block" }}
                  title={tr("ui.themePreview")}
                />
                )}
                {showSafeArea && (
                  <div
                    className="tc-safe-area-overlay"
                    style={{
                      position: "absolute",
                      inset: 0,
                      border: "2px dashed rgba(59,130,246,0.6)",
                      pointerEvents: "none",
                      margin: `${settings.safeArea || 40}px`,
                    }}
                  />
                )}
                {showGrid && (
                  <div
                    className="tc-grid-overlay"
                    style={{
                      position: "absolute",
                      inset: 0,
                      pointerEvents: "none",
                      backgroundImage:
                        "linear-gradient(rgba(59,130,246,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(59,130,246,0.15) 1px, transparent 1px)",
                      backgroundSize: "192px 108px",
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          <div className="tc-output-bar">
            {activeLayout && (
              <>
                <span className="tc-output-info">{tr("ui.previewWith")}</span>
                <span className="le-sample-chips">
                  {(Object.keys(LAYER_PREVIEW_SAMPLES) as Array<keyof typeof LAYER_PREVIEW_SAMPLES>).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={`tc-zoom-btn${layerSample === key ? " active" : ""}`}
                      onClick={() => setLayerSample(key)}
                    >
                      {LAYER_PREVIEW_SAMPLES[key].label}
                    </button>
                  ))}
                </span>
                <button
                  type="button"
                  className={`tc-zoom-btn${sampleEditorOpen ? " active" : ""}`}
                  onClick={() => setSampleEditorOpen((open) => !open)}
                  aria-expanded={sampleEditorOpen}
                  title={tr("ui.typeYourOwnWordsToPreviewThis")}
                >
                  {tr("ui.editText")}
                </button>
                <button type="button" className="tc-zoom-btn" onClick={playLayerAnimation} title={tr("ui.playTheInAnimation")}>
                  {tr("ui.play")}
                </button>
                <div className="tc-output-separator" />
              </>
            )}
            <span className="tc-output-info">1920 x 1080</span>
            <span className="tc-output-info">16:9</span>
            <div className="tc-output-separator" />
            <label className="tc-overlay-toggle">
              <input type="checkbox" checked={showSafeArea} onChange={(e) => setShowSafeArea(e.target.checked)} />
              <Eye size={12} />
              {tr("ui.safeArea")}
            </label>
            <label className="tc-overlay-toggle">
              <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} />
              <Grid3X3 size={12} />
              {tr("ui.grid")}
            </label>
          </div>
          {activeLayout && sampleEditorOpen && (() => {
            const own = customSamples[layerSample];
            const sample = LAYER_PREVIEW_SAMPLES[layerSample].content;
            const refLabel = layerSample === "verse" ? i18n.t("ui.reference2") : layerSample === "song" ? i18n.t("ui.songTitle2") : i18n.t("ui.heading");
            return (
              <div className="le-sample-editor" role="group" aria-label={tr("ui.previewText")}>
                <label className="le-sample-editor__field le-sample-editor__field--text">
                  <span>{LAYER_PREVIEW_SAMPLES[layerSample].label} {tr("ui.text2")}</span>
                  <textarea
                    rows={2}
                    value={own?.text ?? sample.text ?? ""}
                    onChange={(e) => updateCustomSample(layerSample, { text: e.target.value })}
                    placeholder={layerSample === "verse" ? tr("ui.typeAVerse") : layerSample === "song" ? tr("ui.typeSongLinesOnePerLine") : tr("ui.typeANote")}
                  />
                </label>
                <label className="le-sample-editor__field">
                  <span>{refLabel}</span>
                  <input
                    type="text"
                    value={own?.reference ?? sample.reference ?? ""}
                    onChange={(e) => updateCustomSample(layerSample, { reference: e.target.value })}
                    placeholder={layerSample === "verse" ? tr("ui.eGPsalm231Kjv") : ""}
                  />
                </label>
                <button
                  type="button"
                  className="tc-zoom-btn"
                  onClick={() => updateCustomSample(layerSample, null)}
                  disabled={!own}
                  title={tr("ui.goBackToTheSampleWords")}
                >
                  {tr("ui.reset")}
                </button>
              </div>
            );
          })()}

          <div className="tc-zoom-controls">
            {(["fit", 50, 75, 100, 125] as const).map((mode) => (
              <button key={mode} className={`tc-zoom-btn${previewZoom === mode ? " active" : ""}`} onClick={() => setPreviewZoom(mode)} title="%`">
                {mode === "fit" ? tr("ui.fit") : `${mode}%`}
              </button>
            ))}
          </div>
        </main>

        {/* Right Panel: Theme Settings */}
        <aside className="tc-inspector">
          <div className="tc-inspector-header">
            <span className="tc-inspector-title le-title-with-help">{tr("ui.settings")} <SectionHelp topic="settings" /></span>
            <div className="tc-inspector-header-actions">
              <span className="tc-inspector-variant-badge">
                {activeVariant === "fullscreen" ? tr("ui.fullscreen") : tr("ui.lowerThird")}
              </span>
              <button
                type="button"
                className="tc-toolbar-btn tc-inspector-reset"
                onClick={handleResetLook}
                disabled={!canResetLook}
                title={tr("ui.putTheLookBackToHowIt", { value: activeVariant === "fullscreen" ? tr("ui.fullscreen") : tr("ui.lowerThird") })}
              >
                <RotateCcw size={13} />
                {tr("ui.reset")}
              </button>
            </div>
          </div>

          {activeLayout ? (
            <div className="tc-inspector-content">
              <LayerPanel
                layout={activeLayout}
                selectedId={selectedLayerId}
                selectedIds={selectedLayerIds}
                onSelect={setSelectedLayerId}
                onToggleSelect={(id) => selectLayer(id, "toggle")}
                onAutoCentre={handleAutoCentre}
                onLayerMenu={(id, x, y) => { if (!selectedLayerIds.includes(id)) setSelectedLayerId(id); setLayerMenu({ x, y }); }}
                onChange={commitLayout}
                mediaItems={backgroundMediaLibrary}
                mediaPreviewSrc={(item) => resolveMediaPreviewSrc(item as MediaItem)}
                onAlign={handleAlignLayer}
                onPickMedia={isTauriRuntime() ? importLinkedMedia : undefined}
                onUploadFiles={uploadThemeMediaFiles}
                onDropPaths={isTauriRuntime() ? importThemeMediaPaths : undefined}
                missingMediaIds={missingMediaIds}
                onRelinkMedia={handleRelinkMedia}
                onImportMedia={async (file) => {
                  try {
                    await saveLibraryMediaFile(file);
                    await refreshBackgroundMediaLibrary();
                  } catch (err) {
                    console.error("[ThemeCreator] Import failed:", err);
                  }
                }}
              />
            </div>
          ) : (
          <>
          <div className="tc-inspector-tabs">
            {INSPECTOR_TABS.map((t) => (
              <button key={t.key} className={`tc-inspector-tab${inspectorTab === t.key ? " active" : ""}`} onClick={() => setInspectorTab(t.key)}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="tc-inspector-content">
            {inspectorTab === "text" && (
              <div className="tc-inspector-panel">
                <div className="tc-inspector-section-title le-title-with-help">{tr("ui.mainText")} <SectionHelp topic="mainText" /></div>
                <div className="typography-row">
                  <div className="select-box" style={{ position: "relative" }} onClick={() => setFontDropdownOpen((v) => !v)}>
                    <span>{FONT_FAMILY_LABELS[settings.fontFamily] ?? tr("ui.select")}</span>
                    <ChevronDown size={14} className="panel-header-icon" />
                    {fontDropdownOpen && (
                      <div className="tc-font-dropdown" onClick={(e) => e.stopPropagation()}>
                        {FONT_FAMILIES.map((f) => (
                          <div key={f} className={`tc-font-option${settings.fontFamily === f ? " active" : ""}`} style={{ fontFamily: f }} onClick={() => { patch({ fontFamily: f }); setFontDropdownOpen(false); }}>
                            {FONT_FAMILY_LABELS[f] ?? f}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="value-box" style={{ display: "flex", gap: 0, padding: 0, overflow: "hidden" }}>
                    <button onClick={() => patch({ fontSize: Math.max(8, settings.fontSize - 2) })} style={{ background: "none", border: "none", color: "var(--on-surface)", cursor: "pointer", padding: "2px 6px", fontSize: 14, lineHeight: 1 }} title={tr("ui.decreaseFontSize")}>-</button>
                    <span style={{ fontSize: 13, minWidth: 34, textAlign: "center", lineHeight: "26px" }}>{settings.fontSize}{tr("ui.px")}</span>
                    <button onClick={() => patch({ fontSize: Math.min(200, settings.fontSize + 2) })} style={{ background: "none", border: "none", color: "var(--on-surface)", cursor: "pointer", padding: "2px 6px", fontSize: 14, lineHeight: 1 }} title={tr("ui.increaseFontSize")}>+</button>
                  </div>
                </div>

                <div className="typography-row" style={{ marginTop: 10 }}>
                  <span className="tc-label-mono">{tr("ui.color2")}</span>
                  <label className="color-box" style={{ backgroundColor: settings.fontColor }}>
                    <input type="color" value={settings.fontColor} onChange={(e) => patch({ fontColor: e.target.value })} style={{ position: "absolute", width: 0, height: 0, opacity: 0, pointerEvents: "none" }} />
                  </label>
                </div>

                <div className="format-group">
                  <button className={`format-btn${settings.fontWeight === "bold" ? " active" : ""}`} onClick={() => patch({ fontWeight: settings.fontWeight === "bold" ? "normal" : "bold" })} title={tr("ui.bold")}><Bold size={16} /></button>
                  <div className="format-divider" />
                  <button className={`format-btn${settings.fontStyle === "italic" ? " active" : ""}`} onClick={() => patch({ fontStyle: settings.fontStyle === "italic" ? "normal" : "italic" })} title={tr("ui.italic")}><Italic size={16} /></button>
                </div>

                <div className="case-group">
                  {([
                    { value: "none" as const, label: tr("ui.normal") },
                    { value: "uppercase" as const, label: tr("ui.upper") },
                    { value: "capitalize" as const, label: tr("ui.title") },
                  ]).map((c) => (
                    <button key={c.value} className={`case-btn${settings.textTransform === c.value ? " active" : ""}`} onClick={() => patch({ textTransform: c.value })}>{c.label}</button>
                  ))}
                </div>

                <div className="format-group">
                  {([
                    { value: "left" as const, IconComp: AlignLeft },
                    { value: "center" as const, IconComp: AlignCenter },
                    { value: "right" as const, IconComp: AlignRight },
                  ]).map((a) => (
                    <button key={a.value} className={`format-btn${settings.textAlign === a.value ? " active" : ""}`} onClick={() => patch({ textAlign: a.value })} title={a.value}>
                      <a.IconComp size={16} />
                    </button>
                  ))}
                </div>

                <div className="slider-row">
                  <div className="slider-wrapper" style={{ flex: 1 }}>
                    <span>{tr("ui.lineHeight")}</span>
                    <input type="range" min={1} max={3} step={0.1} value={settings.lineHeight} onChange={(e) => patch({ lineHeight: Number(e.target.value) })} />
                    <div className="slider-val">{settings.lineHeight}</div>
                  </div>
                </div>

                <div className="tc-inspector-divider">
                  <div className="tc-inspector-section-title le-title-with-help">{tr("ui.reference")} <SectionHelp topic="reference" /></div>
                  <div className="case-group">
                    {([{ value: "top" as const, label: tr("ui.above") }, { value: "bottom" as const, label: tr("ui.below") }]).map((p) => (
                      <button key={p.value} className={`case-btn${settings.refPosition === p.value ? " active" : ""}`} onClick={() => patch({ refPosition: p.value })}>{p.label}</button>
                    ))}
                  </div>

                  <div className="format-group" style={{ marginTop: "6px" }}>
                    {([
                      { value: "left" as const, IconComp: AlignLeft, label: tr("ui.left") },
                      { value: "center" as const, IconComp: AlignCenter, label: tr("ui.center") },
                      { value: "right" as const, IconComp: AlignRight, label: tr("ui.right") },
                    ]).map((a) => (
                      <button key={a.value} className={`format-btn${settings.refTextAlign === a.value ? " active" : ""}`} onClick={() => patch({ refTextAlign: a.value })} title={a.label}>
                        <a.IconComp size={16} />
                      </button>
                    ))}
                  </div>

                  <div className="case-group" style={{ marginTop: "6px" }}>
                    {([
                      { value: "uppercase" as const, label: tr("ui.upper2") },
                      { value: "capitalize" as const, label: tr("ui.title") },
                      { value: "none" as const, label: tr("ui.normal") },
                    ]).map((c) => (
                      <button key={c.value} className={`case-btn${settings.refTextTransform === c.value ? " active" : ""}`} onClick={() => patch({ refTextTransform: c.value })}>{c.label}</button>
                    ))}
                  </div>

                  <div className="slider-row">
                    <div className="slider-wrapper" style={{ flex: 1 }}>
                      <span>SIZE</span>
                      <input type="range" min={12} max={72} step={1} value={settings.refFontSize} onChange={(e) => patch({ refFontSize: Number(e.target.value) })} />
                      <div className="slider-val">{settings.refFontSize}{tr("ui.px")}</div>
                    </div>
                  </div>

                  <div className="slider-row">
                    <div className="slider-wrapper" style={{ flex: 1 }}>
                      <span>{tr("ui.letterSpacing")}</span>
                      <input type="range" min={0} max={6} step={0.5} value={settings.refLetterSpacing || 0} onChange={(e) => patch({ refLetterSpacing: Number(e.target.value) })} />
                      <div className="slider-val">{settings.refLetterSpacing || 0}{tr("ui.px")}</div>
                    </div>
                  </div>

                  <div className="slider-row">
                    <div className="slider-wrapper" style={{ flex: 1 }}>
                      <span>{tr("ui.spacing")}</span>
                      <input type="range" min={4} max={40} step={2} value={settings.refSpacing || 16} onChange={(e) => patch({ refSpacing: Number(e.target.value) })} />
                      <div className="slider-val">{settings.refSpacing || 16}{tr("ui.px")}</div>
                    </div>
                  </div>

                  <div className="typography-row">
                    <span className="tc-label-mono">{tr("ui.color2")}</span>
                    <label className="color-box" style={{ backgroundColor: settings.refFontColor }}>
                      <input type="color" value={settings.refFontColor} onChange={(e) => patch({ refFontColor: e.target.value })} style={{ position: "absolute", width: 0, height: 0, opacity: 0, pointerEvents: "none" }} />
                    </label>
                  </div>

                  <div className="tc-inspector-toggle-row" style={{ marginTop: "10px" }}>
                    <span className="tc-label-mono">{tr("ui.badgeBox")}</span>
                    <button className="tc-toggle-switch" data-active={settings.referenceBackgroundEnabled} onClick={() => patch({ referenceBackgroundEnabled: !settings.referenceBackgroundEnabled })} title={tr("ui.toggleReferenceBadge")}>
                      <span className="tc-toggle-knob" />
                    </button>
                  </div>

                  {settings.referenceBackgroundEnabled && (
                    <>
                      <div className="case-group" style={{ marginTop: "6px" }}>
                        {([
                          { value: "solid" as const, label: tr("ui.solid") },
                          { value: "pill" as const, label: tr("ui.pill") },
                          { value: "outline" as const, label: tr("ui.outline") },
                        ]).map((st) => (
                          <button key={st.value} className={`case-btn${settings.referenceBackgroundStyle === st.value ? " active" : ""}`} onClick={() => patch({ referenceBackgroundStyle: st.value })}>{st.label}</button>
                        ))}
                      </div>
                      <div className="typography-row" style={{ marginTop: "6px" }}>
                        <span className="tc-label-mono">{tr("ui.badgeColor")}</span>
                        <label className="color-box" style={{ backgroundColor: settings.referenceBackgroundColor }}>
                          <input type="color" value={settings.referenceBackgroundColor} onChange={(e) => patch({ referenceBackgroundColor: e.target.value })} style={{ position: "absolute", width: 0, height: 0, opacity: 0, pointerEvents: "none" }} />
                        </label>
                      </div>
                      <div className="slider-row">
                        <div className="slider-wrapper" style={{ flex: 1 }}>
                          <span>{tr("ui.badgeRadius")}</span>
                          <input type="range" min={0} max={24} step={1} value={settings.referenceBackgroundRadius ?? 4} onChange={(e) => patch({ referenceBackgroundRadius: Number(e.target.value) })} />
                          <div className="slider-val">{settings.referenceBackgroundRadius ?? 4}{tr("ui.px")}</div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {inspectorTab === "background" && (
              <div className="tc-inspector-panel">
                <div className="bg-row" onClick={openBackgroundModal} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openBackgroundModal(); } }}>
                  <div className="bg-thumb">
                    {activeBackgroundPreviewSrc ? (
                      <img src={activeBackgroundPreviewSrc} alt={tr("ui.background")} />
                    ) : (
                      <div style={{ width: "100%", height: "100%", background: backgroundColorValue !== "transparent" ? backgroundColorValue : "var(--tc-outline-variant)" }} />
                    )}
                  </div>
                  <div className="bg-info">
                    <div className="bg-title">{backgroundPreviewTypeLabel}</div>
                    <div className="bg-subtitle">{backgroundPreviewNameLabel}</div>
                  </div>
                  <button className="bg-change-btn" onClick={(e) => { e.stopPropagation(); openBackgroundModal(); }} title={tr("ui.change")}>{tr("ui.change")}</button>
                </div>
                <div className="opacity-row">
                  <span>{tr("ui.opacity")}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={backgroundOpacityPercent}
                    onChange={(e) => {
                      const nextOpacity = Number(e.target.value) / 100;
                      patch(activeVariant === "fullscreen" ? { backgroundOpacity: nextOpacity } : { boxOpacity: nextOpacity });
                    }}
                  />
                  <span>{backgroundOpacityPercent}%</span>
                </div>
                {activeVariant === "fullscreen" && (
                  <div className="tc-inspector-divider">
                    <div className="tc-inspector-toggle-row">
                      <span className="tc-label-mono">{tr("ui.shade")}</span>
                      <button className="tc-toggle-switch" data-active={settings.fullscreenShadeEnabled} onClick={() => patch({ fullscreenShadeEnabled: !settings.fullscreenShadeEnabled })} title={tr("ui.toggleShade")}>
                        <span className="tc-toggle-knob" />
                      </button>
                    </div>
                    {settings.fullscreenShadeEnabled && (
                      <div className="slider-row">
                        <div className="slider-wrapper" style={{ flex: 1 }}>
                          <span>{tr("ui.shadeOpacity")}</span>
                          <input type="range" min={0} max={100} step={1} value={Math.round(settings.fullscreenShadeOpacity * 100)} onChange={(e) => patch({ fullscreenShadeOpacity: Number(e.target.value) / 100 })} />
                          <div className="slider-val">{Math.round(settings.fullscreenShadeOpacity * 100)}%</div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {inspectorTab === "position" && (
              <div className="tc-inspector-panel">
                <div className="tc-inspector-section-title le-title-with-help">{tr("ui.screenSpace")} <SectionHelp topic="screenSpace" /></div>
                <div className="slider-row">
                  <div className="slider-wrapper" style={{ flex: 1 }}>
                    <span>{tr("ui.padding")}</span>
                    <input type="range" min={0} max={120} value={settings.padding} onChange={(e) => patch({ padding: Number(e.target.value) })} />
                    <div className="slider-val">{settings.padding}{tr("ui.px")}</div>
                  </div>
                </div>
                <div className="slider-row">
                  <div className="slider-wrapper" style={{ flex: 1 }}>
                    <span>{tr("ui.safeArea2")}</span>
                    <input type="range" min={0} max={200} value={settings.safeArea} onChange={(e) => patch({ safeArea: Number(e.target.value) })} />
                    <div className="slider-val">{settings.safeArea}{tr("ui.px")}</div>
                  </div>
                </div>

                {activeVariant === "lower-third" && (
                  <div className="tc-inspector-divider">
                    <div className="tc-inspector-section-title le-title-with-help">{tr("ui.lowerThird3")} <SectionHelp topic="lowerThird" /></div>
                    <div className="case-group">
                      {([{ value: "left" as const, label: tr("ui.left") }, { value: "center" as const, label: tr("ui.center") }, { value: "right" as const, label: tr("ui.right") }]).map((p) => (
                        <button key={p.value} className={`case-btn${settings.lowerThirdPosition === p.value ? " active" : ""}`} onClick={() => patch({ lowerThirdPosition: p.value })}>{p.label}</button>
                      ))}
                    </div>
                    <div className="case-group">
                      {SIMPLE_LT_WIDTHS.map((w) => (
                        <button key={w.value} className={`case-btn${settings.lowerThirdWidthPreset === w.value ? " active" : ""}`} onClick={() => patch({ lowerThirdWidthPreset: w.value })}>{w.label}</button>
                      ))}
                    </div>
                    <div className="case-group">
                      {SIMPLE_LT_SIZES.map((s) => (
                        <button key={s.value} className={`case-btn${settings.lowerThirdSize === s.value ? " active" : ""}`} onClick={() => patch({ lowerThirdSize: s.value })}>{s.label}</button>
                      ))}
                    </div>
                    <div className="slider-row">
                      <div className="slider-wrapper" style={{ flex: 1 }}>
                        <span>{tr("ui.height")}</span>
                        <input type="range" min={0} max={650} step={10} value={settings.lowerThirdHeight} onChange={(e) => patch({ lowerThirdHeight: Number(e.target.value) })} />
                        <div className="slider-val">{settings.lowerThirdHeight || tr("ui.auto")}</div>
                      </div>
                    </div>
                    <div className="slider-row">
                      <div className="slider-wrapper" style={{ flex: 1 }}>
                        <span>{tr("ui.corners")}</span>
                        <input type="range" min={0} max={40} value={settings.borderRadius} onChange={(e) => patch({ borderRadius: Number(e.target.value) })} />
                        <div className="slider-val">{settings.borderRadius}{tr("ui.px")}</div>
                      </div>
                    </div>
                    <div className="typography-row" style={{ marginTop: "8px" }}>
                      <span className="tc-label-mono">{tr("ui.cardColor")}</span>
                      <label className="color-box" style={{ backgroundColor: settings.boxBackground !== "transparent" ? settings.boxBackground : "var(--surface-raised)" }}>
                        <input type="color" value={settings.boxBackground.startsWith("#") ? settings.boxBackground : "#1e293b"} onChange={(e) => patch({ boxBackground: e.target.value })} style={{ position: "absolute", width: 0, height: 0, opacity: 0, pointerEvents: "none" }} />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}

            {inspectorTab === "effects" && (
              <div className="tc-inspector-panel">
                <div className="tc-inspector-section-title le-title-with-help">{tr("ui.animation")} <SectionHelp topic="classicAnimation" /></div>
                <div className="btn-group" style={{ flexWrap: "wrap", gap: "4px" }}>
                  {([
                    { value: "none" as const, label: tr("ui.none") },
                    { value: "fade" as const, label: tr("ui.fade") },
                    { value: "slide-up" as const, label: tr("ui.slideUp") },
                  ]).map((a) => (
                    <button key={a.value} className={`btn-tab${settings.animation === a.value ? " active" : ""}`} onClick={() => patch({ animation: a.value })}>{a.label}</button>
                  ))}
                </div>
                <div className="case-group">
                  {([
                    { value: 250, label: tr("ui.fast") },
                    { value: 500, label: tr("ui.normal") },
                    { value: 800, label: tr("ui.smooth") },
                  ]).map((d) => (
                    <button key={d.value} className={`case-btn${Math.abs(settings.animationDuration - d.value) <= 75 ? " active" : ""}`} onClick={() => patch({ animationDuration: d.value })}>{d.label}</button>
                  ))}
                </div>

                <div className="tc-inspector-divider">
                  <div className="tc-inspector-section-title le-title-with-help">{tr("ui.readability")} <SectionHelp topic="readability" /></div>
                  <div className="slider-row">
                    <div className="slider-wrapper" style={{ flex: 1 }}>
                      <span>{tr("ui.shadow")}</span>
                      <input type="range" min={0} max={20} step={1} value={settings.textShadow !== "none" ? (Number(settings.textShadow.match(/(\d+)px/)?.[1]) || 0) : 0} onChange={(e) => { const v = Number(e.target.value); patch({ textShadow: v > 0 ? `0 2px ${v}px rgba(0,0,0,0.6)` : "none" }); }} />
                    </div>
                  </div>
                  <div className="tc-inspector-toggle-row">
                    <span className="tc-label-mono">{tr("ui.outline2")}</span>
                    <button className="tc-toggle-switch" data-active={settings.textOutline} onClick={() => patch({ textOutline: !settings.textOutline })} title={tr("ui.toggleOutline")}>
                      <span className="tc-toggle-knob" />
                    </button>
                  </div>
                  {settings.textOutline && (
                    <>
                      <div className="typography-row" style={{ marginBottom: "8px" }}>
                        <span className="tc-label-mono">{tr("ui.color2")}</span>
                        <label className="color-box" style={{ backgroundColor: settings.textOutlineColor }}>
                          <input type="color" value={settings.textOutlineColor} onChange={(e) => patch({ textOutlineColor: e.target.value })} style={{ position: "absolute", width: 0, height: 0, opacity: 0, pointerEvents: "none" }} />
                        </label>
                      </div>
                      <div className="slider-row">
                        <div className="slider-wrapper" style={{ flex: 1 }}>
                          <span>{tr("ui.width")}</span>
                          <input type="range" min={1} max={8} step={0.5} value={settings.textOutlineWidth} onChange={(e) => patch({ textOutlineWidth: Number(e.target.value) })} />
                          <div className="slider-val">{settings.textOutlineWidth}{tr("ui.px")}</div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
          </>
          )}
        </aside>
      </div>

      {/* Background Picker Modal */}
      {confirmClose && (
        <div className="tc-modal-overlay" onClick={() => setConfirmClose(false)}>
          <div className="tc-modal-panel tc-confirm-panel" role="alertdialog" aria-labelledby="tc-confirm-title" onClick={(e) => e.stopPropagation()}>
            <div className="tc-modal-header">
              <span id="tc-confirm-title">{tr("ui.doYouWantToSave")}</span>
            </div>
            <div className="tc-modal-body">
              <p className="tc-confirm-text">{tr("ui.youHaveUnsavedChangesToThisTheme")}</p>
            </div>
            <div className="tc-modal-footer tc-confirm-actions">
              <button className="tc-toolbar-btn" onClick={() => setConfirmClose(false)}>{tr("ui.keepEditing")}</button>
              <button className="tc-toolbar-btn" onClick={onClose}>{tr("ui.donTSave")}</button>
              <button className="tc-toolbar-btn tc-toolbar-btn--save" onClick={() => { setConfirmClose(false); handleSave(); }}>
                <Save size={16} />
                {tr("ui.save")}
              </button>
            </div>
          </div>
        </div>
      )}
      {showBackgroundModal && (
        <div className="tc-modal-overlay" onClick={() => setShowBackgroundModal(false)}>
          <div className="tc-modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="tc-modal-header">
              <span>{tr("ui.chooseBackground")}</span>
              <button className="icon-btn" onClick={() => setShowBackgroundModal(false)} title={tr("ui.close")}><X size={16} /></button>
            </div>
            <div className="tc-modal-tabs">
              {BACKGROUND_PICKER_TABS.map((t) => (
                <button key={t.value} className={`tc-modal-tab${bgTab === t.value ? " active" : ""}`} onClick={() => setBgTab(t.value)}>{t.label}</button>
              ))}
            </div>
            <div className="tc-modal-body">
              <input ref={bgImportInputRef} type="file" accept={MEDIA_FILE_ACCEPT} style={{ display: "none" }} onChange={handleBgImportFile} />
              {bgTab === "color" && (
                <div className="tc-color-grid">
                  {BACKGROUND_COLOR_SWATCHES.map((swatch) => (
                    <button key={swatch} className={`tc-color-swatch${bgPickerColor === swatch ? " active" : ""}`} style={{ backgroundColor: swatch }} onClick={() => setBgPickerColor(swatch)} />
                  ))}
                  <div className="tc-color-custom">
                    <input type="color" value={bgPickerInputColor} onChange={(e) => setBgPickerColor(e.target.value)} />
                    <span>{bgPickerColor}</span>
                  </div>
                </div>
              )}
              {bgTab === "transparent" && (
                <div className="tc-transparent-option">
                  <button className="tc-transparent-btn" onClick={handleBgTransparent} title={tr("ui.transparentBackground")}>{tr("ui.transparentBackground")}</button>
                </div>
              )}
              {bgTab === "my-images" && (
                <div className="tc-media-grid">
                  <button className="tc-media-thumb tc-media-thumb--import" onClick={() => void handleBgImportClick("image")} disabled={bgImporting} title={tr("ui.importImages")}>
                    <Plus size={20} />
                    <span>{bgImporting ? tr("ui.importing") : tr("ui.uploadImage")}</span>
                  </button>
                  {backgroundMediaLibrary.filter((item) => item.type === "image").map((item) => (
                    <button key={item.id} className={`tc-media-thumb${missingMediaIds.has(item.id) ? " tc-media-thumb--missing" : ""}`} title={missingMediaIds.has(item.id) ? tr("ui.fileNotFoundAtItsOriginalLocation", { name: item.name }) : item.name} onClick={() => handleBgSelectImage(item.url)}>
                      <img src={resolveMediaPreviewSrc(item)} alt={item.name} />
                    </button>
                  ))}
                </div>
              )}
              {bgTab === "my-videos" && (
                <div className="tc-media-grid">
                  <button className="tc-media-thumb tc-media-thumb--import" onClick={() => void handleBgImportClick("video")} disabled={bgImporting} title={tr("ui.uploadAVideoFromThisComputerLinked")}>
                    <Plus size={20} />
                    <span>{bgImporting ? tr("ui.importing") : tr("ui.uploadVideo")}</span>
                  </button>
                  {backgroundMediaLibrary.filter((item) => item.type === "video").map((item) => (
                    <button key={item.id} className={`tc-media-thumb tc-media-thumb--video${missingMediaIds.has(item.id) ? " tc-media-thumb--missing" : ""}`} onClick={() => handleBgSelectVideo(item.url)} title={missingMediaIds.has(item.id) ? tr("ui.fileNotFoundAtItsOriginalLocation", { name: item.name }) : item.name}>
                      {item.thumbnailUrl ? (
                        <img src={item.thumbnailUrl} alt={item.name} loading="lazy" decoding="async" />
                      ) : (
                        <Icon name="videocam" size={24} />
                      )}
                    </button>
                  ))}
                  {activeVariant === "fullscreen" && templateVideoAssets.filter((asset) => !findTemplateVideoDownload(asset)).map((asset) => (
                    <div
                      key={asset.id}
                      className="tc-media-thumb tc-media-thumb--video"
                      title={asset.fileName}
                      onPointerEnter={() => startAssetPreview(asset.id)}
                      onPointerLeave={() => stopAssetPreview(asset.id)}
                    >
                      <TemplateVideoPreview asset={asset} playing={previewAssetId === asset.id} />
                      <button className="tc-media-download" onClick={() => handleTemplateVideoDownload(asset)} title={tr("ui.download")}>
                        <Icon name="download" size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {bgTab === "patterns" && (
                <div className="tc-media-grid">
                  {BACKGROUND_PATTERNS.map((p) => (
                    <button key={p.label} className="tc-media-thumb" onClick={() => handleBgSelectPattern(p.src)}>
                      <img src={p.src} alt={p.label} />
                    </button>
                  ))}
                </div>
              )}
            </div>
            {bgTab === "color" && (
              <div className="tc-modal-footer">
                <button className="tc-modal-confirm" onClick={handleBgColorPickerConfirm} title={tr("ui.apply")}>{tr("ui.applyColor")}</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(<>{modalContent}{themeGate.modal}</>, document.body)
    : modalContent;
}
