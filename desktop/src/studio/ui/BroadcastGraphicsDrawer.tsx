/**
 * BroadcastGraphicsDrawer.tsx — the "Broadcast graphics" tab of the bottom drawer.
 *
 *  List      every graphic the Broadcast Graphics page has (Speaker, Giving, Welcome, ... the app's own,
 *            the ones published from Admin, and My graphics), in category tabs with a search box.
 *            Each card has Preview, Edit and Project.
 *  Edit      splits the tab in two: the list stays on the left, the editor opens on the right
 *            (words, colours, pictures, speed, size, how long it stays). Project there goes live. Close shuts it.
 *  Preview   a window with Play In / Play Out / Replay / Loop.
 *  On screen the bar on top shows the live graphic with a "Close" button that plays its Out animation.
 *
 * The graphic is drawn by the same runtime that OBS and the Dock use (public/kinetic/*), inside an iframe on
 * the output page, so In / Out animations are the real ones.
 */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { getObsFavorites, getWorshipLTFavorites } from "../../services/favoriteThemes";
import { fuzzyFilter } from "../../services/fuzzySearch";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bookmark, Eye, Loader2, MoreHorizontal, Pause, Pencil, Play, Repeat, RotateCcw, Search, Send, Square, Trash2, X } from "../../components/icons/NativeIcons";
import type { LowerThirdTheme, LTVariable } from "../../lowerthirds/types";
import { buildThemePreviewHtml, obsPreviewSandbox, type BroadcastTheme } from "../../lowerthirds/broadcastPreviewHtml";
import { KINETIC_LOWER_THIRD_THEMES } from "../../lowerthirds/kineticThemes";
import { GRAPHIC_CATEGORY_TABS, graphicCategoryOf, splitNewGraphics } from "../../lowerthirds/graphicCategory";
import {
  BROADCAST_GRAPHICS_CATALOG_UPDATED_EVENT,
  getGraphicAvailability,
  getPackageThemes,
  isGraphicInLibrary,
} from "../../services/broadcastGraphicsCatalog";
import {
  BROADCAST_GRAPHICS_UPDATED_EVENT,
  deleteBroadcastGraphic,
  ensureSavedBroadcastGraphicsLoaded,
  loadSavedBroadcastGraphics,
  saveBroadcastGraphic,
  updateBroadcastGraphic,
  type SavedBroadcastGraphic,
} from "../../services/broadcastGraphicsStorage";
import { FREE_LIMITS, consumeFreeUse, freeLeftNote, freeLimitMessage, isFreeStudio } from "../studioAccess";
import {
  REMOTE_PRODUCTION_THEMES_UPDATED_EVENT,
  getCachedRemoteProductionThemes,
  remoteThemeToLowerThird,
} from "../../services/remoteProductionThemes";
import LazyPreviewFrame from "../../components/LazyPreviewFrame";
import StudioModal from "./StudioModal";
import StudioTip, { GRAPHICS_TIPS } from "./StudioTip";

export interface ProjectedGraphic {
  id: string;
  name: string;
  /** The whole page the output draws in an iframe (transparent background). */
  html: string;
  sandbox: string;
  /** Leaves by itself after this many seconds (0 = stays until Closed). */
  seconds: number;
  /** "center", "bottom-left", ... */
  position: string;
  /** Percent of its normal size. */
  scale: number;
}

interface Props {
  /** "all" = every graphic; "mine" = only the ones saved from here (My graphics). */
  mode?: "all" | "mine";
  /** The graphic on the screen now, if any. */
  live: { id: string; name: string } | null;
  onProject: (graphic: ProjectedGraphic) => void;
  /** Play the out animation and take it off the screen. */
  onClose: () => void;
  /** Studio Graphics tab: where the editor is drawn (under the screens). */
  editorHost?: HTMLElement | null;
  /** The graphic being edited, to draw over Preview. */
  onDraft?: (draft: { html: string; sandbox: string } | null) => void;
  /** Filled with "show the graphic being edited". */
  showRef?: { current: (() => void) | null };
}

interface Entry {
  key: string;
  name: string;
  theme: LowerThirdTheme;
  category: string;
  /** Values saved with a "My graphics" item. */
  preset: Record<string, string>;
}

