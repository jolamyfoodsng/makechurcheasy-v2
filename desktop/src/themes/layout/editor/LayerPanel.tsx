/**
 * LayerPanel — the right-hand panel of the Theme Editor for layer themes:
 * the layers list (top = drawn last) and an inspector for the selected layer.
 */
import { useTranslation } from "react-i18next";
import i18n from "../../../i18n";
import { useRef, useState, type ReactNode } from "react";
import {
  AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignLeft, AlignRight,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart,
  Eye, EyeOff, Film, Images, Italic, Lock, Underline, Unlock,
} from "../../../components/icons/NativeIcons";
import ModalDialog from "../../../components/ModalDialog";
import { SectionHelp } from "./editorHelp";
import "./layerEditor.css";
import type { AnimationPreset, LayerAnimation, LayerStyle, LayerType, SegmentStyle, ThemeLayer, ThemeLayout, WarnLevel } from "../types";
import {
  addLayer,
  duplicateLayer,
  getLayer,
  moveLayer,
  removeLayer,
  COUNTDOWN_TEXT_ROLES,
  roleForContent,
  TEXT_ROLES,
  updateLayer,
  updateLayerStyle,
  isBackdropLayer,
  type AlignHow,
} from "./layoutOps";
import { headingLayers, hasHeading, isHeadingShown } from "../heading";
import { themeMediaUrl, type MediaRef } from "./mediaUrl";
import MediaUploadPanel from "./MediaUploadPanel";
import type { UploadKind, UploadRow } from "./mediaUpload";
import { BACKGROUND_PATTERNS } from "../../../library/backgroundAssets";
import { PATTERN_GLOW_LAYER_ID, PATTERN_LAYER_ID } from "../backgroundPatterns";

/** What came of adding pictures or videos: the library items made, and what was left out and why. */
export interface LayerMediaAddResult {
  added: LayerMediaItem[];
  notAdded: Array<{ name: string; reason: string }>;
}

/** A Media Library item, as much as the picker needs. */
export interface LayerMediaItem extends MediaRef {
  id: string;
  name: string;
  type: "image" | "video" | "audio";
  thumbnailUrl?: string;
}

const FONTS = [
  "Montserrat", "Inter", "Outfit", "Work Sans", "Source Sans 3", "Noto Sans", "Karla", "Sora", "Space Grotesk",
  "Roboto Condensed", "Barlow Condensed", "Oswald", "Bebas Neue", "Rajdhani", "Orbitron",
  "Libre Baskerville", "Playfair Display", "Source Serif 4", "EB Garamond", "Cormorant Garamond", "Cinzel",
  "Caveat", "Dancing Script", "Great Vibes", "Satisfy", "Arial",
];

/** Font weights by the names people know (CSS number first). */
const FONT_WEIGHTS = (): ReadonlyArray<readonly [number, string]> => [
  [300, i18n.t("ui.light")], [400, i18n.t("ui.regular")], [500, i18n.t("ui.medium")], [600, i18n.t("ui.semibold")], [700, i18n.t("ui.bold")], [800, i18n.t("ui.extraBold")], [900, i18n.t("ui.black")],
];

/** Extra fonts the built-in countdown designs ship (public/fonts/countdown-fonts.css). */
const COUNTDOWN_FONTS = [...FONTS.slice(0, -1), "Anton", "Kaushan Script", "Archivo Black", "Arial"];

const WARN_DEFAULT_COLORS: Record<WarnLevel, string> = { green: "#22c55e", yellow: "#eab308", red: "#ef4444" };

const ANIMATIONS: Array<{ id: AnimationPreset; label: string }> = [
  { id: "none", get label() { return i18n.t("ui.none"); } },
  { id: "fade", get label() { return i18n.t("ui.fade"); } },
  { id: "slide-up", get label() { return i18n.t("ui.slideUp2"); } },
  { id: "slide-down", get label() { return i18n.t("ui.slideDown"); } },
  { id: "slide-left", get label() { return i18n.t("ui.slideFromRight"); } },
  { id: "slide-right", get label() { return i18n.t("ui.slideFromLeft"); } },
  { id: "wipe-left", get label() { return i18n.t("ui.wipeLeftToRight"); } },
  { id: "wipe-right", get label() { return i18n.t("ui.wipeRightToLeft"); } },
  { id: "wipe-up", get label() { return i18n.t("ui.wipeUpward"); } },
  { id: "wipe-down", get label() { return i18n.t("ui.wipeDownward"); } },
  { id: "grow-x", get label() { return i18n.t("ui.growSideways"); } },
  { id: "grow-y", get label() { return i18n.t("ui.growUpDown"); } },
  { id: "scale", get label() { return i18n.t("ui.scale"); } },
  { id: "pop", get label() { return i18n.t("ui.pop"); } },
  { id: "blur-in", get label() { return i18n.t("ui.blurIn"); } },
  { id: "word-rise", get label() { return i18n.t("ui.wordsRise"); } },
  { id: "line-rise", get label() { return i18n.t("ui.linesRise"); } },
];

const TYPE_LABEL: Record<LayerType, string> = { get text() { return i18n.t("ui.text"); }, get box() { return i18n.t("ui.box"); }, get image() { return i18n.t("ui.image"); }, get divider() { return i18n.t("ui.line2"); } };
const LAYER_HELP_TOPIC = { text: "layerText", box: "layerBox", image: "layerImage", divider: "layerDivider" } as const satisfies Record<LayerType, string>;

interface Props {
  layout: ThemeLayout;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (layout: ThemeLayout) => void;
  /** Media Library pictures and videos for box backgrounds. */
  mediaItems?: LayerMediaItem[];
  /** Preview address for a library item in the app. */
  mediaPreviewSrc?: (item: LayerMediaItem) => string;
  /** Save a picture or video from this computer into the Media Library (the list then refreshes). */
  onImportMedia?: (file: File) => Promise<void> | void;
  /** Move the selected layer to a side or the middle of the screen (or of the box it sits in). */
  onAlign?: (how: AlignHow) => void;
  /**
   * Desktop app: pick pictures or videos with the system file dialog and link them (no copy into
   * the app's folders, which would use the church's disk space). Returns the items added.
   */
  onPickMedia?: (kind: "image" | "video") => Promise<LayerMediaAddResult>;
  /**
   * Files dropped on the Upload tab (or chosen with the browser's file input): add them to the
   * Media Library, within the plan's limits, and say what was added.
   */
  onUploadFiles?: (kind: "image" | "video", files: File[]) => Promise<LayerMediaAddResult>;
  /** Desktop: files dropped on the Upload tab, by path (the app catches drops before the page sees them). */
  onDropPaths?: (kind: "image" | "video", paths: string[]) => Promise<LayerMediaAddResult>;
  /** Library items whose original file can no longer be found. */
  missingMediaIds?: ReadonlySet<string>;
  /** Ask the person to locate a moved file again. */
  onRelinkMedia?: (id: string) => Promise<void> | void;
  /** Every selected layer (several when Shift / Ctrl / Cmd-clicked); `selectedId` is the one shown here. */
  selectedIds?: string[];
  /** Shift / Ctrl / Cmd-click in the layer list: add to or take out of the selection. */
  onToggleSelect?: (id: string) => void;
  /** "Auto": centre what is inside the selected box or bar. */
  onAutoCentre?: () => void;
  /** Right-click on a layer in the list (screen coordinates). */
  onLayerMenu?: (id: string, clientX: number, clientY: number) => void;
}

