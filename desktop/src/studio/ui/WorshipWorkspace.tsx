/**
 * WorshipWorkspace.tsx — songs in the Studio.
 *
 *  Left   the song library: search titles and lyrics; All · Favorites · Recent · Custom.
 *  Right  the open song's sections (Verse 1, Chorus, Bridge…). Click = Preview,
 *         double-click = Project, right-click = more.
 *
 * Songs are added and edited on the Worship page (New / Edit open it); Import document
 * opens the document song import.
 */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { fuzzyFilter } from "../../services/fuzzySearch";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarPlus, ChevronDown, ChevronLeft, ChevronUp, Eye, FileUp, GripVertical, Mic, Music, Pencil, Play, Plus, Search, Star, X } from "../../components/icons/NativeIcons";
import type { Song } from "../../worship/types";
import { toneStyle, type DeckSlide } from "../studioSlides";
import { lineStats, songLineStats } from "../../worship/lyricTools";
import StudioMenu, { menuAt, type StudioMenuState } from "./StudioMenu";
import { useNarrow } from "./useNarrow";
import "./WorshipWorkspace.css";

const FAV_KEY = "mce-studio-song-favorites";
const RECENT_KEY = "mce-studio-song-recent";

function readIds(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeIds(key: string, ids: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

/** Remember a song as recently shown (the page calls this after projecting a song). */
export function markSongRecent(songId: string): void {
  if (!songId) return;
  writeIds(RECENT_KEY, [songId, ...readIds(RECENT_KEY).filter((id) => id !== songId)].slice(0, 30));
}

type Filter = "all" | "favorites" | "recent" | "custom";

interface WorshipWorkspaceProps {
  songs: Song[];
  songId: string;
  onSong: (id: string) => void;
  /** Search + Enter: open the song and put its first slide on the screen. */
  onSendSong: (id: string) => void;
  slides: DeckSlide[];
  selectedKey: string;
  liveKey: string;
  onPick: (index: number) => void;
  /** Follow singing: the slides move with what is being sung. */
  following: boolean;
  onToggleFollow: () => void;
  followError: string;
  /** A slide was dragged to a new place. */
  onReorder: (from: number, to: number) => void;
  onProject: (index: number) => void;
  onScheduleSection: (index: number) => void;
  onScheduleSong: () => void;
  onNewSong: () => void;
  onImportSongs: () => void;
  onEditSong: (id: string) => void;
  /** Lines per slide + Translate row, shown above the sections. */
  tools?: ReactNode;
}

export default function WorshipWorkspace(props: WorshipWorkspaceProps) {
  const { t: tr } = useTranslation();
  const { songs, songId, slides, selectedKey, liveKey } = props;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [favorites, setFavorites] = useState<string[]>(() => readIds(FAV_KEY));
  const [recent, setRecent] = useState<string[]>(() => readIds(RECENT_KEY));
  const [menu, setMenu] = useState<StudioMenuState | null>(null);
  const sectionsRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const narrow = useNarrow(rootRef, 560);
  const [active, setActive] = useState(0);
  // Like the Dock: the song list, or one song with a Back button.
  const [listing, setListing] = useState(!songId);
  const openedRef = useRef(songId);
  useEffect(() => {
    if (openedRef.current !== songId) setListing(!songId);
    openedRef.current = songId;
  }, [songId]);

  // Recent changes when a song is shown; re-read when the list is opened.
  useEffect(() => {
    if (filter === "recent") setRecent(readIds(RECENT_KEY));
  }, [filter, liveKey]);

  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let base = songs.filter((s) => !s.archived);
    if (filter === "favorites") base = base.filter((s) => favorites.includes(s.id));
    if (filter === "custom") base = base.filter((s) => (s.importSourceType ?? "manual") === "manual");
    if (filter === "recent") {
      const order = new Map(recent.map((id, i) => [id, i]));
      base = base.filter((s) => order.has(s.id)).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    } else {
      base = [...base].sort((a, b) => a.metadata.title.localeCompare(b.metadata.title));
    }
    if (!needle) return base;
    const hits = fuzzyFilter(base, needle, (s) => [s.metadata.title, s.metadata.artist || "", s.lyrics]);
    const byNumber = base.filter((s) => (s.metadata.hymnNumber || "") === needle && !hits.includes(s));
    return [...byNumber, ...hits];
  }, [songs, query, filter, favorites, recent]);

  useEffect(() => setActive(0), [query, filter]);
  const song = songs.find((s) => s.id === songId);
  // Dragging uses pointer events: the desktop app's window takes over the browser's own drag and drop.
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const dragging = drag !== null;
  const reorderRef = useRef(props.onReorder);
  reorderRef.current = props.onReorder;
  useEffect(() => {
    if (!dragging) return undefined;
    const move = (e: PointerEvent) => {
      const box = sectionsRef.current;
      if (!box) return;
      const bounds = box.getBoundingClientRect();
      // Near the top or bottom edge: scroll, so a slide can go further than the screen shows.
      if (e.clientY < bounds.top + 32) box.scrollTop -= 12;
      else if (e.clientY > bounds.bottom - 32) box.scrollTop += 12;
      const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".st-section[data-index]");
      if (row && box.contains(row)) setDrag((d) => (d ? { ...d, over: Number(row.dataset.index) } : d));
    };
    const end = () => {
      const d = dragRef.current;
      setDrag(null);
      if (d && d.from !== d.over) reorderRef.current(d.from, d.over);
    };
    const cancel = () => setDrag(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") cancel(); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", onKey);
    };
  }, [dragging]);
  const toggleFavorite = (id: string) => {
    const next = favorites.includes(id) ? favorites.filter((f) => f !== id) : [...favorites, id];
    setFavorites(next);
    writeIds(FAV_KEY, next);
  };

  return (
    <section ref={rootRef} className={`st-split2${narrow ? " is-narrow" : ""} ${listing || !song ? "is-listing" : "is-open"}`} aria-label={tr("ui.worship")}>
      <div className="st-lib">
        <div className="st-lib__top">
          <div className="st-searchbox st-searchbox--big">
            <Search size={15} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((v) => Math.min(list.length - 1, v + 1)); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setActive((v) => Math.max(0, v - 1)); }
                else if (e.key === "Escape") setQuery("");
                else if (e.key === "Enter" && list[active]) {
                  if (e.shiftKey) props.onSong(list[active].id); else props.onSendSong(list[active].id);
                  setQuery("");
                  (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder={tr("ui.searchSongsOrLyricsThenEnterTo")}
              aria-label={tr("ui.searchSongs")}
            />
            {query && <button type="button" onClick={() => setQuery("")} aria-label={tr("ui.clearSearch")}><X size={12} /></button>}
          </div>
          <div className="st-chips" role="group" aria-label={tr("ui.filterSongs")}>
            {(["all", "favorites", "recent", "custom"] as Filter[]).map((f) => (
              <button key={f} type="button" className={filter === f ? "is-on" : ""} onClick={() => setFilter(f)}>
                {f === "all" ? tr("ui.all") : f === "favorites" ? tr("ui.favorites") : f === "recent" ? tr("ui.recent") : tr("ui.custom2")}
              </button>
            ))}
          </div>
        </div>
        <div className="st-lib__list">
          {list.length === 0 && (
            <div className="st-empty">
              {songs.length === 0 ? tr("ui.noSongsYet") : filter === "favorites" ? tr("ui.starASongToKeepItHere") : filter === "recent" ? tr("ui.songsYouShowAppearHere") : tr("ui.noSongMatches")}
            </div>
          )}
          {list.map((s, i) => (
            <div key={s.id} className={`st-lib__row${s.id === songId ? " is-on" : ""}${query && i === active ? " is-next" : ""}`}>
              <button type="button" className="st-lib__main" onClick={() => { setListing(false); props.onSong(s.id); }}>
                <span className="st-lib__title">{s.metadata.title}</span>
                <span className="st-lib__sub" title={[s.metadata.artist, s.metadata.key ? i18n.t("ui.key", { key: s.metadata.key }) : "", i18n.t("ui.slides2", { value: s.slides?.length ?? 0 }), s.slides?.length ? songLineStats(s).short : ""].filter(Boolean).join(" · ")}>{s.lyrics.split("\n").find((l) => l.trim() && !/^\s*[\[(]?(verse|chorus|bridge|refrain|intro|outro|tag|pre-?chorus)\b/i.test(l))?.trim() ?? tr("ui.noLyricsYet")}</span>
              </button>
              <button type="button" className={`st-star${favorites.includes(s.id) ? " is-on" : ""}`} onClick={() => toggleFavorite(s.id)} aria-label={favorites.includes(s.id) ? tr("ui.removeFromFavorites") : tr("ui.addToFavorites")} title={tr("ui.favorite")}>
                <Star size={13} />
              </button>
            </div>
          ))}
        </div>
        <div className="st-lib__foot st-lib__foot--pair">
          <button type="button" className="studio-btn" onClick={props.onNewSong}><Plus size={13} /> {tr("ui.newSong")}</button>
          <button type="button" className="studio-btn" onClick={props.onImportSongs} title={tr("ui.importSongsFromAPdfWordPowerpoint")}><FileUp size={13} /> {tr("ui.importDocument")}</button>
        </div>
      </div>

      <div className="st-sections">
        {!song ? (
          <div className="st-empty st-empty--big"><Music size={22} /> {tr("ui.pickASongOnTheLeftTo")}</div>
        ) : (
          <>
            <button type="button" className="st2-back" onClick={() => setListing(true)}><ChevronLeft size={15} /> {tr("ui.backToSongs")}</button>
            <div className="st-sections__head">
              <div className="st-sections__title">
                <h2>{song.metadata.title}</h2>
                <span>{[song.metadata.artist, song.metadata.key ? i18n.t("ui.key", { key: song.metadata.key }) : ""].filter(Boolean).join(" · ")}</span>
                {song.slides?.length > 0 && <span className="st-sections__stats" title={tr("ui.measuredFromThisSongSSlides")}>{lineStats(song.slides).slides} {tr("ui.slides")} {lineStats(song.slides).lines} {tr("ui.lines")} {lineStats(song.slides).label}</span>}
              </div>
              <button type="button" className={`studio-btn st2-follow${props.following ? " is-on" : ""}`} onClick={props.onToggleFollow} aria-pressed={props.following} title={props.following ? tr("ui.followingTheSingingClickToStop") : tr("ui.listenAndMoveToTheSlideBeing")}><Mic size={13} /> {props.following ? tr("ui.following") : tr("ui.follow")}</button>
              <button type="button" className="studio-btn" onClick={() => props.onEditSong(song.id)} title={tr("ui.editOnTheWorshipPage")}><Pencil size={13} /> {tr("ui.edit3")}</button>
              <button type="button" className="studio-btn" onClick={props.onScheduleSong} title={tr("ui.addSongToSchedule")} aria-label={tr("ui.addSongToSchedule")}><CalendarPlus size={13} /> <span className="st-btnlabel--wide">{tr("ui.addSongToSchedule")}</span></button>
            </div>
            {props.followError && <p className="st2-follow__error" role="alert">{props.followError}</p>}
            {props.tools}
            <div className="st-sections__list" ref={sectionsRef}>
              {slides.length === 0 && <div className="st-empty">{tr("ui.thisSongHasNoSlidesYetOpen")}</div>}
              {slides.map((slide, i) => {
                const tone = toneStyle(slide.tone);
                const isSel = slide.key === selectedKey;
                const isLive = slide.key === liveKey;
                return (
                  <div
                    key={slide.key}
                    data-index={i}
                    role="button"
                    tabIndex={0}
                    className={`st-section${isSel ? " is-selected" : ""}${isLive ? " is-live" : ""}${drag?.from === i ? " is-dragged" : ""}${drag && drag.over === i && drag.from !== i ? (i > drag.from ? " is-drop-after" : " is-drop-before") : ""}`}
                    onClick={() => props.onPick(i)}
                    onDoubleClick={() => props.onProject(i)}
                    onKeyDown={(e) => { if (e.key === "Enter") props.onPick(i); }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setMenu(menuAt(e, [
                        { label: tr("ui.preview"), icon: <Eye size={14} />, onSelect: () => props.onPick(i) },
                        { label: tr("ui.project"), icon: <Play size={14} />, hint: tr("ui.doubleClick"), onSelect: () => props.onProject(i) },
                        { label: tr("ui.moveUp"), icon: <ChevronUp size={14} />, divider: true, disabled: i === 0, onSelect: () => props.onReorder(i, i - 1) },
                        { label: tr("ui.moveDown"), icon: <ChevronDown size={14} />, disabled: i === slides.length - 1, onSelect: () => props.onReorder(i, i + 1) },
                        { label: tr("ui.addSectionToSchedule"), icon: <CalendarPlus size={14} />, divider: true, onSelect: () => props.onScheduleSection(i) },
                        { label: tr("ui.addSongToSchedule"), icon: <CalendarPlus size={14} />, onSelect: props.onScheduleSong },
                      ]));
                    }}
                  >
                    <span
                      className="st2-grip"
                      title={tr("ui.dragToMoveThisSlide")}
                      aria-hidden="true"
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); setDrag({ from: i, over: i }); }}
                    ><GripVertical size={14} /></span>
                    <span className="st-section__tag" style={{ background: tone.bg, color: tone.fg }}>{(slide.label || tone.name || i18n.t("ui.slide3", { value: i + 1 })).toUpperCase()}</span>
                    <span className="st-section__text">{slide.text}</span>
                    <span className="st-section__lines" title={tr("ui.linesOnThisSlide")}>{tr("ui.nLines", { count: slide.text.split("\n").filter((l) => l.trim()).length })}</span>
                    {isLive && <span className="st-tag st-tag--live">LIVE</span>}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      <StudioMenu menu={menu} onClose={() => setMenu(null)} />
    </section>
  );
}
