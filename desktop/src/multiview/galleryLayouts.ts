/**
 * galleryLayouts.ts — JSON-driven Multi-View layout definitions
 *
 * Sources layouts from two places:
 *   1. All TEMPLATE_LIBRARY entries from templates.ts (auto-mapped)
 *   2. Extra hand-crafted gallery layouts (GALLERY_EXTRA)
 *
 * New layouts can be added without changing frontend code —
 * either append to GALLERY_EXTRA or add to TEMPLATE_LIBRARY.
 */

import i18n from "../i18n";
import { TEMPLATE_LIBRARY } from "./templates";
import type { TemplateDefinition } from "./types";

const OVERLAY_CORNERS: Record<string, string> = {
  "top left": "ui.topLeft",
  "top right": "ui.topRight",
  "bottom left": "ui.bottomLeft",
  "bottom right": "ui.bottomRight",
};

export type GalleryLayoutCategory =
  | "cameras"
  | "scripture"
  | "translation"
  | "speaker-focus"
  | "hybrid"
  | "multimedia"
  | "custom"
  | "added";

/** A box that is not a rectangle. The two diagonals are the halves of one slanted line. */
export type SlotShape = "circle" | "diagonal-left" | "diagonal-right";

export interface GallerySlot {
  id: string;
  label: string;
  /** OBS source kind the slot expects */
  contentType: "camera" | "scripture" | "translation" | "lower-third" | "browser" | "image";
  /** Position on 1920×1080 canvas */
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  shape?: SlotShape;
}

export interface GalleryLayout {
  id: string;
  name: string;
  description: string;
  category: GalleryLayoutCategory;
  slots: GallerySlot[];
  useCases: string[];
  /** Scene name prefix used when creating in OBS */
  scenePrefix: string;
  /** Optional frame defaults applied when this layout is selected in the dock. */
  defaultFrameId?: string | null;
  defaultSlotFrames?: Record<string, string>;
}

export const GALLERY_CATEGORIES: { key: GalleryLayoutCategory | "all"; label: string; icon: string }[] = [
  { key: "all", get label() { return i18n.t("ui.all"); }, icon: "apps" },
  { key: "added", get label() { return i18n.t("ui.added"); }, icon: "check_circle" },
  { key: "cameras", label: "Multi-source", icon: "view_week" },
  { key: "scripture", get label() { return i18n.t("ui.scripture"); }, icon: "menu_book" },
  { key: "translation", get label() { return i18n.t("ui.translation"); }, icon: "translate" },
  { key: "speaker-focus", get label() { return i18n.t("ui.speakerFocus"); }, icon: "person" },
  { key: "hybrid", get label() { return i18n.t("ui.combined"); }, icon: "dashboard" },
  { key: "multimedia", get label() { return i18n.t("ui.media"); }, icon: "perm_media" },
  { key: "custom", get label() { return i18n.t("ui.custom2"); }, icon: "tune" },
];

// ── Template → Gallery mapping helpers ─────────────────────────────────────

const CATEGORY_MAP: Record<string, GalleryLayoutCategory> = {
  sermon: "speaker-focus",
  worship: "hybrid",
  "multi-camera": "cameras",
  announcement: "custom",
  multimedia: "multimedia",
  ceremony: "hybrid",
  youth: "custom",
  kids: "custom",
};

/**
 * Gallery copy describes the arrangement, not the equipment a user may put
 * into it. The underlying template names stay unchanged for compatibility;
 * these names are used by the user-facing gallery and Dock list.
 */
const GALLERY_COPY_OVERRIDES: Record<string, Pick<GalleryLayout, "name" | "description">> = {
  "tpl_two-up-split": {
    name: "Two-Up Split",
    get description() { return i18n.t("ui.twoEqualContentAreasSideBySide"); },
  },
  "tpl_pre-service": {
    name: "Centered Content",
    get description() { return i18n.t("ui.aCenteredContentAreaOnABranded"); },
  },
  "tpl_quad": {
    name: "Four-Up Grid",
    get description() { return i18n.t("ui.fourEqualContentAreasForMonitoringOr"); },
  },
  "tpl_sermon-scripture": {
    name: "Main Content + Scripture",
    get description() { return i18n.t("ui.aLargeContentAreaBesideAScripture"); },
  },
  "tpl_three-up": {
    name: "Three-Up Columns",
    get description() { return i18n.t("ui.threeEqualContentAreasForMonitoringOr"); },
  },
  "tpl_six-up": {
    name: "Six-Up Grid",
    get description() { return i18n.t("ui.sixEqualContentAreasForMonitoringMultiple"); },
  },
  "tpl_multimedia-scene-portrait": {
    name: "Main + Portrait Panel",
    get description() { return i18n.t("ui.aFullCanvasAreaWithAPortrait"); },
  },
  "tpl_multimedia-scene-half-left": {
    name: "Main + Left Panel",
    get description() { return i18n.t("ui.aFullCanvasAreaWithAHalf"); },
  },
};

