/**
 * MediaWorkspace.tsx — pictures, videos and sound in the Studio.
 *
 *  Library   Import, search, All · Pictures · Videos · Sound, where they came from, grid or list.
 *            Click and double-click follow the Studio's Preview first / Straight to screen setting.
 *  Slideshow tick several pictures (or several videos) — tick circle, Ctrl/Shift+click or Select —
 *            then Start slideshow. The slideshow's controls appear in the centre under Preview.
 *  Playback  for the video or sound on the screen: play / pause, stop, seek, loop, volume,
 *            mute, Fit / Fill. Only shown while one is playing.
 */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { fuzzyMatch } from "../../services/fuzzySearch";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CalendarPlus,
  Check,
  CheckSquare,
  Copy,
  FolderSearch,
  Eye,
  Film,
  Grid3x3,
  Image as ImageIcon,
  List,
  Loader2,
  Music2,
  Pause,
  Play,
  Presentation,
  Repeat,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "../../components/icons/NativeIcons";
import type { MediaItem } from "../../library/libraryTypes";
import { DOCK_MEDIA_ACCEPT } from "../../services/mediaValidation";
import type { StudioMediaControl, StudioSlide } from "../studioEngine";
import { isDocumentPage, mediaPath } from "../studioSlides";
import { isReferenceMediaItem } from "../../library/mediaReferences";
import StudioMenu, { menuAt, type StudioMenuState } from "./StudioMenu";
import StudioModal from "./StudioModal";

type Kind = "all" | "image" | "video" | "audio";
type Origin = "all" | "local" | "templates";

interface MediaWorkspaceProps {
  media: MediaItem[];
  base: string;
  selectedId: string;
  liveId: string;
  previewFirst: boolean;
  onPick: (id: string) => void;
  onProject: (id: string) => void;
  onSchedule: (id: string) => void;
  /** Delete these items from the library (and their files). Shown after the operator confirms. */
  onDelete?: (ids: string[]) => Promise<void> | void;
  onImport: (files: FileList) => void;
  /** Desktop app: open the native picker (files are referenced by path, not copied). */
  onImportClick?: () => void;
  /** A file is being dragged over the window. */
  dropActive?: boolean;
  /** Referenced items whose original file can't be found. */
  missingIds?: Set<string>;
  /** Point a referenced item at its file again. */
  onRelink?: (id: string) => void;
  /** Keep a copy of a referenced item in the MakeChurchEazy folder. */
  onMakeCopy?: (id: string) => void;
  importing: string;
  /** Kept so the page can still pass it; the Overlays tab was removed, so it is not shown. */
  overlays?: React.ReactNode;
  /** Start a slideshow of these items (in the order they were ticked), from startIndex. */
  onSlideshow?: (ids: string[], kind: "image" | "video", startIndex?: number) => void;
  /** Where a stopped slideshow of exactly these items can resume (index), or null. */
  resumeIndexFor?: (ids: string[]) => number | null;
  /** Items of the slideshow that is running now (marked in the grid). */
  slideshowIds?: string[];
}