type BgKind = "off" | "colour" | "image" | "video" | "pattern";

const BG_KIND_LABEL: Record<BgKind, string> = { get off() { return i18n.t("ui.off"); }, get colour() { return i18n.t("ui.colour"); }, get image() { return i18n.t("ui.picture"); }, get video() { return i18n.t("ui.video"); }, get pattern() { return i18n.t("ui.pattern"); } };
/** "Off" keeps the layer but makes it see-through (a transparent fill), so it can be switched back on. */
const BG_OFF_FILL = "transparent";
const isNoFill = (fill: string | undefined) => !fill || fill === BG_OFF_FILL || fill === "none";

/** The theme's own background: the first big box that is not the animated pattern or glow. */
export function findThemeBackground(layout: ThemeLayout): ThemeLayer | null {
  return layout.layers.find((l) => (
    l.type === "box"
    && !l.parentId
    && l.id !== PATTERN_LAYER_ID
    && l.id !== PATTERN_GLOW_LAYER_ID
    && l.w >= 1728
    && typeof l.h === "number" && l.h >= 972
    && Boolean(l.style.fill || l.style.gradient || l.style.src || l.style.videoSrc)
  )) ?? null;
}

type MediaBrowserTab = "library" | "upload";

/**
 * The theme editor is a full-window layer at z-index 99999 (`.tc-editor`), above
 * ModalDialog's default, so the media dialog has to sit higher to be seen at all.
 */
export const MEDIA_BROWSER_Z_INDEX = 100010;

/** How many pictures or videos the background panel shows before "See all". */
export const MEDIA_PREVIEW_COUNT = 3;

/**
 * The first few media items for the panel. The one in use is always among them, so the
 * operator can see what is picked without opening the full list.
 */
export function pickPreviewMedia<T extends MediaRef & { id: string }>(items: readonly T[], currentUrl: string | undefined, count: number): T[] {
  const first = items.slice(0, count);
  if (!currentUrl || first.some((item) => themeMediaUrl(item) === currentUrl)) return first;
  const inUse = items.find((item) => themeMediaUrl(item) === currentUrl);
  return inUse ? [inUse, ...items.slice(0, count - 1)] : first;
}