const GALLERY_TAG_LABELS: Record<string, string> = {
  camera: "content",
  "multi-camera": "multi-source",
  logo: "overlay",
  branding: "overlays",
  scene: "content",
};

function mapContentType(regionType: string, name: string, slotLabel?: string): GallerySlot["contentType"] {
  const haystack = `${name} ${slotLabel || ""}`.toLowerCase();
  if (regionType === "image-overlay") return "image";
  if (regionType === "color") return "lower-third";
  if (regionType === "browser") return "browser";
  if (regionType === "media") return "camera";
  if (regionType === "video-input") return "camera";
  // obs-scene — infer from name
  if (/scripture|verse|bible|notes|liturgy|reading/.test(haystack)) return "scripture";
  if (/translation|lang(uage)?|caption|subtitle/.test(haystack)) return "translation";
  if (/lower.?third|name.?bar|info.?text|info.?strip|topic|hashtag/.test(haystack)) return "lower-third";
  if (/logo|photo|qr|frame|overlay|graphic/.test(haystack)) return "image";
  return "camera";
}

function getGallerySlotLabel(
  contentType: GallerySlot["contentType"],
  name: string,
  slotLabel?: string,
): string {
  const label = (slotLabel || name).trim();

  if (contentType === "camera" && /^(main|primary|full[- ]screen)\s+(source|slot)$/i.test(label)) {
    return i18n.t("ui.mainContent");
  }

  if (contentType === "camera" && /camera/i.test(label)) {
    return label.replace(/camera/gi, "content");
  }

  if (contentType === "image" && /logo/i.test(label)) {
    const position = label.match(/top[- ]left|top[- ]right|bottom[- ]left|bottom[- ]right/i)?.[0];
    return position ? i18n.t("ui.overlay2", { value: i18n.t(OVERLAY_CORNERS[position.toLowerCase().replace(/-/g, " ")]).toLowerCase() }) : i18n.t("ui.overlayArea");
  }

  return label;
}

function getGalleryUseCases(tags: string[]): string[] {
  return tags.slice(0, 3).map((tag) => GALLERY_TAG_LABELS[tag.toLowerCase()] ?? tag);
}

function templateToGalleryLayout(tpl: TemplateDefinition): GalleryLayout {
  const id = tpl.id.replace("tpl_", "");
  const copy = GALLERY_COPY_OVERRIDES[tpl.id];
  return {
    id,
    name: copy?.name ?? tpl.name,
    description: copy?.description ?? tpl.description,
    category: CATEGORY_MAP[tpl.category] || "custom",
    scenePrefix: `MultiView - ${tpl.name}`,
    useCases: getGalleryUseCases(tpl.tags),
    defaultFrameId: tpl.dockFrameId,
    defaultSlotFrames: tpl.dockSlotFrames
      ? Object.fromEntries(
          Object.entries(tpl.dockSlotFrames).map(([key, value]) => [key.replace(/^tpl_r_/, ""), value]),
        )
      : undefined,
    slots: tpl.regions.map((r) => ({
      id: r.id.replace("tpl_r_", ""),
      label: getGallerySlotLabel(
        mapContentType(r.type, r.name, r.slotLabel),
        r.name,
        r.slotLabel,
      ),
      contentType: mapContentType(r.type, r.name, r.slotLabel),
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
      zIndex: r.zIndex,
    })),
  };
}

// ── Auto-generated from templates.ts ───────────────────────────────────────

const GALLERY_FROM_TEMPLATES: GalleryLayout[] = TEMPLATE_LIBRARY.map(templateToGalleryLayout);

// ── Extra hand-crafted layouts (not in TEMPLATE_LIBRARY) ───────────────────

const GALLERY_EXTRA: GalleryLayout[] = [];

// ── Exported combined list ─────────────────────────────────────────────────

export const GALLERY_LAYOUTS: GalleryLayout[] = [
  ...GALLERY_FROM_TEMPLATES,
  ...GALLERY_EXTRA,
];