/** A video with no saved picture: show its first frame (loaded only when the tile scrolls into view). */
function VideoFrame({ src, fallback }: { src: string; fallback: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") { setNear(true); return undefined; }
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setNear(true); watcher.disconnect(); }
    }, { rootMargin: "200px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  return (
    <span ref={box} className="st-mitem__vframe">
      {!ready && fallback}
      {near && (
        <video
          src={`${src}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          tabIndex={-1}
          aria-hidden="true"
          disablePictureInPicture
          className={ready ? "is-ready" : ""}
          onLoadedMetadata={(e) => { try { e.currentTarget.currentTime = Math.min(0.1, (e.currentTarget.duration || 0.1) / 2); } catch { /* the frame still shows */ } }}
          onLoadedData={() => setReady(true)}
        />
      )}
    </span>
  );
}

function videoUrlOf(item: MediaItem, base: string): string {
  const url = mediaPath(item);
  return /^(data:|https?:|blob:)/i.test(url) ? url : `${base}${url}`;
}

function thumbOf(item: MediaItem, base: string): string {
  const thumb = item.thumbnailUrl || (item.type === "image" ? mediaPath(item) : "");
  if (!thumb) return "";
  return /^(data:|https?:|blob:)/i.test(thumb) ? thumb : `${base}${thumb}`;
}

function duration(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export default function MediaWorkspace(props: MediaWorkspaceProps) {
  const { t: tr } = useTranslation();
  const { media, base, selectedId, liveId } = props;
  const tab = "library" as const;
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [origin, setOrigin] = useState<Origin>("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [menu, setMenu] = useState<StudioMenuState | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Ticked items for a slideshow, in the order they were ticked. Only pictures or only videos.
  const [ticked, setTicked] = useState<string[]>([]);
  const [selectMode, setSelectMode] = useState(false);
  const [tickNote, setTickNote] = useState("");
  const byId = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const tickedKind: "image" | "video" | null = ticked.length ? ((byId.get(ticked[0])?.type as "image" | "video") ?? null) : null;

  // Forget ticks for items that were deleted.
  useEffect(() => {
    setTicked((cur) => {
      const next = cur.filter((id) => byId.has(id));
      return next.length === cur.length ? cur : next;
    });
  }, [byId]);

  const toggleTick = (item: MediaItem) => {
    if (item.type !== "image" && item.type !== "video") return;
    setTickNote("");
    setTicked((cur) => {
      if (cur.includes(item.id)) return cur.filter((id) => id !== item.id);
      const kindNow = cur.length ? byId.get(cur[0])?.type : null;
      if (kindNow && kindNow !== item.type) {
        setTickNote(item.type === "video"
          ? i18n.t("ui.aSlideshowIsOnlyPicturesOrOnly")
          : i18n.t("ui.aSlideshowIsOnlyPicturesOrOnly2"));
        return [item.id];
      }
      return [...cur, item.id];
    });
  };

  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return media.filter((m) => !isDocumentPage(m)
      && (kind === "all" || m.type === kind)
      && (origin === "all" || (origin === "templates" ? m.source === "template-cloudflare" : m.source !== "template-cloudflare"))
      && (!needle || fuzzyMatch(needle, m.name)));
  }, [media, query, kind, origin]);

  const selectAllOfKind = () => {
    const k = tickedKind ?? (kind === "video" ? "video" : "image");
    setTicked(list.filter((m) => m.type === k).map((m) => m.id));
    setTickNote("");
  };
  const showChecks = selectMode || ticked.length > 0;
  const resumeAt = ticked.length > 1 ? props.resumeIndexFor?.(ticked) ?? null : null;
  const running = new Set(props.slideshowIds ?? []);

  // Delete (always asks first). Something on the screen or in a running slideshow can't be deleted.
  const [pendingDelete, setPendingDelete] = useState<MediaItem[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const askDelete = (items: MediaItem[]) => {
    if (!props.onDelete || items.length === 0) return;
    setDeleteError("");
    setPendingDelete(items);
  };
  const closeDelete = () => { if (!deleting) setPendingDelete([]); };
  const deleteBlocked = pendingDelete.filter((item) => item.id === liveId || running.has(item.id));
  const confirmDelete = async () => {
    if (!props.onDelete || pendingDelete.length === 0 || deleteBlocked.length > 0) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await props.onDelete(pendingDelete.map((item) => item.id));
      setTicked((cur) => cur.filter((id) => !pendingDelete.some((item) => item.id === id)));
      setPendingDelete([]);
    } catch (error) {
      setDeleteError(error instanceof Error && error.message ? error.message : tr("ui.couldNotDeletePleaseTryAgain"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="st-media" aria-label={tr("ui.media")}>
      <div className="st-media__bar">
        {tab === "library" && (
          <>
            <div className="st-searchbox">
              <Search size={13} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("ui.searchMedia")} aria-label={tr("ui.searchMedia")} />
              {query && <button type="button" onClick={() => setQuery("")} aria-label={tr("ui.clearSearch")}><X size={12} /></button>}
            </div>
            <div className="st-chips" role="group" aria-label={tr("ui.type")}>
              {(["all", "image", "video", "audio"] as Kind[]).map((k) => (
                <button key={k} type="button" className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>
                  {k === "all" ? tr("ui.all") : k === "image" ? tr("ui.pictures") : k === "video" ? tr("ui.videos") : tr("ui.sound")}
                </button>
              ))}
            </div>
            <select value={origin} onChange={(e) => setOrigin(e.target.value as Origin)} aria-label={tr("ui.folder")} className="st-sel" title={tr("ui.whereTheMediaCameFrom")}>
              <option value="all">{tr("ui.allMedia")}</option>
              <option value="local">{tr("ui.myUploads")}</option>
              <option value="templates">{tr("ui.readyMade")}</option>
            </select>
            <div className="st-seg st-seg--icons" role="group" aria-label={tr("ui.view")}>
              <button type="button" className={view === "grid" ? "is-on" : ""} onClick={() => setView("grid")} aria-label={tr("ui.grid")}><Grid3x3 size={14} /></button>
              <button type="button" className={view === "list" ? "is-on" : ""} onClick={() => setView("list")} aria-label={tr("ui.list")}><List size={14} /></button>
            </div>
            {props.onSlideshow && (
              <button
                type="button"
                className={`studio-btn${showChecks ? " is-on" : ""}`}
                onClick={() => { if (showChecks) { setSelectMode(false); setTicked([]); setTickNote(""); } else setSelectMode(true); }}
                aria-pressed={showChecks}
                title={tr("ui.tickSeveralPicturesOrVideosToMake")}
              >
                <CheckSquare size={14} /> {showChecks ? tr("ui.done") : tr("ui.select")}
              </button>
            )}
            <button type="button" className="studio-btn studio-btn--primary" onClick={() => (props.onImportClick ? props.onImportClick() : fileRef.current?.click())} disabled={Boolean(props.importing)}>
              {props.importing ? <Loader2 size={14} className="st-spin" /> : <Upload size={14} />} {tr("ui.importMedia")}
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              accept={DOCK_MEDIA_ACCEPT}
              onChange={(e) => { if (e.target.files?.length) props.onImport(e.target.files); e.target.value = ""; }}
            />
          </>
        )}
      </div>
      {props.importing && <div className="st-banner" role="status">{props.importing}</div>}
      {props.dropActive && !props.importing && <div className="st-banner" role="status">{tr("ui.dropToAddToYourMediaLibrary")}</div>}

      {props.previewFirst && list.some((item) => item.type === "video") && !showChecks && (
        <div className="st-media__hint" role="status">
          {tr("ui.previewFirstIsOnClickAVideo")} <strong>{tr("ui.sendToScreen2")}</strong> {tr("ui.onItsCardToProjectIt")}
        </div>
      )}

      {props.onSlideshow && showChecks && (
        <div className="st-mselect" role="region" aria-label={tr("ui.slideshowSelection")}>
          <span className="st-mselect__count">
            {ticked.length === 0
              ? tr("ui.tickPicturesOrVideosForASlideshow")
              : (tickedKind === "video" ? tr("ui.videosSelected", { number: ticked.length }) : tr("ui.picturesSelected", { number: ticked.length }))}
          </span>
          {ticked.length === 1 && <span className="st-mselect__hint">{tr("ui.tickOneMoreToMakeASlideshow")}</span>}
          {tickNote && <span className="st-mselect__hint">{tickNote}</span>}
          <span className="st-mselect__spacer" />
          <button type="button" className="studio-btn" onClick={selectAllOfKind}>
            {tr("ui.selectAll")} {(tickedKind ?? (kind === "video" ? "video" : "image")) === "video" ? "videos" : "pictures"}
          </button>
          {ticked.length > 0 && <button type="button" className="studio-btn" onClick={() => { setTicked([]); setTickNote(""); }}>{tr("ui.clear")}</button>}
          {props.onDelete && ticked.length > 0 && (
            <button
              type="button"
              className="studio-btn studio-btn--danger"
              onClick={() => askDelete(ticked.map((id) => byId.get(id)).filter((m): m is MediaItem => Boolean(m)))}
              title={tr("ui.deleteTheSelectedItemsFromYourMedia")}
            >
              <Trash2 size={14} /> Delete
            </button>
          )}
          {resumeAt !== null && (
            <button type="button" className="studio-btn" onClick={() => props.onSlideshow?.(ticked, tickedKind ?? "image", resumeAt)} title={tr("ui.carryOnFromWhereTheSlideshowStopped")}>
              <RotateCcw size={14} /> {tr("ui.resumeAt")} {resumeAt + 1}
            </button>
          )}
          <button
            type="button"
            className="studio-btn studio-btn--primary"
            disabled={ticked.length < 2}
            onClick={() => props.onSlideshow?.(ticked, tickedKind ?? "image", 0)}
          >
            <Presentation size={14} /> {resumeAt !== null ? tr("ui.startOver") : tr("ui.startSlideshow")}
          </button>
        </div>
      )}

      {(
        <div className={`st-media__items st-media__items--${view}`}>
          {list.length === 0 && (
            <div className="st-empty st-empty--big">{media.length === 0 ? tr("ui.noMediaYetPressImportMediaTo") : tr("ui.nothingMatches")}</div>
          )}
          {list.map((item) => {
            const thumb = thumbOf(item, base);
            const Icon = item.type === "video" ? Film : item.type === "audio" ? Music2 : ImageIcon;
            const isSel = item.id === selectedId;
            const isLive = item.id === liveId;
            const tickAt = ticked.indexOf(item.id);
            const canTick = Boolean(props.onSlideshow) && (item.type === "image" || item.type === "video");
            const isReference = isReferenceMediaItem(item) && Boolean(item.referenceId);
            const isMissing = Boolean(props.missingIds?.has(item.id));
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                className={`st-mitem${isSel ? " is-selected" : ""}${isLive ? " is-live" : ""}${tickAt >= 0 ? " is-ticked" : ""}${showChecks ? " st-mitem--select" : ""}`}
                onClick={(e) => {
                  // In Select mode (or with Ctrl / Cmd / Shift) a click ticks instead of previewing.
                  if (canTick && (showChecks || e.ctrlKey || e.metaKey || e.shiftKey)) { toggleTick(item); return; }
                  props.onPick(item.id);
                }}
                onDoubleClick={() => {
                  if (showChecks) return;
                  (props.previewFirst ? props.onPick : props.onProject)(item.id);
                }}
                onKeyDown={(e) => { if (e.key === "Enter") props.onPick(item.id); }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu(menuAt(e, [
                    { label: tr("ui.preview"), icon: <Eye size={14} />, onSelect: () => props.onPick(item.id) },
                    { label: tr("ui.project"), icon: <Play size={14} />, onSelect: () => props.onProject(item.id) },
                    { label: tr("ui.addToSchedule"), icon: <CalendarPlus size={14} />, divider: true, onSelect: () => props.onSchedule(item.id) },
                    ...(canTick ? [{ label: tickAt >= 0 ? tr("ui.untickSlideshow") : tr("ui.tickForASlideshow"), icon: <CheckSquare size={14} />, onSelect: () => toggleTick(item) }] : []),
                    ...(isReference && props.onRelink ? [{ label: isMissing ? tr("ui.locateMissingFile") : tr("ui.locateFile"), icon: <FolderSearch size={14} />, divider: true, onSelect: () => props.onRelink?.(item.id) }] : []),
                    ...(isReference && props.onMakeCopy && item.storage !== "copy" && !isMissing ? [{ label: tr("ui.makeALocalCopy"), icon: <Copy size={14} />, onSelect: () => props.onMakeCopy?.(item.id) }] : []),
                    ...(props.onDelete ? [{ label: tr("ui.delete"), icon: <Trash2 size={14} />, danger: true, divider: true, onSelect: () => askDelete([item]) }] : []),
                  ]));
                }}
                title={item.name}
              >
                <span className="st-mitem__thumb">
                  {thumb ? <img src={thumb} alt="" loading="lazy" /> : item.type === "video" && mediaPath(item) ? <VideoFrame src={videoUrlOf(item, base)} fallback={<Icon size={22} />} /> : <Icon size={22} />}
                  {item.type !== "image" && <span className="st-mitem__kind"><Icon size={11} /> {duration(item.durationSec)}</span>}
                  {isLive && <span className="st-tag st-tag--live">LIVE</span>}
                  {isMissing && (
                    <button
                      type="button"
                      className="st-tag st-mitem__missing"
                      onClick={(e) => { e.stopPropagation(); props.onRelink?.(item.id); }}
                      onDoubleClick={(e) => e.stopPropagation()}
                      title={tr("ui.theOriginalFileWasMovedOrDeleted")}
                    >
                      {tr("ui.fileMissing")}
                    </button>
                  )}
                  {running.has(item.id) && !isLive && <span className="st-tag st-mitem__inshow">{tr("ui.inSlideshow")}</span>}
                  {canTick && (
                    <button
                      type="button"
                      className={`st-mitem__check${tickAt >= 0 ? " is-on" : ""}`}
                      onClick={(e) => { e.stopPropagation(); toggleTick(item); }}
                      onDoubleClick={(e) => e.stopPropagation()}
                      aria-pressed={tickAt >= 0}
                      aria-label={tickAt >= 0 ? tr("ui.untick", { name: item.name }) : tr("ui.tickForASlideshow2", { name: item.name })}
                      title={tickAt >= 0 ? tr("ui.numberInTheSlideshow", { value: tickAt + 1 }) : tr("ui.tickForASlideshow")}
                    >
                      {tickAt >= 0 ? <span>{tickAt + 1}</span> : <Check size={12} />}
                    </button>
                  )}
                  {props.onDelete && (
                    <button
                      type="button"
                      className="st-mitem__del"
                      onClick={(e) => { e.stopPropagation(); askDelete([item]); }}
                      onDoubleClick={(e) => e.stopPropagation()}
                      aria-label={tr("ui.delete2", { name: item.name })}
                      title={i18n.t("ui.delete4")}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </span>
                <span className="st-mitem__details">
                  <span className="st-mitem__name">{item.name}</span>
                  {props.previewFirst && item.type === "video" && !showChecks && (
                    <button
                      type="button"
                      className="st-mitem__project"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); props.onProject(item.id); }}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); }}
                      aria-label={tr("ui.sendToScreen3", { name: item.name })}
                      title={tr("ui.sendToScreen3", { name: item.name })}
                    >
                      <Play size={12} /> <span>{tr("ui.send")}</span>
                    </button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <StudioMenu menu={menu} onClose={() => setMenu(null)} />
      {pendingDelete.length > 0 && (
        <StudioModal
          title={pendingDelete.length === 1 ? tr("ui.deleteThisMedia") : tr("ui.deleteItems", { number: pendingDelete.length })}
          onClose={closeDelete}
        >
          <div className="st-confirm">
            <p className="st-confirm__text">
              {pendingDelete.every((item) => isReferenceMediaItem(item) && item.storage !== "copy")
                ? (pendingDelete.length === 1
                  ? <><strong>{pendingDelete[0].name}</strong> {tr("ui.willBeRemovedFromYourMediaLibrary")}</>
                  : <>{tr("ui.these")} {pendingDelete.length} {tr("ui.itemsWillBeRemovedFromYourMedia")}</>)
                : pendingDelete.length === 1
                  ? <><strong>{pendingDelete[0].name}</strong> {tr("ui.willBeRemovedFromYourMediaLibrary2")}</>
                  : <>{tr("ui.these")} {pendingDelete.length} {tr("ui.itemsWillBeRemovedFromYourMedia2")}</>}
              {" "}{tr("ui.thisCanTBeUndone")}
            </p>
            {deleteBlocked.length > 0 && (
              <p className="st-confirm__warn" role="alert">
                {deleteBlocked.length === 1 ? `“${deleteBlocked[0].name}” is` : tr("ui.ofTheseAre", { number: deleteBlocked.length })} {tr("ui.onTheScreenOrInARunning")}
              </p>
            )}
            {deleteError && <p className="st-confirm__warn" role="alert">{deleteError}</p>}
            <div className="st-confirm__actions">
              <button type="button" className="studio-btn" onClick={closeDelete} disabled={deleting} autoFocus>{tr("ui.cancel")}</button>
              <button type="button" className="studio-btn studio-btn--danger" onClick={() => void confirmDelete()} disabled={deleting || deleteBlocked.length > 0}>
                {deleting ? <Loader2 size={14} className="st-spin" /> : <Trash2 size={14} />} Delete
              </button>
            </div>
          </div>
        </StudioModal>
      )}
    </section>
  );
}

interface MediaControlsProps {
  /** The video or sound on the screen. */
  slide: StudioSlide;
  durationSec?: number;
  control: StudioMediaControl;
  onChange: (change: Partial<StudioMediaControl>) => void;
  onStopSound?: () => void;
  /** In a video slideshow, transport and loop controls already live on the slideshow bar. */
  compact?: boolean;
}

/** Playback bar for the video / sound that is on the screen. */
export function MediaControls({ slide, durationSec, control, onChange, onStopSound, compact = false }: MediaControlsProps) {
  const { t: tr } = useTranslation();
  // The output doesn't report its position back, so the bar keeps its own clock.
  const [anchor, setAnchor] = useState({ at: Date.now(), pos: 0 });
  const [, tick] = useState(0);
  const isAudio = slide.media?.kind === "audio";
  const isVideo = slide.media?.kind === "video";

  useEffect(() => {
    setAnchor({ at: Date.now(), pos: control.seekTo });
  }, [control.seekRev, control.seekTo, slide.key]);

  useEffect(() => {
    if (control.paused) return undefined;
    const id = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [control.paused]);

  const length = durationSec && durationSec > 0 ? durationSec : 0;
  let position = control.paused ? anchor.pos : anchor.pos + (Date.now() - anchor.at) / 1000;
  if (length) position = control.loop ? position % length : Math.min(position, length);

  const togglePause = () => {
    if (control.paused) {
      onChange({ paused: false });
      setAnchor((a) => ({ at: Date.now(), pos: a.pos }));
    } else {
      setAnchor({ at: Date.now(), pos: position });
      onChange({ paused: true });
    }
  };

  if (!isAudio && !isVideo) {
    return (
      <div className="st-playbar">
        <span className="st-playbar__name"><ImageIcon size={13} /> {slide.itemTitle}</span>
        <div className="st-seg" role="group" aria-label={tr("ui.fit")}>
          <button type="button" className={control.fit === "contain" ? "is-on" : ""} onClick={() => onChange({ fit: "contain" })}>{tr("ui.fit")}</button>
          <button type="button" className={control.fit === "cover" ? "is-on" : ""} onClick={() => onChange({ fit: "cover" })}>{tr("ui.fill")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="st-playbar" aria-label={tr("ui.playback")}>
      {!compact && <span className="st-playbar__name">{isAudio ? <Music2 size={13} /> : <Film size={13} />} {slide.itemTitle}</span>}
      {!compact && (
        <button type="button" className="st-iconbtn" onClick={togglePause} aria-label={control.paused ? tr("ui.play2") : tr("ui.pause")} title={control.paused ? tr("ui.play2") : tr("ui.pause")}>
          {control.paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      )}
      {!compact && (
        <button
          type="button"
          className="st-iconbtn"
          onClick={() => {
            if (isAudio && onStopSound) onStopSound();
            else onChange({ paused: true, seekTo: 0, seekRev: Date.now() });
          }}
          aria-label={tr("ui.stop")}
          title={isAudio ? tr("ui.stopTheSound") : tr("ui.stopBackToTheStart")}
        >
          <Square size={13} />
        </button>
      )}
      <span className="st-playbar__time">{duration(position) || "0:00"}</span>
      <input
        type="range"
        min={0}
        max={Math.max(1, length)}
        step={1}
        value={Math.min(position, Math.max(1, length))}
        disabled={!length}
        onChange={(e) => onChange({ seekTo: Number(e.target.value), seekRev: Date.now() })}
        aria-label={tr("ui.seek")}
        className="st-playbar__seek"
      />
      <span className="st-playbar__time">{duration(length) || "–"}</span>
      {!compact && (
        <button type="button" className={`st-iconbtn${control.loop ? " is-on" : ""}`} onClick={() => onChange({ loop: !control.loop })} aria-pressed={control.loop} aria-label={tr("ui.loop")} title={tr("ui.loop")}>
          <Repeat size={14} />
        </button>
      )}
      <button type="button" className="st-iconbtn" onClick={() => onChange({ muted: !control.muted })} aria-label={control.muted ? tr("ui.unmute") : tr("ui.mute")} title={control.muted ? tr("ui.unmute") : tr("ui.mute")}>
        {control.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
      </button>
      <input type="range" min={0} max={100} value={Math.round(control.volume * 100)} onChange={(e) => onChange({ volume: Number(e.target.value) / 100, muted: false })} aria-label={tr("ui.volume")} className="st-playbar__vol" />
      {isVideo && (
        <div className="st-seg" role="group" aria-label={tr("ui.fit")}>
          <button type="button" className={control.fit === "contain" ? "is-on" : ""} onClick={() => onChange({ fit: "contain" })}>{tr("ui.fit")}</button>
          <button type="button" className={control.fit === "cover" ? "is-on" : ""} onClick={() => onChange({ fit: "cover" })}>{tr("ui.fill")}</button>
        </div>
      )}
    </div>
  );
}