/** Variables people edit: the content and style fields. Loop, Size and Hold are left out because "On screen" (Size, Stays for) covers them. */
const HIDDEN_FIELDS = new Set(["kxLoop", "kxScale", "kxAutoOut"]);
function editable(theme: LowerThirdTheme): LTVariable[] {
  return (theme.variables ?? []).filter((v) => !HIDDEN_FIELDS.has(v.key));
}

function defaultsOf(theme: LowerThirdTheme): Record<string, string> {
  const out: Record<string, string> = {};
  for (const v of theme.variables ?? []) out[v.key] = v.defaultValue ?? "";
  return out;
}

/** Full-screen designs (giving screens, quote cards, logo reveals) always cover the whole output. */
export function isFullScreenGraphic(theme: LowerThirdTheme): boolean {
  if ((theme.tags ?? []).some((tag) => /^full[\s-]?screen$/i.test(tag))) return true;
  return typeof theme.html === "string" && theme.html.includes("pkg-fullscreen");
}

const hexOr = (value: string | undefined, fallback = "#ffffff") => (value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback);

const HIDDEN_THEME_IDS = new Set(["lt-sub-05-sub-7", "lt-sub-02-sub-2", "lt-ch-text-give"]);

function loadEntries(): Entry[] {
  const map = new Map<string, LowerThirdTheme>();
  try {
    for (const t of KINETIC_LOWER_THIRD_THEMES as unknown as LowerThirdTheme[]) map.set(t.id, t);
  } catch {
    // Kinetic themes are optional here.
  }
  try {
    for (const remote of getCachedRemoteProductionThemes()) {
      const t = remoteThemeToLowerThird(remote);
      if (t) map.set(t.id, t);
    }
  } catch {
    // No cached themes yet.
  }
  try {
    for (const t of getPackageThemes()) map.set(t.id, t);
  } catch {
    // The catalog has not loaded.
  }
  const inDock = [...getWorshipLTFavorites(), ...getObsFavorites()];
  // Graphics added recently are listed first, in "All" and in each category.
  const { fresh, rest } = splitNewGraphics(
    [...map.values()].filter((t) => !HIDDEN_THEME_IDS.has(t.id) && isGraphicInLibrary(t.id, inDock) && getGraphicAvailability(t.id).visible),
    (t) => t,
  );
  const themes = [...fresh, ...rest];
  const entries: Entry[] = themes.map((theme) => ({ key: theme.id, name: theme.name, theme, category: graphicCategoryOf(theme), preset: {} }));
  try {
    for (const saved of loadSavedBroadcastGraphics()) {
      const theme = map.get(saved.templateId);
      if (!theme || !getGraphicAvailability(theme.id).visible) continue;
      entries.push({ key: `saved-${saved.id}`, name: saved.name, theme, category: "mine", preset: saved.variables ?? {} });
    }
  } catch {
    // No saved graphics.
  }
  return entries;
}

const POSITIONS = (): Array<[string, string]> => [
  ["bottom-left", i18n.t("ui.bottomLeft")], ["bottom-center", i18n.t("ui.bottomCentre")], ["bottom-right", i18n.t("ui.bottomRight")],
  ["middle-left", i18n.t("ui.middleLeft")], ["center", i18n.t("ui.centre")], ["middle-right", i18n.t("ui.middleRight")],
  ["top-left", i18n.t("ui.topLeft")], ["top-center", i18n.t("ui.topCentre")], ["top-right", i18n.t("ui.topRight")],
];
const DURATIONS = (): Array<[string, string]> => [
  ["auto", i18n.t("ui.asDesignedOption")], ["0", i18n.t("ui.untilICloseIt")], ["3", i18n.t("ui.3Seconds")], ["5", i18n.t("ui.5Seconds")], ["8", i18n.t("ui.8Seconds")],
  ["10", i18n.t("ui.10Seconds")], ["15", i18n.t("ui.15Seconds")], ["20", i18n.t("ui.20Seconds")], ["30", i18n.t("ui.30Seconds")], ["60", i18n.t("ui.1Minute")],
];
const SHOW_KEY = "mce-studio-graphic-show";
interface ShowOpts { position: string; size: number; duration: string }
const SHOW_DEFAULT: ShowOpts = { position: "bottom-left", size: 100, duration: "auto" };
function loadShow(): ShowOpts {
  try {
    const raw = JSON.parse(localStorage.getItem(SHOW_KEY) ?? "null");
    if (raw && typeof raw === "object") return { ...SHOW_DEFAULT, ...raw };
  } catch {
    // Use the defaults.
  }
  return SHOW_DEFAULT;
}