/** Colour / picture / video / pattern and darkness for a box — e.g. the theme background. */
function BoxBackground({ layer, onStyle, mediaItems, mediaPreviewSrc, onImportMedia, onPickMedia, onUploadFiles, onDropPaths, missingMediaIds, onRelinkMedia }: {
  layer: ThemeLayer;
  onStyle: (patch: Partial<ThemeLayer["style"]>) => void;
  mediaItems: LayerMediaItem[];
  mediaPreviewSrc: (item: LayerMediaItem) => string;
  onImportMedia?: (file: File) => Promise<void> | void;
  onPickMedia?: (kind: "image" | "video") => Promise<LayerMediaAddResult>;
  onUploadFiles?: (kind: "image" | "video", files: File[]) => Promise<LayerMediaAddResult>;
  /** Desktop: files dropped on the Upload tab, by path (the app catches drops before the page sees them). */
  onDropPaths?: (kind: "image" | "video", paths: string[]) => Promise<LayerMediaAddResult>;
  missingMediaIds?: ReadonlySet<string>;
  onRelinkMedia?: (id: string) => Promise<void> | void;
}) {
  const { t: tr } = useTranslation();
  const s = layer.style;
  const isPattern = Boolean(s.src) && !s.videoSrc && BACKGROUND_PATTERNS.some((p) => p.src === s.src);
  const kind: BgKind = s.videoSrc ? "video" : isPattern ? "pattern" : s.src ? "image" : !s.gradient && isNoFill(s.fill) ? "off" : "colour";
  const [picking, setPicking] = useState<BgKind | null>(null);
  // The colour before "Off", so choosing Colour again brings it back.
  const lastFill = useRef<string | undefined>(isNoFill(s.fill) ? undefined : s.fill);
  const [importing, setImporting] = useState(false);
  const [browserTab, setBrowserTab] = useState<MediaBrowserTab | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const shown: BgKind = picking ?? kind;
  const items = mediaItems.filter((m) => m.type === (shown === "video" ? "video" : "image"));
  const current = shown === "video" ? s.videoSrc : s.src;
  const previewItems = pickPreviewMedia(items, current ?? undefined, MEDIA_PREVIEW_COUNT);
  const mediaNoun = shown === "video" ? i18n.t("ui.nounVideos") : i18n.t("ui.nounPictures");
  const chooseMedia = (item: LayerMediaItem) => {
    const url = themeMediaUrl(item);
    setPicking(null);
    setBrowserTab(null);
    onStyle(shown === "video" ? { videoSrc: url, src: undefined, fit: s.fit ?? "cover" } : { src: url, videoSrc: undefined, fit: s.fit ?? "cover" });
  };
  const mediaTile = (item: LayerMediaItem) => {
    const missing = missingMediaIds?.has(item.id);
    return (
      <button
        key={item.id}
        type="button"
        className={`le-media${current === themeMediaUrl(item) ? " le-media--on" : ""}${missing ? " le-media--missing" : ""}`}
        title={missing ? tr("ui.fileNotFoundAtItsOriginalLocation2", { name: item.name }) : item.name}
        onClick={() => chooseMedia(item)}
      >
        {item.type === "video" && !item.thumbnailUrl ? (
          <video src={mediaPreviewSrc(item)} muted preload="metadata" />
        ) : (
          <img src={item.thumbnailUrl || mediaPreviewSrc(item)} alt={item.name} />
        )}
        <span>{item.name}</span>
      </button>
    );
  };
  const missingCurrent = current ? mediaItems.find((m) => missingMediaIds?.has(m.id) && themeMediaUrl(m) === current) : undefined;
  const uploadKind: UploadKind = shown === "video" ? "video" : "image";
  const [uploadRows, setUploadRows] = useState<UploadRow[]>([]);
  const rowSeq = useRef(0);
  const nextRowKey = () => { rowSeq.current += 1; return `upload-${rowSeq.current}`; };
  const inUseMediaId = current ? mediaItems.find((m) => themeMediaUrl(m) === current)?.id : undefined;
  const applyItem = (item: LayerMediaItem) => {
    const url = themeMediaUrl(item);
    setPicking(null);
    onStyle(item.type === "video" ? { videoSrc: url, src: undefined, fit: s.fit ?? "cover" } : { src: url, videoSrc: undefined, fit: s.fit ?? "cover" });
  };
  /** Shows the result in the Uploads list and uses the first new item as the background. */
  const showResult = (result: LayerMediaAddResult, pendingKeys: Map<string, string> = new Map()) => {
    const finished: UploadRow[] = [];
    const settled = new Set<string>();
    for (const item of result.added) {
      const key = pendingKeys.get(item.name);
      if (key) settled.add(key);
      finished.push({ key: key ?? nextRowKey(), name: item.name, status: "added", mediaId: item.id });
    }
    for (const miss of result.notAdded) {
      const key = pendingKeys.get(miss.name);
      if (key) settled.add(key);
      finished.push({ key: key ?? nextRowKey(), name: miss.name, status: "failed", note: miss.reason });
    }
    setUploadRows((rows) => {
      const byKey = new Map(finished.map((row) => [row.key, row]));
      // Rows still "adding" that got no answer were not added.
      const updated = rows.map((row) => byKey.get(row.key)
        ? { ...row, ...byKey.get(row.key)! }
        : row.status === "adding" && [...pendingKeys.values()].includes(row.key)
          ? { ...row, status: "failed" as const, note: tr("ui.couldnTAddThis", { value: uploadKind === "video" ? i18n.t("ui.nounVideo") : i18n.t("ui.nounPicture") }) }
          : row);
      const fresh = finished.filter((row) => !rows.some((r) => r.key === row.key));
      return [...fresh, ...updated];
    });
    const first = result.added[0];
    if (first) applyItem(first);
  };
  const failedResult = (names: string[], reason: string): LayerMediaAddResult => ({ added: [], notAdded: names.map((name) => ({ name, reason })) });
  /** Choose File: desktop links the chosen files (no copy); the browser uses a file input. */
  const pickFiles = async () => {
    if (!onPickMedia) { fileRef.current?.click(); return; }
    setImporting(true);
    try {
      showResult(await onPickMedia(uploadKind));
    } catch (err) {
      showResult(failedResult([i18n.t("ui.chosenFiles")], err instanceof Error ? err.message : i18n.t("ui.couldnTAddTheChosenFiles")));
    } finally {
      setImporting(false);
    }
  };
  /** Dropped (or browser-chosen) files: a row each while they are added. */
  const uploadFiles = async (accepted: File[], rejected: File[] = []) => {
    const wrongKind = i18n.t(uploadKind === "video" ? "ui.notAVideoFile" : "ui.notAPictureFile");
    const rejectedRows: UploadRow[] = rejected.map((file) => ({ key: nextRowKey(), name: file.name, size: file.size, status: "failed", note: wrongKind }));
    const pendingKeys = new Map<string, string>();
    const pendingRows: UploadRow[] = accepted.map((file) => {
      const key = nextRowKey();
      pendingKeys.set(file.name, key);
      return { key, name: file.name, size: file.size, status: "adding" };
    });
    setUploadRows((rows) => [...pendingRows, ...rejectedRows, ...rows]);
    if (accepted.length === 0) return;
    setImporting(true);
    try {
      if (onUploadFiles) {
        showResult(await onUploadFiles(uploadKind, accepted), pendingKeys);
      } else if (onImportMedia) {
        // Older hosts only save; they don't say which item each file became.
        for (const file of accepted) {
          try {
            await onImportMedia(file);
            const key = pendingKeys.get(file.name);
            setUploadRows((rows) => rows.map((row) => (row.key === key ? { ...row, status: "added" } : row)));
          } catch (err) {
            const key = pendingKeys.get(file.name);
            setUploadRows((rows) => rows.map((row) => (row.key === key ? { ...row, status: "failed", note: err instanceof Error ? err.message : undefined } : row)));
          }
        }
      }
    } catch (err) {
      showResult(failedResult(accepted.map((f) => f.name), err instanceof Error ? err.message : i18n.t("ui.couldnTAddIt")), pendingKeys);
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  /** Desktop: files dropped on the Upload tab arrive as paths and are linked like chosen files. */
  const uploadPaths = async (paths: string[]) => {
    if (!onDropPaths || paths.length === 0) return;
    const pendingKeys = new Map<string, string>();
    const pendingRows: UploadRow[] = paths.map((path) => {
      const key = nextRowKey();
      const name = path.split(/[\\/]/).pop() || path;
      pendingKeys.set(name, key);
      return { key, name, status: "adding" };
    });
    setUploadRows((rows) => [...pendingRows, ...rows]);
    setImporting(true);
    try {
      showResult(await onDropPaths(uploadKind, paths), pendingKeys);
    } catch (err) {
      showResult(failedResult([...pendingKeys.keys()], err instanceof Error ? err.message : i18n.t("ui.couldnTAddIt")), pendingKeys);
    } finally {
      setImporting(false);
    }
  };
  const canUpload = Boolean(onPickMedia || onUploadFiles || onImportMedia);
  return (
    <>
      <div className="le-chips">
        {(["off", "colour", "image", "video", "pattern"] as BgKind[]).map((k) => (
          <button
            key={k}
            type="button"
            className={`le-chip${shown === k ? " le-chip--on" : ""}`}
            title={k === "off" ? tr("ui.noBackgroundSeeThroughShowsWhatIs") : undefined}
            onClick={() => {
              setPicking(k === kind ? null : k);
              if (k === "off") {
                if (!isNoFill(s.fill)) lastFill.current = s.fill;
                onStyle({ fill: BG_OFF_FILL, gradient: undefined, src: undefined, videoSrc: undefined, dim: undefined });
                setPicking(null);
              }
              if (k === "colour") {
                onStyle({ src: undefined, videoSrc: undefined, dim: undefined, ...(isNoFill(s.fill) && !s.gradient ? { fill: lastFill.current ?? "#000000" } : {}) });
                setPicking(null);
              }
            }}
          >
            {BG_KIND_LABEL[k]}
          </button>
        ))}
      </div>
      {shown === "off" ? (
        <p className="le-hint">{tr("ui.noBackgroundItIsSeeThroughSo")}</p>
      ) : shown === "image" || shown === "video" ? null : (
        <>
          <ColorField label={shown === "colour" ? tr("ui.colour") : tr("ui.colourUnderIt")} value={s.gradient || isNoFill(s.fill) ? undefined : s.fill} allowNone onChange={(v) => { if (v && !isNoFill(v)) lastFill.current = v; onStyle({ fill: v, gradient: undefined }); }} />
          {s.gradient && <p className="le-hint">{tr("ui.thisLayerUsesAGradientPickingA")}</p>}
        </>
      )}
      {shown === "pattern" && (
        <>
          <div className="le-field"><span>{tr("ui.patterns")}</span></div>
          <div className="le-media-grid">
            {BACKGROUND_PATTERNS.map((p) => (
              <button
                key={p.label}
                type="button"
                className={`le-media${s.src === p.src && !s.videoSrc ? " le-media--on" : ""}`}
                title={p.label}
                onClick={() => { setPicking(null); onStyle({ src: p.src, videoSrc: undefined, fit: "cover" }); }}
              >
                <img src={p.src} alt={p.label} />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {(shown === "image" || shown === "video") && (
        <>
          <div className="le-field"><span>{tr("ui.fromYourMediaLibrary")}</span></div>
          {items.length === 0 ? (
            <p className="le-hint">{shown === "video" ? tr("ui.noVideosInLibraryYet") : tr("ui.noPicturesInLibraryYet")}</p>
          ) : (
            <div className="le-media-grid">{previewItems.map(mediaTile)}</div>
          )}
          {missingCurrent && (
            <div className="le-warning" role="alert">
              <span>
                {shown === "video" ? tr("ui.videoMovedNotice") : tr("ui.pictureMovedNotice")}
              </span>
              {onRelinkMedia && <button type="button" className="le-btn" onClick={() => void onRelinkMedia(missingCurrent.id)}>{tr("ui.locateFile")}</button>}
            </div>
          )}
          <button
            type="button"
            className="le-btn"
            onClick={() => setBrowserTab(items.length > 0 ? "library" : "upload")}
          >
            {items.length > MEDIA_PREVIEW_COUNT ? tr("ui.seeAllOrUpload", { number: items.length, mediaNoun }) : tr("ui.moreOrUpload", { mediaNoun })}
          </button>
          {browserTab && (
            <ModalDialog
              tone="brand"
              icon={shown === "video" ? <Film size={26} /> : <Images size={26} />}
              title={shown === "video" ? tr("ui.chooseABackgroundVideo") : tr("ui.chooseABackgroundPicture")}
              width={720}
              zIndex={MEDIA_BROWSER_Z_INDEX}
              onClose={() => setBrowserTab(null)}
              actions={[{ label: tr("ui.close"), variant: "ghost", onClick: () => setBrowserTab(null) }]}
              extra={(
                <div className="le-media-browser">
                  <div className="le-media-browser__tabs" role="tablist">
                    {(["library", "upload"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={browserTab === tab}
                        className={`le-media-browser__tab${browserTab === tab ? " is-active" : ""}`}
                        onClick={() => setBrowserTab(tab)}
                      >
                        {tab === "library" ? tr("ui.mediaLibrary", { number: items.length }) : tr("ui.upload")}
                      </button>
                    ))}
                  </div>
                  {browserTab === "library" ? (
                    items.length === 0 ? (
                      <p className="le-hint">{shown === "video" ? tr("ui.noVideosInLibraryYet") : tr("ui.noPicturesInLibraryYet")} {tr("ui.addOneAbove")}</p>
                    ) : (
                      <div className="le-media-grid le-media-grid--full">{items.map(mediaTile)}</div>
                    )
                  ) : (
                    <div className="le-media-browser__upload">
                      {canUpload ? (
                        <>
                          <MediaUploadPanel
                            kind={uploadKind}
                            rows={uploadRows}
                            busy={importing}
                            inUseMediaId={inUseMediaId}
                            onChoose={() => void pickFiles()}
                            onDropFiles={(accepted, rejected) => void uploadFiles(accepted, rejected)}
                            onDropPaths={onDropPaths ? (paths) => void uploadPaths(paths) : undefined}
                            onUse={(id) => { const item = mediaItems.find((m) => m.id === id); if (item) applyItem(item); }}
                            onDismiss={(key) => setUploadRows((rows) => rows.filter((row) => row.key !== key))}
                          />
                          <input
                            ref={fileRef}
                            type="file"
                            multiple
                            accept={shown === "video" ? "video/*" : "image/*"}
                            style={{ display: "none" }}
                            onChange={(e) => void uploadFiles(Array.from(e.target.files ?? []))}
                          />
                        </>
                      ) : (
                        <p className="le-hint">{tr("ui.add")} {mediaNoun} {tr("ui.inLibraryMediaThenComeBack")}</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            />
          )}
        </>
      )}
      {shown !== "colour" && kind !== "colour" && (
        <>
          <div className="le-chips">
            {(["cover", "contain", "fill"] as const).map((f) => (
              <button key={f} type="button" className={`le-chip${(s.fit ?? "cover") === f ? " le-chip--on" : ""}`} onClick={() => onStyle({ fit: f })}>{f === "cover" ? tr("ui.fillArea") : f === "contain" ? tr("ui.fitInside") : tr("ui.stretch")}</button>
            ))}
          </div>
          <label className="le-field">
            <span>{tr("ui.darkness")} {Math.round(s.dim ?? 0)}%</span>
            <input type="range" min={0} max={90} step={5} value={s.dim ?? 0} onChange={(e) => onStyle({ dim: Number(e.target.value) || undefined })} />
          </label>
        </>
      )}
    </>
  );
}

function Num({ label, value, onChange, step = 1, min, max }: { label: string; value: number | undefined; onChange: (v: number) => void; step?: number; min?: number; max?: number }) {
  return (
    <label className="le-field">
      <span>{label}</span>
      <input
        className="tc-input"
        type="number"
        step={step}
        min={min}
        max={max}
        value={value ?? ""}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(v);
        }}
      />
    </label>
  );
}

function toHex(value: string | undefined): string {
  const v = (value || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^#[0-9a-f]{3}$/i.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  const m = v.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) return `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
  return "#ffffff";
}

/** Keeps the alpha of an rgba() value when the colour picker changes the hue. */
function withAlphaOf(prev: string | undefined, hex: string): string {
  const m = (prev || "").match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)/i);
  if (!m) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${m[1]})`;
}

/** A labelled group of icon buttons (e.g. "Align": left / centre / right). */
function IconGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="le-iconbar__item">
      <span className="le-iconbar__label">{label}</span>
      <div className="le-iconbar__group" role="group" aria-label={label}>{children}</div>
    </div>
  );
}

function ColorField({ label, value, onChange, allowNone }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void; allowNone?: boolean }) {
  return (
    <div className="le-field le-field--color">
      <span>{label}</span>
      <div className="le-color">
        <label className="le-swatch" style={{ background: value || "transparent" }}>
          <input type="color" value={toHex(value)} onChange={(e) => onChange(withAlphaOf(value, e.target.value))} />
        </label>
        <input
          className="tc-input"
          value={value ?? ""}
          placeholder={allowNone ? "none" : "#ffffff"}
          onChange={(e) => onChange(e.target.value.trim() || undefined)}
        />
      </div>
    </div>
  );
}

function AnimField({ label, value, onChange }: { label: string; value: LayerAnimation; onChange: (v: LayerAnimation) => void }) {
  const { t: tr } = useTranslation();
  return (
    <div className="le-anim">
      <label className="le-field">
        <span>{label}</span>
        <select className="tc-input tc-select" value={value.preset} onChange={(e) => onChange({ ...value, preset: e.target.value as AnimationPreset, duration: value.duration || 400 })}>
          {ANIMATIONS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </label>
      {value.preset !== "none" && (
        <div className="le-grid-2">
          <Num label={tr("ui.lengthMs")} value={value.duration} step={50} min={0} onChange={(v) => onChange({ ...value, duration: v })} />
          <Num label={tr("ui.delayMs")} value={value.delay} step={50} min={0} onChange={(v) => onChange({ ...value, delay: v })} />
        </div>
      )}
    </div>
  );
}

type StylePatch = (patch: Partial<LayerStyle>) => void;

/** Colour that follows the timer's green / yellow / red level. */
function WarnControls({ s, onStyle, targets }: { s: LayerStyle; onStyle: StylePatch; targets: Array<"text" | "fill" | "border"> }) {
  const { t: tr } = useTranslation();
  const labels = { text: i18n.t("ui.textColour"), fill: i18n.t("ui.fillColour"), border: i18n.t("ui.borderColour") } as const;
  return (
    <>
      <label className="le-field">
        <span>{tr("ui.followsTimerLevel")}</span>
        <select className="tc-input tc-select" value={s.warn ?? ""} onChange={(e) => onStyle({ warn: (e.target.value || undefined) as LayerStyle["warn"] })}>
          <option value="">{tr("ui.noFixedColour")}</option>
          {targets.map((t) => <option key={t} value={t}>{labels[t]}</option>)}
        </select>
      </label>
      {s.warn && (
        <>
          {(["green", "yellow", "red"] as WarnLevel[]).map((lvl) => (
            <ColorField
              key={lvl}
              label={lvl === "green" ? tr("ui.normalGreen") : lvl === "yellow" ? tr("ui.warningYellow") : tr("ui.timeAlmostUpRed")}
              value={s.warnColors?.[lvl] ?? WARN_DEFAULT_COLORS[lvl]}
              onChange={(v) => onStyle({ warnColors: { ...s.warnColors, [lvl]: v ?? WARN_DEFAULT_COLORS[lvl] } })}
            />
          ))}
          <p className="le-hint">{tr("ui.setTheYellowAndRedTimesIn")}</p>
        </>
      )}
    </>
  );
}

const DEFAULT_SEGMENT: SegmentStyle = { thickness: 12, gap: 2.4, spacing: 18, slant: 0, offOpacity: 0.1, glow: 0 };

/** Seven-segment, flip, one-line and distressed controls for time digits. */
function TimerTextControls({ s, onStyle }: { s: LayerStyle; onStyle: StylePatch }) {
  const { t: tr } = useTranslation();
  const seg = s.segment;
  const setSeg = (patch: Partial<SegmentStyle>) => onStyle({ segment: { ...DEFAULT_SEGMENT, ...seg, ...patch } });
  return (
    <>
      <div className="le-subtitle le-title-with-help">{tr("ui.timerDigits")} <SectionHelp topic="timerDigits" /></div>
      <div className="le-chips">
        <button type="button" className={`le-chip${s.nowrap ? " le-chip--on" : ""}`} title={tr("ui.keepOnOneLineAndShrinkTo")} onClick={() => onStyle({ nowrap: !s.nowrap })}>{tr("ui.oneLine")}</button>
        <button type="button" className={`le-chip${s.flip ? " le-chip--on" : ""}`} title={tr("ui.flipAnimationEachTimeTheNumberChanges")} onClick={() => onStyle({ flip: !s.flip })}>{tr("ui.flipOnChange")}</button>
        <button type="button" className={`le-chip${seg ? " le-chip--on" : ""}`} title={tr("ui.drawTheDigitsAsASevenSegment")} onClick={() => onStyle({ segment: seg ? undefined : { ...DEFAULT_SEGMENT } })}>{tr("ui.7Segment")}</button>
      </div>
      {seg && (
        <div className="le-grid-2">
          <Num label={tr("ui.thickness")} value={seg.thickness ?? 12} min={4} max={30} onChange={(v) => setSeg({ thickness: v })} />
          <Num label={tr("ui.segmentGap")} value={seg.gap ?? 2.4} step={0.2} min={0} onChange={(v) => setSeg({ gap: v })} />
          <Num label={tr("ui.digitSpacing")} value={seg.spacing ?? 18} min={0} onChange={(v) => setSeg({ spacing: v })} />
          <Num label={tr("ui.leanDeg")} value={seg.slant ?? 0} min={0} max={25} onChange={(v) => setSeg({ slant: v })} />
          <Num label={tr("ui.unlitOpacity")} value={seg.offOpacity ?? 0} step={0.02} min={0} max={1} onChange={(v) => setSeg({ offOpacity: v })} />
          <Num label={tr("ui.glowPx")} value={seg.glow ?? 0} min={0} max={60} onChange={(v) => setSeg({ glow: v })} />
        </div>
      )}
      <Num label={tr("ui.roughEdges010")} value={s.roughen ?? 0} min={0} max={10} onChange={(v) => onStyle({ roughen: v || undefined })} />
      <WarnControls s={s} onStyle={onStyle} targets={["text"]} />
    </>
  );
}

/** Progress bar / marker / zones for box layers in a countdown design. */
function TimerBoxControls({ s, onStyle }: { s: LayerStyle; onStyle: StylePatch }) {
  const { t: tr } = useTranslation();
  return (
    <>
      <div className="le-subtitle le-title-with-help">{tr("ui.timerBar")} <SectionHelp topic="timerBar" /></div>
      <label className="le-field">
        <span>{tr("ui.behavesAs")}</span>
        <select className="tc-input tc-select" value={s.progress ?? ""} onChange={(e) => onStyle({ progress: (e.target.value || undefined) as LayerStyle["progress"] })}>
          <option value="">{tr("ui.normalBox")}</option>
          <option value="elapsed">{tr("ui.progressBarFillsAsTimePasses")}</option>
          <option value="remaining">{tr("ui.progressBarShrinksAsTimePasses")}</option>
          <option value="marker">{tr("ui.markerSlidesAlongItsParent")}</option>
          <option value="zones">{tr("ui.zonesGreenYellowRedStretches")}</option>
        </select>
      </label>
      {s.progress === "marker" && <p className="le-hint">{tr("ui.putThisLayerInsideAWideBox")}</p>}
      <WarnControls s={s} onStyle={onStyle} targets={["fill", "border"]} />
    </>
  );
}

export default function LayerPanel({ layout, selectedId, onSelect, onChange, mediaItems = [], mediaPreviewSrc = (item) => item.url || "", onImportMedia, onAlign, onPickMedia, onUploadFiles, onDropPaths, missingMediaIds, onRelinkMedia, selectedIds, onToggleSelect, onAutoCentre, onLayerMenu }: Props) {
  const { t: tr } = useTranslation();
  const isCountdown = layout.kind === "countdown";
  const roles = isCountdown ? COUNTDOWN_TEXT_ROLES : TEXT_ROLES;
  const fonts = isCountdown ? COUNTDOWN_FONTS : FONTS;
  const [addOpen, setAddOpen] = useState(false);
  const layer = getLayer(layout, selectedId);
  const themeBg = findThemeBackground(layout);
  const ordered = [...layout.layers].reverse(); // top of the list = drawn on top
  const set = (patch: Partial<ThemeLayer>) => layer && onChange(updateLayer(layout, layer.id, patch));
  const style = (patch: Partial<ThemeLayer["style"]>) => layer && onChange(updateLayerStyle(layout, layer.id, patch));
  const s = layer?.style ?? {};
  const role = layer?.type === "text" ? roleForContent(layer.content, roles) : "";
  const parentName = (id?: string) => layout.layers.find((l) => l.id === id)?.name;
  // Advanced options stay closed until opened, and remember that while the editor is open.
  const [advancedOpen, setAdvancedOpen] = useState(false);
  // The bar colour last used per layer, so switching the bar off and on again brings it back.
  const lastBar = useRef<Record<string, Pick<LayerStyle, "fill" | "gradient">>>({});
  const hasTextBar = layer?.type === "text" && Boolean((s.fill && s.fill !== "transparent" && s.fill !== "none") || s.gradient);
  const toggleTextBar = (on: boolean) => {
    if (!layer) return;
    if (on) {
      const kept = lastBar.current[layer.id];
      style(kept && (kept.fill || kept.gradient) ? kept : { fill: "rgba(0,0,0,0.6)", gradient: undefined });
    } else {
      lastBar.current[layer.id] = { fill: s.fill, gradient: s.gradient };
      style({ fill: undefined, gradient: undefined });
    }
  };
  // Quick "move it" buttons: snap the layer to a side or the middle of the screen (or of its box).
  const positionBar = layer && onAlign && !layer.locked && !isBackdropLayer(layer) ? (
    <>
      <div className="le-subtitle le-title-with-help">{tr("ui.positionOnScreen")} <SectionHelp topic="positionOnScreen" /></div>
      <div className="le-iconbar" role="toolbar" aria-label={tr("ui.positionOnScreen")}>
        <IconGroup label={tr("ui.across")}>
          {([["left", i18n.t("ui.moveToTheLeft"), AlignStartHorizontal], ["center", i18n.t("ui.moveToTheCentre"), AlignCenterHorizontal], ["right", i18n.t("ui.moveToTheRight"), AlignEndHorizontal]] as const).map(([how, label, Icon]) => (
            <button key={how} type="button" className="le-iconbtn" title={label} aria-label={label} onClick={() => onAlign(how)}>
              <Icon size={16} />
            </button>
          ))}
        </IconGroup>
        <IconGroup label={tr("ui.upAndDown")}>
          {([["top", i18n.t("ui.moveToTheTop"), AlignStartVertical], ["middle", i18n.t("ui.moveToTheMiddle"), AlignCenterVertical], ["bottom", i18n.t("ui.moveToTheBottom"), AlignEndVertical]] as const).map(([how, label, Icon]) => (
            <button key={how} type="button" className="le-iconbtn" title={label} aria-label={label} onClick={() => onAlign(how)}>
              <Icon size={16} />
            </button>
          ))}
        </IconGroup>
        {onAutoCentre && (
          <IconGroup label={tr("ui.inside")}>
            <button
              type="button"
              className="le-iconbtn le-iconbtn--wide"
              title={tr("ui.autoCentreWhatIsInsideThisBox")}
              aria-label={tr("ui.autoCentreWhatIsInside")}
              onClick={onAutoCentre}
            >
              {tr("ui.auto")}
            </button>
          </IconGroup>
        )}
      </div>
    </>
  ) : null;
  const heading = headingLayers(layout);
  const isHeadingLayer = (id: string) => heading.text.has(id) || heading.decor.has(id);
  /** Flag / unflag a layer as heading. The first flag also flags the auto-detected label text. */
  const setHeading = (id: string, on: boolean) => {
    const anyFlag = layout.layers.some((l) => l.heading);
    onChange({
      ...layout,
      layers: layout.layers.map((l) => {
        if (l.id === id) return { ...l, heading: on };
        if (!anyFlag && on && heading.text.has(l.id)) return { ...l, heading: true };
        if (!anyFlag && !on && heading.text.has(l.id)) return { ...l, heading: true };
        return l;
      }),
    });
  };

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const commitRename = (id: string, original: string) => {
    const next = renameDraft.trim();
    setRenamingId(null);
    if (next && next !== original) onChange(updateLayer(layout, id, { name: next }));
  };

  return (
    <div className="le-panel">
      <div className="le-section">
        <div className="le-section-head">
          <span className="le-title-with-help">
            <span className="tc-inspector-section-title" style={{ margin: 0 }}>{tr("ui.layers2")}</span>
            <SectionHelp topic="layers" />
          </span>
          <div className="le-add">
            <button type="button" className="le-btn" onClick={() => setAddOpen((v) => !v)}>{tr("ui.add2")}</button>
            {addOpen && (
              <div className="le-menu" onMouseLeave={() => setAddOpen(false)}>
                {(["text", "box", "image", "divider"] as LayerType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      const r = addLayer(layout, t);
                      onChange(r.layout);
                      onSelect(r.id);
                      setAddOpen(false);
                    }}
                  >
                    {TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {hasHeading(layout) && !isHeadingShown(layout) && (
          // The heading can be hidden from the right-click menu; say so here so it is easy to bring back.
          <div className="le-heading-toggle">
            <span>{tr("ui.theHeadingBibleReferenceSongPartIs")}</span>
            <button type="button" className="le-btn" onClick={() => onChange({ ...layout, showHeading: undefined })}>{tr("ui.showIt")}</button>
          </div>
        )}
        <ul className="le-layers">
          {ordered.map((l) => (
            <li
              key={l.id}
              className={`le-layer${l.id === selectedId || selectedIds?.includes(l.id) ? " le-layer--selected" : ""}${l.hidden ? " le-layer--hidden" : ""}`}
              style={{ paddingLeft: l.parentId ? 22 : 8 }}
              onClick={(e) => { if ((e.shiftKey || e.metaKey || e.ctrlKey) && onToggleSelect) onToggleSelect(l.id); else onSelect(l.id); }}
              onContextMenu={onLayerMenu ? (e) => { e.preventDefault(); onLayerMenu(l.id, e.clientX, e.clientY); } : undefined}
            >
              <span className="le-layer-type">{TYPE_LABEL[l.type]}</span>
              {renamingId === l.id ? (
                <input
                  className="tc-input le-layer-rename"
                  autoFocus
                  value={renameDraft}
                  onFocus={(e) => e.currentTarget.select()}
                  onClick={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => commitRename(l.id, l.name)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") commitRename(l.id, l.name);
                    else if (e.key === "Escape") setRenamingId(null);
                  }}
                />
              ) : (
                <span
                  className="le-layer-name"
                  title={tr("ui.doubleClickToRename")}
                  onDoubleClick={(e) => { e.stopPropagation(); setRenameDraft(l.name); setRenamingId(l.id); }}
                >
                  {l.name}{isHeadingLayer(l.id) && <span className="le-layer-tag" title={tr("ui.partOfTheHeading")}>H</span>}
                </span>
              )}
              <button
                type="button"
                className="le-icon-btn"
                title={l.hidden ? tr("ui.show") : tr("ui.hide")}
                onClick={(e) => { e.stopPropagation(); onChange(updateLayer(layout, l.id, { hidden: !l.hidden })); }}
              >
                {l.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
              <button
                type="button"
                className="le-icon-btn"
                title={l.locked ? tr("ui.unlock") : tr("ui.lockPosition")}
                onClick={(e) => { e.stopPropagation(); onChange(updateLayer(layout, l.id, { locked: !l.locked })); }}
              >
                {l.locked ? <Lock size={13} /> : <Unlock size={13} />}
              </button>
            </li>
          ))}
        </ul>
        {layer && (
          <div className="le-layer-actions">
            <button type="button" className="le-btn" title={tr("ui.bringForward")} onClick={() => onChange(moveLayer(layout, layer.id, "up"))}>↑</button>
            <button type="button" className="le-btn" title={tr("ui.sendBackward")} onClick={() => onChange(moveLayer(layout, layer.id, "down"))}>↓</button>
            <button
              type="button"
              className="le-btn"
              onClick={() => {
                const r = duplicateLayer(layout, layer.id);
                onChange(r.layout);
                onSelect(r.id);
              }}
            >
              {tr("ui.duplicate")}
            </button>
            <button
              type="button"
              className="le-btn le-btn--danger"
              onClick={() => {
                onChange(removeLayer(layout, layer.id));
                onSelect(null);
              }}
            >
              Delete
            </button>
          </div>
        )}
      </div>
      {themeBg && (!layer || layer.id === themeBg.id) && (
        <div className="le-section le-themebg">
          <span className="le-title-with-help">
            <span className="tc-inspector-section-title" style={{ margin: 0 }}>{tr("ui.themeBackground2")}</span>
            <SectionHelp topic="themeBackground" />
          </span>
          <BoxBackground
            key={themeBg.id}
            layer={themeBg}
            onStyle={(patch) => onChange(updateLayerStyle(layout, themeBg.id, patch))}
            mediaItems={mediaItems}
            mediaPreviewSrc={mediaPreviewSrc}
            onImportMedia={onImportMedia}
            onPickMedia={onPickMedia}
            onUploadFiles={onUploadFiles}
            onDropPaths={onDropPaths}
            missingMediaIds={missingMediaIds}
            onRelinkMedia={onRelinkMedia}
          />
        </div>
      )}

      {!layer ? (
        <p className="le-hint">{tr("ui.clickAPartOfTheThemeOn")}</p>
      ) : (
        <div className="le-section">
          <div className="tc-inspector-section-title le-title-with-help">
            <span>{TYPE_LABEL[layer.type].toUpperCase()} · {layer.name.toUpperCase()}</span>
            <SectionHelp topic={LAYER_HELP_TOPIC[layer.type]} />
          </div>
          {(selectedIds?.length ?? 0) > 1 && (
            <p className="le-hint">{selectedIds!.length} {tr("ui.layersSelectedDragAnyOfThemOn")}{layer.name}”.</p>
          )}

          {/* ── Quick changes: what people change most (words, colour, font, background) ── */}
          {layer.type === "text" && (
            <>
              {role === "custom" && (
                <label className="le-field">
                  <span>{tr("ui.text")}</span>
                  <input className="tc-input" value={layer.content ?? ""} onChange={(e) => set({ content: e.target.value })} />
                </label>
              )}
              <div className="le-grid-2">
                <ColorField label={tr("ui.textColour")} value={s.color} onChange={(v) => style({ color: v })} />
                <label className="le-field">
                  <span>{tr("ui.font")}</span>
                  <select className="tc-input tc-select" value={s.fontFamily ?? "Montserrat"} onChange={(e) => style({ fontFamily: e.target.value })}>
                    {fonts.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
                  </select>
                </label>
              </div>
              <div className="le-grid-2">
                <Num label={tr("ui.size")} value={s.fontSize} min={8} onChange={(v) => style({ fontSize: v })} />
                <label className="le-field">
                  <span>{tr("ui.weight")}</span>
                  <select className="tc-input tc-select" value={String(s.fontWeight ?? 400)} onChange={(e) => style({ fontWeight: Number(e.target.value) })}>
                    {FONT_WEIGHTS().map(([w, label]) => <option key={w} value={w}>{label}</option>)}
                    {!FONT_WEIGHTS().some(([w]) => w === (s.fontWeight ?? 400)) && <option value={s.fontWeight ?? 400}>{tr("ui.custom")}{s.fontWeight})</option>}
                  </select>
                </label>
              </div>
              {/* One compact row of icon buttons: alignment, letter case, italic, shadow. */}
              <div className="le-iconbar" role="toolbar" aria-label={tr("ui.textStyle")}>
                <IconGroup label={tr("ui.align")}>
                  {([["left", i18n.t("ui.alignLeft"), AlignLeft], ["center", i18n.t("ui.alignCentre"), AlignCenter], ["right", i18n.t("ui.alignRight"), AlignRight]] as const).map(([a, label, Icon]) => {
                    const on = (s.align ?? "left") === a;
                    return (
                      <button key={a} type="button" className={`le-iconbtn${on ? " le-iconbtn--on" : ""}`} title={label} aria-label={label} aria-pressed={on} onClick={() => style({ align: a })}>
                        <Icon size={16} />
                      </button>
                    );
                  })}
                </IconGroup>
                <IconGroup label={tr("ui.letters")}>
                  {([["none", i18n.t("ui.asTypedCase"), "Aa"], ["uppercase", i18n.t("ui.allCapitalsCase"), "AA"], ["capitalize", i18n.t("ui.capitalFirstLetters"), "Tt"]] as const).map(([t, label, glyph]) => {
                    const on = (s.textTransform ?? "none") === t;
                    return (
                      <button key={t} type="button" className={`le-iconbtn le-iconbtn--glyph${on ? " le-iconbtn--on" : ""}`} title={label} aria-label={label} aria-pressed={on} onClick={() => style({ textTransform: t })}>
                        {glyph}
                      </button>
                    );
                  })}
                </IconGroup>
                <IconGroup label={tr("ui.style")}>
                  <button type="button" className={`le-iconbtn${s.italic ? " le-iconbtn--on" : ""}`} title={tr("ui.italic")} aria-label={tr("ui.italic")} aria-pressed={!!s.italic} onClick={() => style({ italic: !s.italic })}>
                    <Italic size={16} />
                  </button>
                  <button type="button" className={`le-iconbtn le-iconbtn--glyph le-iconbtn--shadow${s.textShadow ? " le-iconbtn--on" : ""}`} title={tr("ui.textShadow")} aria-label={tr("ui.textShadow")} aria-pressed={!!s.textShadow} onClick={() => style({ textShadow: s.textShadow ? undefined : "0 2px 8px rgba(0,0,0,0.6)" })}>
                    A
                  </button>
                </IconGroup>
              </div>
              {positionBar}
              {role === "verse" && (
                <ColorField label={tr("ui.verseNumberColour")} value={s.verseNumberColor} onChange={(v) => style({ verseNumberColor: v })} />
              )}
              {(role === "verse" || layer.content === "{text}") && (
                <ColorField label={tr("ui.importantWordsColourWords")} value={s.emphasisColor} onChange={(v) => style({ emphasisColor: v })} />
              )}
              {isCountdown && <TimerTextControls s={s} onStyle={style} />}

              <label className="le-check" title={tr("ui.aColouredBarBehindTheWordsTurn")}>
                <input type="checkbox" checked={hasTextBar} onChange={(e) => toggleTextBar(e.target.checked)} />
                <span>{tr("ui.backgroundBarBehindTheText")}</span>
              </label>
              {hasTextBar && (
                <>
                  <ColorField label={tr("ui.barColour")} value={s.gradient ? undefined : s.fill} onChange={(v) => style({ fill: v, gradient: undefined })} />
                  {s.gradient && <p className="le-hint">{tr("ui.thisBarUsesAGradientPickingA")}</p>}
                </>
              )}
            </>
          )}

          {layer.type === "image" && (
            <>
              <label className="le-field">
                <span>{tr("ui.uploadAPicture")}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => typeof reader.result === "string" && style({ src: reader.result });
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              <div className="le-chips">
                {(["contain", "cover", "fill"] as const).map((f) => (
                  <button key={f} type="button" className={`le-chip${(s.fit ?? "cover") === f ? " le-chip--on" : ""}`} onClick={() => style({ fit: f })}>{f[0].toUpperCase() + f.slice(1)}</button>
                ))}
              </div>
            </>
          )}

          {layer.type !== "image" && layer.type !== "text" && (
            <>
              <div className="le-subtitle le-title-with-help">{layer.type === "box" ? tr("ui.background") : tr("ui.fill")} <SectionHelp topic="fill" /></div>
              {layer.type === "box" && themeBg && layer.id === themeBg.id ? (
                <p className="le-hint">{tr("ui.thisIsTheThemeBackgroundChangeIt")}</p>
              ) : layer.type === "box" ? (
                <BoxBackground layer={layer} onStyle={style} mediaItems={mediaItems} mediaPreviewSrc={mediaPreviewSrc} onImportMedia={onImportMedia} onPickMedia={onPickMedia} onUploadFiles={onUploadFiles} onDropPaths={onDropPaths} missingMediaIds={missingMediaIds} onRelinkMedia={onRelinkMedia} />
              ) : (
                <>
                  <ColorField label={tr("ui.fill")} value={s.gradient ? undefined : s.fill} allowNone onChange={(v) => style({ fill: v, gradient: undefined })} />
                  {s.gradient && <p className="le-hint">{tr("ui.thisLayerUsesAGradientPickingA")}</p>}
                </>
              )}
              {isCountdown && layer.type === "box" && <TimerBoxControls s={s} onStyle={style} />}
            </>
          )}

          {layer.type !== "text" && positionBar}

          <div className="le-subtitle le-title-with-help">{tr("ui.animation2")} <SectionHelp topic="layerAnimation" /></div>
          <AnimField label={tr("ui.animateIn")} value={layer.in} onChange={(v) => set({ in: v })} />
          <AnimField label={tr("ui.animateOut")} value={layer.out} onChange={(v) => set({ out: v })} />

          {/* ── Advanced: names, what a text shows, exact position and fine-tuning ── */}
          <details className="le-advanced" open={advancedOpen} onToggle={(e) => setAdvancedOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary className="le-advanced__summary">{tr("ui.advancedOptions")}</summary>
            <div className="le-advanced__body">
              <label className="le-field">
                <span>{tr("ui.layerNameOnlyYouSeeIt")}</span>
                <input className="tc-input" value={layer.name} onChange={(e) => set({ name: e.target.value })} />
              </label>
              {layer.parentId && <p className="le-hint">{tr("ui.inside2")}{parentName(layer.parentId)}{tr("ui.positionsAreMeasuredFromItsTopLeft")}</p>}
              {!isCountdown && layer.type !== "image" && !(layer.type === "text" && roleForContent(layer.content) === "verse") && (
                <label className="le-check" title={tr("ui.headingLayersHideTogetherWhenTheHeading")}>
                  <input type="checkbox" checked={isHeadingLayer(layer.id)} onChange={(e) => setHeading(layer.id, e.target.checked)} />
                  <span>{tr("ui.partOfTheHeading")}</span>
                </label>
              )}

              {layer.type === "text" && (
                <label className="le-field">
                  <span>{tr("ui.shows")}</span>
                  <select
                    className="tc-input tc-select"
                    value={role}
                    onChange={(e) => {
                      const r = roles.find((x) => x.id === e.target.value);
                      if (r) set({ content: r.content });
                      else set({ content: layer.content && roleForContent(layer.content, roles) === "custom" ? layer.content : i18n.t("ui.yourText") });
                    }}
                  >
                    {roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    <option value="custom">{tr("ui.fixedTextTypeItAbove")}</option>
                  </select>
                </label>
              )}

              {isBackdropLayer(layer) ? (
                <p className="le-hint">{tr("ui.thisIsTheThemeBackgroundItAlways")}</p>
              ) : (
                <>
                  <div className="le-subtitle le-title-with-help">{tr("ui.exactPositionSize")} <SectionHelp topic="exactPosition" /></div>
                  <p className="le-hint">{tr("ui.inPixelsOnA19201080Screen")}</p>
                  <div className="le-grid-2">
                    <Num label="X" value={layer.x} onChange={(v) => set({ x: v })} />
                    <Num label="Y" value={layer.y} onChange={(v) => set({ y: v })} />
                    <Num label={tr("ui.width2")} value={layer.w} min={1} onChange={(v) => set({ w: v })} />
                    {layer.h === "auto" ? (
                      <label className="le-field"><span>{tr("ui.height2")}</span><input className="tc-input" value={i18n.t("ui.fitsTextValue")} disabled /></label>
                    ) : (
                      <Num label={tr("ui.height2")} value={layer.h} min={1} onChange={(v) => set({ h: v })} />
                    )}
                  </div>
                </>
              )}
              <Num label={tr("ui.opacity01")} value={layer.opacity ?? 1} step={0.05} min={0} max={1} onChange={(v) => set({ opacity: Math.min(1, Math.max(0, v)) })} />

              {layer.type === "text" && (
                <>
                  <div className="le-subtitle le-title-with-help">{tr("ui.textFineTuning")} <SectionHelp topic="textFineTuning" /></div>
                  <div className="le-grid-2">
                    <Num label={tr("ui.smallestSize")} value={s.minFontSize} min={8} onChange={(v) => style({ minFontSize: v })} />
                    <Num label={tr("ui.maxLines")} value={s.maxLines} min={1} onChange={(v) => style({ maxLines: v })} />
                    <Num label={tr("ui.lineHeight2")} value={s.lineHeight ?? 1.3} step={0.05} min={0.8} onChange={(v) => style({ lineHeight: v })} />
                    <Num label={tr("ui.letterSpacing2")} value={s.letterSpacing ?? 0} step={0.1} onChange={(v) => style({ letterSpacing: v })} />
                  </div>
                  <div className="le-iconbar" role="toolbar" aria-label={tr("ui.textPlacement")}>
                    <IconGroup label={tr("ui.wordsInTheBox")}>
                      {([["top", i18n.t("ui.wordsAtTheTopOfTheBox"), AlignVerticalJustifyStart], ["middle", i18n.t("ui.wordsInTheMiddleOfTheBox"), AlignVerticalJustifyCenter], ["bottom", i18n.t("ui.wordsAtTheBottomOfTheBox"), AlignVerticalJustifyEnd]] as const).map(([a, label, Icon]) => {
                        const on = (s.verticalAlign ?? "middle") === a;
                        return (
                          <button key={a} type="button" className={`le-iconbtn${on ? " le-iconbtn--on" : ""}`} title={label} aria-label={label} aria-pressed={on} onClick={() => style({ verticalAlign: a })}>
                            <Icon size={16} />
                          </button>
                        );
                      })}
                    </IconGroup>
                    <IconGroup label={tr("ui.underline")}>
                      <button type="button" className={`le-iconbtn${s.underline ? " le-iconbtn--on" : ""}`} title={tr("ui.underline")} aria-label={tr("ui.underline")} aria-pressed={!!s.underline} onClick={() => style({ underline: !s.underline })}>
                        <Underline size={16} />
                      </button>
                    </IconGroup>
                  </div>
                  <label className="le-check" title={tr("ui.theBarBehindTheWordsShrinksTo")}>
                    <input type="checkbox" checked={!!s.hug} onChange={(e) => style({ hug: e.target.checked || undefined })} />
                    <span>{tr("ui.barHugsTheWords")}</span>
                  </label>
                </>
              )}

              {layer.type === "image" && (
                <label className="le-field">
                  <span>{tr("ui.imageAddress")}</span>
                  <input className="tc-input" value={s.src ?? ""} placeholder="https://… or data:image/…" onChange={(e) => style({ src: e.target.value })} />
                </label>
              )}

              {layer.type !== "image" && (
                <>
                  <div className="le-subtitle le-title-with-help">{layer.type === "text" ? tr("ui.barShape") : tr("ui.shape")} <SectionHelp topic="shape" /></div>
                  <div className="le-grid-2">
                    <Num label={tr("ui.corners2")} value={s.radius ?? 0} min={0} onChange={(v) => style({ radius: v })} />
                    <Num label={tr("ui.border")} value={s.borderWidth ?? 0} min={0} onChange={(v) => style({ borderWidth: v })} />
                  </div>
                  {(s.borderWidth ?? 0) > 0 && <ColorField label={tr("ui.borderColour")} value={s.borderColor} onChange={(v) => style({ borderColor: v })} />}
                  {layer.type === "text" && (
                    <div className="le-grid-2">
                      <Num label={tr("ui.paddingTopBottom")} value={s.padding?.[0] ?? 0} min={0} onChange={(v) => { const p = s.padding ?? [0, 0, 0, 0]; style({ padding: [v, p[1], v, p[3]] }); }} />
                      <Num label={tr("ui.paddingSides")} value={s.padding?.[1] ?? 0} min={0} onChange={(v) => { const p = s.padding ?? [0, 0, 0, 0]; style({ padding: [p[0], v, p[2], v] }); }} />
                    </div>
                  )}
                  <div className="le-chips">
                    <button type="button" className={`le-chip${s.shadow ? " le-chip--on" : ""}`} onClick={() => style({ shadow: s.shadow ? undefined : "0 12px 30px rgba(0,0,0,0.35)" })}>{tr("ui.dropShadow")}</button>
                    <button type="button" className={`le-chip${s.backdropBlur ? " le-chip--on" : ""}`} title={tr("ui.frostedGlassHeavierForObsUseOn")} onClick={() => style({ backdropBlur: s.backdropBlur ? undefined : 12 })}>{tr("ui.glassBlur")}</button>
                  </div>
                </>
              )}
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