const asBroadcast = (theme: LowerThirdTheme) => theme as unknown as BroadcastTheme;

function BroadcastGraphicsDrawer(props: Props) {
  const { t: tr } = useTranslation();
  const { mode: initialMode = "all", live, onProject, onClose } = props;
  const [mode, setMode] = useState<"all" | "mine">(initialMode);
  const [version, setVersion] = useState(0);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [editKey, setEditKey] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({});
  const [loop, setLoop] = useState(false);
  const [playKey, setPlayKey] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [show, setShow] = useState<ShowOpts>(loadShow);
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  /** The "save before you close?" question in the editor. */
  const [confirmClose, setConfirmClose] = useState(false);
  const [note, setNote] = useState("");
  const say = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote((cur) => (cur === text ? "" : cur)), 5000);
  };
  const setShowOpt = (patch: Partial<ShowOpts>) => setShow((cur) => {
    const next = { ...cur, ...patch };
    try { localStorage.setItem(SHOW_KEY, JSON.stringify(next)); } catch { /* not saved */ }
    return next;
  });

  useEffect(() => {
    if (!menuKey) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement | null)?.closest?.(".st-bg__menu, .st-bg__more")) setMenuKey(null);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menuKey]);

  // The saved list is read from the app folder; the drawer refreshes itself when that finishes.
  useEffect(() => { void ensureSavedBroadcastGraphicsLoaded(); }, []);

  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    const events = [BROADCAST_GRAPHICS_CATALOG_UPDATED_EVENT, BROADCAST_GRAPHICS_UPDATED_EVENT, REMOTE_PRODUCTION_THEMES_UPDATED_EVENT];
    events.forEach((e) => window.addEventListener(e, refresh));
    return () => events.forEach((e) => window.removeEventListener(e, refresh));
  }, []);

  const entries = useMemo<Entry[]>(() => loadEntries(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version]);

  const tabs = useMemo(() => {
    const used = new Set(entries.map((e) => e.category));
    return GRAPHIC_CATEGORY_TABS.filter((c) => c.key === "all" || used.has(c.key));
  }, [entries]);

  useEffect(() => {
    if (!tabs.some((t) => t.key === category)) setCategory("all");
  }, [tabs, category]);

  const visible = useMemo(() => {
    const inTab = entries.filter((e) => (mode === "mine" ? e.category === "mine" : category === "all" || e.category === category));
    return fuzzyFilter(inTab, query, (e) => [e.name, e.theme.description ?? "", ...(e.theme.tags ?? [])]);
  }, [entries, category, query, mode]);

  const editing = editKey ? entries.find((e) => e.key === editKey) ?? null : null;
  const previewing = previewKey ? entries.find((e) => e.key === previewKey) ?? null : null;

  const valuesFor = (entry: Entry): Record<string, string> => ({ ...defaultsOf(entry.theme), ...entry.preset, ...(edits[entry.key] ?? {}) });

  const setValue = (entry: Entry, key: string, value: string) => {
    setEdits((all) => ({ ...all, [entry.key]: { ...(all[entry.key] ?? {}), [key]: value } }));
  };

  const previewHtml = useMemo(() => {
    if (!previewing) return "";
    try {
      return buildThemePreviewHtml(asBroadcast(previewing.theme), { customVariables: { ...defaultsOf(previewing.theme), ...previewing.preset, ...(edits[previewing.key] ?? {}) }, loop });
    } catch {
      return "";
    }
    // Rebuilt when the window opens, on Replay and when Loop changes (edits made in the editor are picked up next time).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewing, playKey, loop]);

  const post = (type: "mce-kx-in" | "mce-kx-out") => {
    try {
      frameRef.current?.contentWindow?.postMessage({ type }, "*");
    } catch {
      // The preview is not ready yet.
    }
  };

  const isSaved = (entry: Entry) => entry.key.startsWith("saved-");
  const nameFor = (entry: Entry) => names[entry.key] ?? (isSaved(entry) ? entry.name : `${entry.name} (mine)`);

  /** Keeps the edited graphic in My graphics: updates it if it already is one, otherwise adds a new one. */
  const save = (entry: Entry): boolean => {
    const values = valuesFor(entry);
    const name = nameFor(entry).trim() || entry.name;
    try {
      if (isSaved(entry)) {
        updateBroadcastGraphic(entry.key.slice("saved-".length), { name, variables: values });
        setEdits((all) => ({ ...all, [entry.key]: {} }));
        say("Saved.");
        return true;
      }
    } catch (err) {
      say(err instanceof Error ? err.message : i18n.t("ui.couldNotSaveTheGraphic"));
      return false;
    }
    if (isFreeStudio() && loadSavedBroadcastGraphics().length >= FREE_LIMITS.saved) {
      say(freeLimitMessage("saved"));
      return false;
    }
    try {
      saveBroadcastGraphic({
        name,
        templateId: entry.theme.id,
        category: (entry.category === "mine" ? "others" : entry.category) as SavedBroadcastGraphic["category"],
        displayType: "lower-third",
        variables: values,
        isAddedToObs: false,
      });
    } catch (err) {
      say(err instanceof Error ? err.message : i18n.t("ui.couldNotSaveTheGraphic"));
      return false;
    }
    say(i18n.t("ui.savedToMyGraphics2"));
    return true;
  };

  /** True when the open editor has words, colours or a name that were changed and not saved. */
  const isDirty = (entry: Entry) => Object.keys(edits[entry.key] ?? {}).length > 0
    || (names[entry.key] !== undefined && names[entry.key] !== (isSaved(entry) ? entry.name : ""));

  const forget = (entry: Entry) => {
    setEdits((all) => ({ ...all, [entry.key]: {} }));
    setNames((all) => {
      const next = { ...all };
      delete next[entry.key];
      return next;
    });
  };

  /** The editor's X: closes at once, or asks first when there is something unsaved. */
  const requestClose = (entry: Entry) => {
    setMenuKey(null);
    if (isDirty(entry)) setConfirmClose(true);
    else setEditKey(null);
  };
  const closeNow = () => { setConfirmClose(false); setMenuKey(null); setEditKey(null); };
  const saveAndClose = (entry: Entry) => {
    if (!save(entry)) { setConfirmClose(false); return; }
    forget(entry);
    closeNow();
  };
  const discardAndClose = (entry: Entry) => { forget(entry); closeNow(); };

  const remove = (entry: Entry) => {
    if (confirmDelete !== entry.key) {
      setConfirmDelete(entry.key);
      return;
    }
    deleteBroadcastGraphic(entry.key.slice("saved-".length));
    setConfirmDelete(null);
    setMenuKey(null);
    if (editKey === entry.key) { setEditKey(null); setConfirmClose(false); }
  };

  const project = (entry: Entry) => {
    if (!consumeFreeUse("project")) {
      say(freeLimitMessage("project"));
      return;
    }
    const left = freeLeftNote("project");
    if (left) say(left);
    const all = valuesFor(entry);
    const designed = Number(all.kxAutoOut);
    const hold = show.duration === "auto" ? designed : Number(show.duration);
    const full = isFullScreenGraphic(entry.theme);
    onProject({
      id: entry.key,
      name: entry.name,
      html: buildThemePreviewHtml(asBroadcast(entry.theme), { customVariables: all, backdrop: "transparent" }),
      sandbox: obsPreviewSandbox(asBroadcast(entry.theme)),
      seconds: Number.isFinite(hold) && hold > 0 ? hold : 0,
      position: full ? "center" : show.position,
      scale: full ? 100 : show.size,
    });
  };

  const pickImage = (entry: Entry, key: string, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setValue(entry, key, String(reader.result ?? ""));
    reader.readAsDataURL(file);
  };

  const field = (entry: Entry, values: Record<string, string>, v: LTVariable) => {
    const value = values[v.key] ?? "";
    const id = `bg-${v.key}`;
    if (v.type === "color") {
      return (
        <div className="st-bg__color">
          <input id={id} type="color" value={hexOr(value)} onChange={(e) => setValue(entry, v.key, e.target.value)} />
          <input type="text" value={value} onChange={(e) => setValue(entry, v.key, e.target.value)} aria-label={tr("ui.colourCode", { label: v.label })} />
        </div>
      );
    }
    if (v.type === "select" && v.options) {
      return (
        <select id={id} className="st-sel" value={value} onChange={(e) => setValue(entry, v.key, e.target.value)}>
          {v.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    }
    if (v.type === "toggle") {
      const on = value === "1" || value === "true";
      return (
        <label className="st-bg__toggle">
          <input id={id} type="checkbox" checked={on} onChange={(e) => setValue(entry, v.key, e.target.checked ? "1" : "0")} />
          <span>{on ? tr("ui.on2") : tr("ui.off")}</span>
        </label>
      );
    }
    if (v.type === "number") {
      return <input id={id} type="number" step="0.1" min="0" value={value} onChange={(e) => setValue(entry, v.key, e.target.value)} />;
    }
    if (v.type === "image") {
      return (
        <div className="st-bg__image">
          {value && <img src={value} alt="" />}
          <label className="studio-btn">
            {tr("ui.choosePicture")}
            <input type="file" accept="image/*" hidden onChange={(e) => { pickImage(entry, v.key, e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {value && <button type="button" className="studio-btn" onClick={() => setValue(entry, v.key, "")}>{tr("ui.remove")}</button>}
        </div>
      );
    }
    if (v.multiline) {
      return <textarea id={id} rows={3} value={value} placeholder={v.placeholder} maxLength={v.maxLength} onChange={(e) => setValue(entry, v.key, e.target.value)} />;
    }
    return <input id={id} type="text" value={value} placeholder={v.placeholder} maxLength={v.maxLength} onChange={(e) => setValue(entry, v.key, e.target.value)} />;
  };

  const groups = useMemo(() => {
    if (!editing) return [] as Array<[string, LTVariable[]]>;
    const map = new Map<string, LTVariable[]>();
    for (const v of editable(editing.theme)) {
      const g = v.group || i18n.t("ui.content");
      map.set(g, [...(map.get(g) ?? []), v]);
    }
    return [...map.entries()];
  }, [editing]);

  const editValues = editing ? valuesFor(editing) : {};
  // Studio Graphics tab: the graphic being edited is drawn over Preview, and Show overlay lives there.
  const { onDraft, showRef } = props;
  const draftKey = editing ? JSON.stringify([editing.key, editValues]) : "";
  useEffect(() => {
    if (!onDraft) return undefined;
    onDraft(editing ? {
      html: buildThemePreviewHtml(asBroadcast(editing.theme), { customVariables: editValues, backdrop: "transparent" }),
      sandbox: obsPreviewSandbox(asBroadcast(editing.theme)),
    } : null);
    return () => onDraft(null);
  }, [draftKey, onDraft]);
  if (showRef) showRef.current = editing ? () => project(editing) : null;

  const openPreview = (key: string) => { setPreviewKey(key); setPlayKey((k) => k + 1); };

  const placeEditor = (node: ReactNode) => (props.editorHost ? createPortal(node, props.editorHost) : node);

  return (
    <div className="st-bg">
      <div className="st-bg__bar">
        <div className="st-searchbox st-bg__search">
          <Search size={13} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("ui.searchGraphics")} aria-label={tr("ui.searchGraphics")} />
          {query && <button type="button" onClick={() => setQuery("")} aria-label={tr("ui.clearSearch")}><X size={12} /></button>}
        </div>
        <div className="st-bg__scope" role="tablist" aria-label={tr("ui.whichGraphics")}>
          <button type="button" role="tab" aria-selected={mode === "all"} className={mode === "all" ? "is-on" : ""} onClick={() => setMode("all")}>{tr("ui.all")}</button>
          <button type="button" role="tab" aria-selected={mode === "mine"} className={mode === "mine" ? "is-on" : ""} onClick={() => setMode("mine")}>
            {tr("ui.myGraphics2")} <span className="st-count">{entries.filter((e) => e.category === "mine").length}</span>
          </button>
        </div>
        {mode === "all" && <select className="st-sel st-bg__cat" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={tr("ui.kindOfGraphic")}>
          {tabs.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>}
        {note && <span className="st-bg__note" role="status">{note}</span>}
        {live && (
          <div className="st-bg__live" role="status">
            <span className="st-bg__dot" />
            <span className="st-bg__livename">{tr("ui.onScreen2")} <strong>{live.name}</strong></span>
            <button type="button" className="st-bg__closebtn" onClick={onClose} title={tr("ui.playTheOutAnimationAndTakeIt")}>
              <Square size={12} /> {tr("ui.close")}
            </button>
          </div>
        )}
      </div>

      <div className={`st-bg__body${editing ? " is-split" : ""}`}>
        <div className="st-bg__grid">
          {visible.length === 0 && <div className="st-empty">{mode === "mine" ? tr("ui.nothingSavedYetOpenAnyGraphicEdit") : entries.length === 0 ? tr("ui.noGraphicsLoadedYet") : tr("ui.noGraphicMatches")}</div>}
          {visible.map((entry) => {
            const a = getGraphicAvailability(entry.theme.id);
            const isLive = live?.id === entry.key;
            return (
              <div key={entry.key} className={`st-bg__card${isLive ? " is-live" : ""}${editKey === entry.key ? " is-editing" : ""}${a.usable ? "" : " is-locked"}`}>
                <button type="button" className="st-bg__thumb" onClick={() => (props.onDraft ? setEditKey(entry.key) : openPreview(entry.key))} disabled={!a.usable} aria-label={tr("ui.preview2", { name: entry.name })}>
                  <LazyPreviewFrame
                    title={entry.name}
                    cacheKey={JSON.stringify([entry.key, version, entry.preset])}
                    sandbox={obsPreviewSandbox(asBroadcast(entry.theme))}
                    buildHtml={() => buildThemePreviewHtml(asBroadcast(entry.theme), { hover: true, customVariables: entry.preset })}
                  />
                </button>
                <div className="st-bg__meta">
                  <strong title={entry.name}>{entry.name}</strong>
                  <span>{a.usable ? (GRAPHIC_CATEGORY_TABS.find((c) => c.key === entry.category)?.label ?? tr("ui.others")) : a.reason === "paused" ? tr("ui.paused") : tr("ui.locked")}</span>
                </div>
                <div className="st-bg__acts">
                  <button type="button" className="st-project" disabled={!a.usable} onClick={() => project(entry)} title={tr("ui.projectShowItOnTheScreenNow")} aria-label={tr("ui.project2", { name: entry.name })}><Send size={13} /> <span className="st-qrow__lbl">{tr("ui.project")}</span></button>
                  <button type="button" className={`st-chip${editKey === entry.key ? " is-on" : ""}`} disabled={!a.usable} onClick={() => setEditKey(editKey === entry.key ? null : entry.key)} title={tr("ui.editTheWordsColoursPositionAndTime")} aria-label={tr("ui.edit2", { name: entry.name })}><Pencil size={13} /> <span className="st-qrow__lbl">{tr("ui.edit3")}</span></button>
                  <button type="button" className="st-chip st-bg__more" aria-label={tr("ui.more")} title={tr("ui.more")} aria-expanded={menuKey === entry.key} onClick={() => setMenuKey(menuKey === entry.key ? null : entry.key)}><MoreHorizontal size={15} /></button>
                  {menuKey === entry.key && (
                    <div className="st-bg__menu" role="menu">
                      <button type="button" role="menuitem" disabled={!a.usable} onClick={() => { setMenuKey(null); openPreview(entry.key); }}><Eye size={13} /> {tr("ui.preview")}</button>
                      <button type="button" role="menuitem" disabled={!a.usable} onClick={() => { setMenuKey(null); setEditKey(entry.key); }}><Pencil size={13} /> {tr("ui.positionAndTime")}</button>
                      {isSaved(entry) && (
                        <button type="button" role="menuitem" className="is-danger" onClick={() => remove(entry)}>
                          <Trash2 size={13} /> {confirmDelete === entry.key ? tr("ui.clickAgainToDelete") : i18n.t("ui.delete4")}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {editing && placeEditor(
          <aside className="st-bg__edit" aria-label={tr("ui.edit2", { name: editing.name })}>
            <header className="st-bg__edithead">
              <input
                className="st-bg__name"
                value={nameFor(editing)}
                onChange={(e) => setNames((all) => ({ ...all, [editing.key]: e.target.value }))}
                aria-label={tr("ui.nameOfThisGraphic")}
                title={tr("ui.theNameItIsSavedUnderIn")}
              />
              <button type="button" className="st-iconbtn" onClick={() => requestClose(editing)} aria-label={tr("ui.closeTheEditor")} title={tr("ui.closeTheEditor")}><X size={16} /></button>
            </header>
            <div className="st-bg__form">
              {groups.map(([name, vars]) => (
                <fieldset key={name} className="st-bg__group">
                  <legend>{name}</legend>
                  {vars.map((v) => (
                    <label key={v.key} className="st-bg__field" htmlFor={`bg-${v.key}`}>
                      <span>{v.label}</span>
                      {field(editing, editValues, v)}
                    </label>
                  ))}
                </fieldset>
              ))}
              <fieldset className="st-bg__group">
                <legend>{tr("ui.onScreen")}</legend>
                {isFullScreenGraphic(editing.theme) ? (
                  <p className="st-bg__fullnote">{tr("ui.thisGraphicFillsTheWholeScreenSo")}</p>
                ) : (
                  <>
                    <label className="st-bg__field">
                      <span>{tr("ui.position")}</span>
                      <select className="st-sel" value={show.position} onChange={(e) => setShowOpt({ position: e.target.value })} aria-label={tr("ui.positionOnTheScreen")}>
                        {POSITIONS().map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </label>
                    <label className="st-bg__field">
                      <span>{tr("ui.size2")} {show.size}%</span>
                      <input type="range" min={40} max={160} step={5} value={show.size} onChange={(e) => setShowOpt({ size: Number(e.target.value) })} />
                    </label>
                  </>
                )}
                <label className="st-bg__field">
                  <span>{tr("ui.staysFor")}</span>
                  <select className="st-sel" value={show.duration} onChange={(e) => setShowOpt({ duration: e.target.value })}>
                    {DURATIONS().map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </label>
              </fieldset>
            </div>
            <footer className="st-bg__editfoot">
              <div className="st-bg__editmore">
                <button
                  type="button"
                  className="studio-btn st-bg__more"
                  aria-label={tr("ui.moreSaveToMyGraphicsReset")}
                  title={tr("ui.more")}
                  aria-expanded={menuKey === `edit:${editing.key}`}
                  onClick={() => setMenuKey(menuKey === `edit:${editing.key}` ? null : `edit:${editing.key}`)}
                >
                  <MoreHorizontal size={16} />
                </button>
                {menuKey === `edit:${editing.key}` && (
                  <div className="st-bg__menu" role="menu">
                    <button type="button" role="menuitem" onClick={() => { setMenuKey(null); openPreview(editing.key); }}>
                      <Eye size={13} /> {tr("ui.preview")}
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setMenuKey(null); save(editing); }}>
                      <Bookmark size={13} /> {isSaved(editing) ? tr("ui.saveChanges") : tr("ui.saveToMyGraphics")}
                    </button>
                    <button type="button" role="menuitem" disabled={!isDirty(editing)} onClick={() => { setMenuKey(null); forget(editing); }}>
                      <RotateCcw size={13} /> {tr("ui.resetToOriginal")}
                    </button>
                    {isSaved(editing) && (
                      <button type="button" role="menuitem" className="is-danger" onClick={() => remove(editing)}>
                        <Trash2 size={13} /> {confirmDelete === editing.key ? tr("ui.clickAgainToDelete") : i18n.t("ui.delete4")}
                      </button>
                    )}
                  </div>
                )}
              </div>
              {live?.id === editing.key && (
                <button type="button" className="studio-btn st-bg__out" onClick={onClose} title={tr("ui.playTheOutAnimationAndTakeIt")} aria-label={tr("ui.closeTheGraphicOnTheScreen")}>
                  <Square size={12} /> <span className="st-bg__lbl">{tr("ui.close")}</span>
                </button>
              )}
              <button
                type="button"
                className="studio-btn studio-btn--primary st-bg__go"
                onClick={() => project(editing)}
                title={live?.id === editing.key ? tr("ui.projectAgain") : tr("ui.projectShowItOnTheScreenNow")}
                aria-label={live?.id === editing.key ? tr("ui.projectAgain") : tr("ui.project")}
              >
                <Send size={14} /> <span className="st-bg__lbl">{live?.id === editing.key ? tr("ui.projectAgain") : tr("ui.project")}</span>
              </button>
            </footer>
            {confirmClose && (
              <div className="st-bg__confirm" role="alertdialog" aria-label={tr("ui.closeTheEditor2")}>
                <div className="st-bg__confirmbox">
                  <strong>{tr("ui.closeTheEditor2")}</strong>
                  <p>{tr("ui.youChangedThisGraphicAndHaveNot")}</p>
                  <div className="st-bg__confirmbtns">
                    <button type="button" className="studio-btn studio-btn--primary" onClick={() => saveAndClose(editing)}>
                      <Bookmark size={14} /> {isSaved(editing) ? tr("ui.saveChangesAndClose") : tr("ui.saveToMyGraphicsAndClose")}
                    </button>
                    <button type="button" className="studio-btn" onClick={() => discardAndClose(editing)}>{tr("ui.closeWithoutSaving")}</button>
                    <button type="button" className="studio-btn" onClick={() => setConfirmClose(false)}>{tr("ui.keepEditing")}</button>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {!editing && <StudioTip tips={GRAPHICS_TIPS()} />}

      {previewing && createPortal(
        <StudioModal title={previewing.name} wide onClose={() => setPreviewKey(null)}>
          <div className="st-bg__modal">
            <div className="st-bg__stage">
              {previewHtml ? (
                <iframe
                  key={`${previewing.key}-${playKey}-${loop ? 1 : 0}`}
                  ref={frameRef}
                  title={tr("ui.preview3", { name: previewing.name })}
                  sandbox={obsPreviewSandbox(asBroadcast(previewing.theme))}
                  srcDoc={previewHtml}
                />
              ) : (
                <div className="st-empty"><Loader2 size={16} className="st-spin" /> {tr("ui.preparingThePreview")}</div>
              )}
            </div>
            <div className="st-bg__ctrl">
              <button type="button" className="studio-btn" onClick={() => post("mce-kx-in")}><Play size={14} /> {tr("ui.playIn")}</button>
              <button type="button" className="studio-btn" onClick={() => post("mce-kx-out")}><Pause size={14} /> {tr("ui.playOut")}</button>
              <button type="button" className="studio-btn" onClick={() => setPlayKey((k) => k + 1)}><RotateCcw size={14} /> {tr("ui.replay")}</button>
              <label className="st-bg__loop"><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> <Repeat size={13} /> {tr("ui.loop")}</label>
            </div>
            <div className="st-bg__foot">
              <button type="button" className="studio-btn" onClick={() => { setEditKey(previewing.key); setPreviewKey(null); }}><Pencil size={14} /> {tr("ui.edit3")}</button>
              <button type="button" className="studio-btn studio-btn--primary" onClick={() => { project(previewing); setPreviewKey(null); }}>
                <Send size={14} /> {tr("ui.projectToTheScreen")}
              </button>
            </div>
          </div>
        </StudioModal>,
        // The drawer clips fixed-position children, so the window is drawn at the Studio's root (which carries its colours).
        document.querySelector<HTMLElement>(".st") ?? document.body,
      )}
    </div>
  );
}

/**
 * The Studio redraws on every verse click, and this list holds over a hundred graphics.
 * It only redraws when its own props change, so keep those stable where it is used.
 */
export default memo(BroadcastGraphicsDrawer);
