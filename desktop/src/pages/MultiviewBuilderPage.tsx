/**
 * MultiviewBuilderPage.tsx — the Multi-View editor: graphics, cameras, text, shapes and dynamic fields.
 *
 * Everything heavy (importing, placing, sizing) happens here in the main app; the Dock only uses
 * the finished screens. It opens from MultiviewHomePage with ?screen=<id> or ?template=<id>.
 * Its panels are in src/multiview/editor, and what a screen is made of in src/multiview/screens.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { obsService } from "../services/obsService";
import { uploadFileToDock } from "../dock/dockUploadService";
import { useAuth } from "../contexts/AuthContext";
import type { MediaItem } from "../library/libraryTypes";
import AnimationPanel from "../multiview/editor/AnimationPanel";
import { PartsBar, TimelineBar, VideoBar } from "../multiview/editor/Bars";
import Canvas from "../multiview/editor/Canvas";
import ContextMenu from "../multiview/editor/ContextMenu";
import { Segmented } from "../multiview/editor/controls";
import Dialogs, { type Dialog } from "../multiview/editor/Dialogs";
import FieldForm from "../multiview/editor/FieldForm";
import HistoryPanel, { versionTime } from "../multiview/editor/HistoryPanel";
import { ArrowLeft, CheckCircle, ChevronRight, History, Info, Layers, Lock, Pencil, Play, Redo2, Save, Undo2 } from "../multiview/editor/icons";
import LayersPanel from "../multiview/editor/LayersPanel";
import { PreviewStage, startWords, TestContent } from "../multiview/editor/LivePreview";
import PropertiesPanel, { shapeOptions } from "../multiview/editor/PropertiesPanel";
import { isLive, sceneFor, sendToObs } from "../multiview/editor/sendToObs";
import SidePanel, { type AddPanel } from "../multiview/editor/SidePanel";
import Toolbar from "../multiview/editor/Toolbar";
import type { EditorTools } from "../multiview/editor/tools";
import { useDesign } from "../multiview/editor/useDesign";
import { chooseFile, useMediaImport } from "../multiview/editor/useMediaImport";
import { useObsSources } from "../multiview/editor/useObsSources";
import { useTimeline, useVideo } from "../multiview/editor/usePlayback";
import { churchLogoUrl } from "../multiview/screens/churchLogo";
import type { LiveWords } from "../multiview/screens/livePacket";
import { mediaBoxUrl } from "../multiview/screens/mediaUrl";
import { customFieldId, loadCustomFields, saveCustomFields, templateFields, type CustomField } from "../multiview/screens/screenFields";
import { addVersion, loadHistory, saveHistory, type ScreenVersion, type VersionKind } from "../multiview/screens/screenHistory";
import {
  arrangeLayers, canPasteStyle, copyStyle, duplicateLayers, groupLayers, groupOf, pasteStyle, removeLayers, ungroup, type CopiedStyle,
} from "../multiview/screens/screenLayers";
import { readMaskPicture } from "../multiview/screens/screenMask";
import {
  addItem, fieldInfo, fieldItem, keepOnScreen, loadScreens, moveBox, newId, planCanBuild, planHasScreen, saveScreens, screenPlan, startingItems, STARTING_LAYOUTS, textItem, upsertScreen,
  type Box, type FieldId, type MultiviewScreen, type NewItem, type PanelShape, type ScreenDesign, type ScreenGroup, type ScreenItem,
} from "../multiview/screens/screenModel";
import { boundsOf } from "../multiview/screens/screenShapes";
import { DEFAULT_SNAP, type SnapSettings } from "../multiview/screens/screenSnap";
import { lyricParts, splitsLyrics } from "../multiview/screens/screenWords";
import { getEffectivePlan } from "../services/licenseService";
import "./MultiviewBuilderPage.css";
import WatchTutorialButton from "../components/WatchTutorialButton";

const PLAN_LABEL = { basic: "Basic", growth: "Growth" };
const HOME = "/multiview";
const AUTOSAVE_MS = 2000;
const SNAP_KEY = "mce-multiview-snap-v1";
type Tab = "properties" | "animation" | "layers" | "history";

/** Esther 8:9, the longest verse in the Bible. */
const LONG_VERSE = "Then were the king's scribes called at that time in the third month, that is, the month Sivan, on the three and twentieth day thereof; and it was written according to all that Mordecai commanded unto the Jews, and to the lieutenants, and the deputies and rulers of the provinces which are from India unto Ethiopia, an hundred twenty and seven provinces, unto every province according to the writing thereof, and unto every people after their language, and to the Jews according to their writing, and according to their language.";

function readSnap(): SnapSettings {
  try { return { ...DEFAULT_SNAP, ...JSON.parse(localStorage.getItem(SNAP_KEY) ?? "{}") as Partial<SnapSettings> }; } catch { return DEFAULT_SNAP; }
}

/** Width divided by height, so the picture can be placed without cutting it. */
function readRatio(url: string, kind: "image" | "video"): Promise<number | undefined> {
  return new Promise((resolve) => {
    const done = (width: number, height: number) => resolve(width > 0 && height > 0 ? width / height : undefined);
    if (kind === "image") {
      const image = new Image();
      image.onload = () => done(image.naturalWidth, image.naturalHeight);
      image.onerror = () => resolve(undefined);
      image.src = url;
      return;
    }
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => done(video.videoWidth, video.videoHeight);
    video.onerror = () => resolve(undefined);
    video.src = url;
  });
}

const SHAPE_BOXES: Partial<Record<PanelShape, Box>> = {
  line: { x: 560, y: 536, width: 800, height: 8 }, rect: { x: 560, y: 415, width: 800, height: 250 }, swoosh: { x: 0, y: 0, width: 640, height: 340 }, torn: { x: 0, y: 680, width: 1920, height: 400 },
  slant: { x: 560, y: 470, width: 800, height: 140 }, ribbon: { x: 1060, y: 0, width: 860, height: 250 },
};

const stored = (media: MediaItem) => ({ mediaId: media.id, url: media.url, diskFileName: media.diskFileName, filePath: media.filePath });

export default function MultiviewBuilderPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Only what the page was opened with counts.
  const [opened] = useState(() => ({ screen: params.get("screen"), template: params.get("template") }));
  const { user } = useAuth();
  const plan = getEffectivePlan(user);

  const [screen, setScreen] = useState<{ id: string; name: string; obsScene?: string } | null>(null);
  const [edits, setEdits] = useState(0);
  const [savedEdits, setSavedEdits] = useState(0);
  const [isSaved, setIsSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [versions, setVersions] = useState<ScreenVersion[]>([]);
  const [viewing, setViewing] = useState<ScreenVersion | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inGroup, setInGroup] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("properties");
  const [side, setSide] = useState<AddPanel | null>(null);
  const [names, setNames] = useState(false);
  const [wide, setWide] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [longVerse, setLongVerse] = useState(false);
  const [lyricPart, setLyricPart] = useState(0);
  const [snap, setSnapState] = useState(readSnap);
  const [style, setStyle] = useState<CopiedStyle | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [custom, setCustom] = useState<CustomField[]>([]);
  const [fieldForm, setFieldForm] = useState<{ field?: CustomField } | null>(null);
  const [words, setWords] = useState<LiveWords | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState("");
  const [templates] = useState(() => STARTING_LAYOUTS.filter((layout) => layout.id !== "empty").map((layout) => ({ ...layout, items: startingItems(layout.id, churchLogoUrl()) })));
  const rootRef = useRef<HTMLDivElement>(null);
  /** Fields a template brought that are not in the saved list yet. */
  const brought = useRef<CustomField[]>([]);

  const onEdit = useCallback(() => setEdits((count) => count + 1), []);
  const editor = useDesign(onEdit);
  const { design, change, patch: patchItems } = editor;
  const { items } = design;
  const dirty = edits !== savedEdits;
  const fromBlank = !opened.screen && opened.template === "empty";
  const planOk = planHasScreen(plan, items) && (!fromBlank || planCanBuild(plan));
  const neededPlan = fromBlank ? "growth" : screenPlan(items);
  const sources = useObsSources(items);

  const fail = useCallback((text: string) => setDialog({ kind: "error", text }), []);
  const mediaProblem = useCallback((problem: "failed" | "images" | "videos") => {
    setDialog(problem === "failed" ? { kind: "error", text: t("multiviewBuilder.importFailed", "This file could not be imported. Try another picture or video.") } : { kind: "limit", what: problem });
  }, [t]);
  const { library, importing, bring } = useMediaImport(mediaProblem);

  // ── Opening ──

  useEffect(() => {
    let gone = false;
    void (async () => {
      const [saved, fields] = await Promise.all([loadScreens(), loadCustomFields().catch(() => [])]);
      if (gone) return;
      setCustom(fields);
      const found = saved.find((entry) => entry.id === opened.screen);
      const layout = STARTING_LAYOUTS.find((entry) => entry.id === opened.template);
      if (found) {
        editor.open({ items: found.items, groups: found.groups ?? [] });
        setScreen({ id: found.id, name: found.name, obsScene: found.obsScene });
        setIsSaved(true);
        const history = await loadHistory(found.id);
        // A screen made before versions were kept starts its history as it is now.
        if (!gone) setVersions(history.length ? history : [{ at: found.updatedAt || new Date().toISOString(), kind: "saved", name: found.name, items: found.items, groups: found.groups }]);
      } else if (layout) {
        const starting = startingItems(layout.id, churchLogoUrl());
        editor.open({ items: starting, groups: [] });
        brought.current = templateFields(starting, fields);
        setCustom([...fields, ...brought.current]);
        setScreen({ id: newId(), name: layout.id === "empty" ? t("multiviewBuilder.newName", "New screen") : t(`multiviewBuilder.layout.${layout.id}`, layout.label) });
      } else navigate(HOME, { replace: true });
    })();
    return () => { gone = true; };
    // Runs once: a later language change must not replace what is being edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Saving ──

  const versionsRef = useRef(versions);
  versionsRef.current = versions;
  const note = useCallback((id: string, name: string, kind: VersionKind, from: ScreenDesign) => {
    const next = addVersion(versionsRef.current, { at: new Date().toISOString(), kind, name, items: from.items, groups: from.groups });
    if (next === versionsRef.current) return;
    versionsRef.current = next;
    setVersions(next);
    void saveHistory(id, next).catch((error) => console.warn("[MultiviewEditor] history was not kept:", error));
  }, []);

  const latest = useRef({ screen, edits, dirty, planOk });
  latest.current = { screen, edits, dirty, planOk };
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const save = useCallback((kind: "saved" | "auto"): Promise<boolean> => {
    const run = async () => {
      const { screen: now, edits: count } = latest.current;
      if (!now) return false;
      const from = editor.ref.current;
      const name = now.name.trim() || t("multiviewBuilder.untitled", "My screen");
      setSaving(true);
      try {
        // The list is read again each time: another window may have changed a different screen.
        const next: MultiviewScreen = { id: now.id, name, items: from.items, ...(from.groups?.length ? { groups: from.groups } : {}), ...(now.obsScene ? { obsScene: now.obsScene } : {}), updatedAt: new Date().toISOString() };
        await saveScreens(upsertScreen(await loadScreens(), next));
        // A template's own fields join the church's list once the screen is kept.
        if (brought.current.length) {
          const fields = await loadCustomFields();
          const added = templateFields(from.items, fields).filter((field) => brought.current.some((entry) => entry.id === field.id));
          if (added.length) await saveCustomFields([...fields, ...added]);
          brought.current = [];
        }
        setSavedEdits(count);
        setIsSaved(true);
        setSaveFailed(false);
        setFresh(true);
        note(now.id, name, kind, from);
        return true;
      } catch (error) {
        console.warn("[MultiviewEditor] save failed:", error);
        setSaveFailed(true);
        if (kind === "saved") fail(t("multiviewBuilder.saveFailed", "Your screen was not saved. Please try again."));
        return false;
      } finally {
        setSaving(false);
      }
    };
    const result = queue.current.then(run, run);
    queue.current = result;
    return result;
  }, [editor.ref, fail, note, t]);

  const saveNow = useCallback(async () => {
    if (!latest.current.planOk) { setDialog({ kind: "plan" }); return false; }
    return save("saved");
  }, [save]);

  useEffect(() => {
    if (!dirty || !planOk || !screen) return;
    const timer = setTimeout(() => void save("auto"), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [dirty, edits, planOk, save, screen]);

  useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => setFresh(false), 60_000);
    return () => clearTimeout(timer);
  }, [fresh, savedEdits]);

  // Leaving any other way, such as from a menu, keeps the last changes too.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => () => { if (latest.current.dirty && latest.current.planOk) void saveRef.current("auto"); }, []);

  const leave = useCallback(async () => {
    const go = () => navigate(HOME);
    if (!dirty) { go(); return; }
    if (planOk && await save("auto")) { go(); return; }
    setDialog({ kind: "unsaved", go: () => { latest.current.dirty = false; setSavedEdits(latest.current.edits); setTimeout(go); } });
  }, [dirty, navigate, planOk, save]);

  // ── What is selected ──

  const ids = useMemo(() => selectedIds.filter((id) => items.some((item) => item.id === id)), [items, selectedIds]);
  const selected = useMemo(() => items.filter((item) => ids.includes(item.id)), [ids, items]);
  const item = selected.length === 1 ? selected[0] : undefined;
  const group = groupOf(design, ids);
  const select = useCallback((next: string[]) => {
    setSelectedIds(next);
    setCropping(false);
    setFieldForm(null);
  }, []);
  const groupLocked = Boolean(item?.groupId && design.groups?.find((entry) => entry.id === item.groupId)?.locked);
  const locked = selected.length > 0 && (group ? Boolean(group.locked) || selected.every((entry) => entry.locked) : groupLocked || selected.every((entry) => entry.locked));
  const hidden = selected.length > 0 && (group ? Boolean(group.hidden) : selected.every((entry) => entry.hidden));

  const patchGroup = useCallback((values: Partial<ScreenGroup>) => {
    if (group) change({ ...editor.ref.current, groups: (editor.ref.current.groups ?? []).map((entry) => (entry.id === group.id ? { ...entry, ...values } : entry)) }, `group:${Object.keys(values).join()}`);
  }, [change, editor.ref, group]);

  const add = useCallback((next: NewItem) => {
    const added = addItem(editor.ref.current.items, next);
    change({ ...editor.ref.current, items: added.items });
    select([added.id]);
    setInGroup(null);
    setTab((current) => (current === "history" ? "properties" : current));
  }, [change, editor.ref, select]);

  const placeMedia = useCallback(async (media: MediaItem) => {
    if (media.type === "audio") return;
    const url = mediaBoxUrl(media);
    const ratio = media.width && media.height ? media.width / media.height : await readRatio(url, media.type);
    const shape = ratio ?? 16 / 9;
    const width = Math.min(1920, Math.round(700 * shape)), height = Math.round(width / shape);
    add({ kind: media.type, label: media.name, ...stored(media), ratio, fit: "cover", ...keepOnScreen({ x: (1920 - width) / 2, y: (1080 - height) / 2, width, height }) });
  }, [add]);

  const swapMedia = useCallback(async (id: string, media: MediaItem) => {
    if (media.type === "audio") return;
    const ratio = media.width && media.height ? media.width / media.height : await readRatio(mediaBoxUrl(media), media.type);
    patchItems([id], { kind: media.type, label: media.name, ...stored(media), ratio, zoom: 1, focalX: 0.5, focalY: 0.5 } as Partial<ScreenItem>);
  }, [patchItems]);

  const uploadMask = useCallback(async (id: string) => {
    const file = await chooseFile("image/*");
    if (!file) return;
    try {
      const { item: media, error } = await uploadFileToDock(await readMaskPicture(file));
      if (error || !media) throw new Error(error || "upload");
      patchItems([id], { maskImage: stored(media) } as Partial<ScreenItem>);
    } catch (error) {
      console.warn("[MultiviewEditor] mask failed:", error);
      fail(t("multiviewBuilder.maskFailed", "This picture could not be used as a mask. Try a PNG with a see-through background."));
    }
  }, [fail, patchItems, t]);

  // ── Playing ──

  const isVideo = item?.kind === "video" ? item : undefined;
  const video = useVideo(rootRef, isVideo?.id, isVideo?.volume ?? 100, isVideo?.url ?? "");
  const timeline = useTimeline(rootRef, design);

  const pickCamera = (id: string, scene: string) => {
    patchItems([id], { scene } as Partial<ScreenItem>);
    setSent("");
    void send({ only: true });
  };

  const tools: EditorTools = {
    editor, ids, selected, item, group, locked, hidden, select,
    patch: (values) => patchItems(ids, values),
    patchGroup,
    arrange: (to) => change(arrangeLayers(editor.ref.current, ids, to)),
    duplicate: () => {
      const copied = duplicateLayers(editor.ref.current, ids, (name) => t("multiviewHome.copyName", { defaultValue: "{{name}} copy", name, interpolation: { escapeValue: false } }));
      change(copied.design);
      select(copied.ids);
    },
    remove: () => { change(removeLayers(editor.ref.current, ids)); select([]); },
    toggleLock: () => {
      const owner = group ?? (groupLocked ? design.groups?.find((entry) => entry.id === item?.groupId) : undefined);
      if (!owner) { patchItems(ids, { locked: !locked }); return; }
      const { items: all, groups = [] } = editor.ref.current;
      change({
        items: locked ? all.map((entry) => (ids.includes(entry.id) ? { ...entry, locked: undefined } as ScreenItem : entry)) : all,
        groups: groups.map((entry) => (entry.id === owner.id ? { ...entry, locked: !locked } : entry)),
      });
    },
    toggleHide: () => (group ? patchGroup({ hidden: !hidden }) : patchItems(ids, { hidden: !hidden })),
    makeGroup: () => {
      const made = groupLayers(editor.ref.current, ids, t("multiviewBuilder.groupName", { defaultValue: "Group {{number}}", number: (design.groups?.length ?? 0) + 1 }));
      if (made) { change(made.design); setInGroup(null); }
    },
    breakGroup: () => { if (group) change(ungroup(editor.ref.current, group.id)); },
    copyStyle: () => { if (item) setStyle(copyStyle(item)); },
    pasteStyle: () => { if (style) change({ ...editor.ref.current, items: editor.ref.current.items.map((entry) => (ids.includes(entry.id) ? pasteStyle(style, entry) : entry)) }); },
    canPaste: selected.some((entry) => canPasteStyle(style, entry)),
    cropping, setCropping,
    replaceMedia: () => { if (item) setDialog({ kind: "pick", pick: (media) => void swapMedia(item.id, media) }); },
    chooseFallback: () => { if (item) setDialog({ kind: "pick", only: "image", pick: (media) => patchItems([item.id], { fallback: stored(media) } as Partial<ScreenItem>) }); },
    uploadMask: () => { if (item) void uploadMask(item.id); },
    media: item && (item.kind === "image" || item.kind === "video") ? library.find((media) => media.id === item.mediaId) : undefined,
    custom, scenes: sources.scenes, inputs: sources.inputs, connected: sources.connected,
    pickCamera,
    obs: {
      loading: sources.loading, load: () => void sources.load().then((ok) => { if (!ok) fail(t("multiviewBuilder.obsNoAnswer", "OBS did not answer. Open OBS, then try again.")); }),
      inObs: Boolean(screen?.obsScene && sources.all.includes(screen.obsScene)), sending, sent, send: () => void send(),
    },
    snap,
    setSnap: (next) => { setSnapState(next); try { localStorage.setItem(SNAP_KEY, JSON.stringify(next)); } catch { /* Only for next time. */ } },
    longVerse, setLongVerse,
    animate: (which) => timeline.show(which),
  };
  const toolsRef = useRef(tools);
  toolsRef.current = tools;

  // ── Keyboard ──

  const editing = !words && !viewing && !dialog && !menu;
  useEffect(() => {
    if (!editing) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const now = toolsRef.current;
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (command && key === "s") { event.preventDefault(); void saveNow(); return; }
      if (target?.closest("input:not([type='range']):not([type='checkbox']), select, textarea, [contenteditable]")) return;
      const run = (action: () => void) => { event.preventDefault(); action(); };
      if (command && key === "z") { run(event.shiftKey ? editor.redo : editor.undo); return; }
      if (command && key === "y") { run(editor.redo); return; }
      if (command && key === "a") { run(() => select(editor.ref.current.items.filter((entry) => !entry.hidden).map((entry) => entry.id))); return; }
      if (!now.ids.length) return;
      if (event.key === "Escape") { if (now.cropping) setCropping(false); else { select([]); setInGroup(null); } return; }
      if (command) {
        const close = event.code === "BracketRight", back = event.code === "BracketLeft";
        if (close || back) run(() => now.arrange(close ? (event.shiftKey ? "front" : "forward") : event.shiftKey ? "back" : "backward"));
        else if (key === "d") run(now.duplicate);
        else if (key === "l") run(now.toggleLock);
        else if (key === "h") run(now.toggleHide);
        else if (key === "g") run(event.shiftKey ? now.breakGroup : now.makeGroup);
        else if (key === "c" && event.shiftKey) run(now.copyStyle);
        else if (key === "v" && event.shiftKey) run(now.pasteStyle);
        return;
      }
      if (target?.closest("input[type='range']")) return;
      const step = event.shiftKey ? 50 : 10;
      const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      if (by && !now.locked) {
        run(() => {
          // Everything moves together, and stops together at the edge of the screen.
          const from = boundsOf(now.selected), to = moveBox(from, by[0], by[1]);
          const [dx, dy] = [to.x - from.x, to.y - from.y];
          const chosen = new Set(now.ids);
          change({ ...editor.ref.current, items: editor.ref.current.items.map((entry) => (chosen.has(entry.id) ? { ...entry, x: entry.x + dx, y: entry.y + dy } : entry)) }, "nudge");
        });
      } else if (event.key === "Delete" || event.key === "Backspace") run(now.remove);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [change, editing, editor.redo, editor.ref, editor.undo, saveNow, select]);

  // ── Custom fields ──

  const storeFields = async (next: CustomField[]) => {
    try {
      await saveCustomFields(next);
      brought.current = [];
      setCustom(next);
      return true;
    } catch {
      fail(t("multiviewBuilder.fieldFailed", "The field was not saved. Please try again."));
      return false;
    }
  };
  const addField = (field: FieldId) => {
    const own = custom.find((entry) => customFieldId(entry) === field);
    add(own ? fieldItem(field, undefined, { name: own.name, sample: own.sample || own.name, align: "center" }) : fieldItem(field));
  };
  const saveField = async (field: CustomField) => {
    const isNew = !custom.some((entry) => entry.id === field.id);
    if (!(await storeFields(isNew ? [...custom, field] : custom.map((entry) => (entry.id === field.id ? field : entry))))) return;
    setFieldForm(null);
    const id = customFieldId(field);
    if (isNew) { add(fieldItem(id, undefined, { name: field.name, sample: field.sample || field.name, align: "center" })); return; }
    const using = editor.ref.current.items.filter((entry) => entry.kind === "field" && entry.field === id).map((entry) => entry.id);
    if (using.length) patchItems(using, { name: field.name, sample: field.sample || field.name } as Partial<ScreenItem>);
  };

  // ── Live preview ──

  /** `only` updates the scene this screen already has in OBS, and leaves OBS Preview where it is. */
  const put = async ({ sure = false, only = false }: { sure?: boolean; only?: boolean }) => {
    const now = latest.current.screen;
    if (!now || (only && (!now.obsScene || !obsService.isConnected || !planOk))) return;
    if (!planOk) { setDialog({ kind: "plan" }); return; }
    setSending(true);
    setSent("");
    try {
      const sceneName = await sceneFor(now);
      if (only && sceneName !== now.obsScene) return;
      if (!sure && await isLive(sceneName)) { setDialog({ kind: "live", go: () => void send({ sure: true, only }) }); return; }
      const { items: layers, groups } = editor.ref.current;
      const next: MultiviewScreen = { ...now, items: layers, groups, obsScene: sceneName, updatedAt: "" };
      const { inPreview } = await sendToObs(next, sceneName, { words: words ?? undefined, stay: only });
      latest.current.screen = { ...now, obsScene: sceneName };
      setScreen(latest.current.screen);
      await save("auto");
      setSent(sure ? t("multiviewBuilder.sentLive", "Your live screen is updated.")
        : only ? t("multiviewBuilder.obsUpdated", { defaultValue: "“{{scene}}” is updated in OBS.", scene: sceneName, interpolation: { escapeValue: false } })
        : inPreview ? t("multiviewBuilder.sentPreview", { defaultValue: "“{{scene}}” is in OBS Preview. Your live output has not changed.", scene: sceneName, interpolation: { escapeValue: false } })
          : t("multiviewBuilder.sentScene", { defaultValue: "“{{scene}}” is ready in OBS. Choose it there when you want it live.", scene: sceneName, interpolation: { escapeValue: false } }));
    } catch (error) {
      console.warn("[MultiviewEditor] send failed:", error);
      fail(t("multiviewBuilder.sendFailed", "The screen did not reach OBS. Check that OBS is open, then try again."));
    } finally {
      setSending(false);
    }
  };
  // One after another, so the last camera chosen is the one OBS ends with.
  const putRef = useRef(put);
  putRef.current = put;
  const puts = useRef<Promise<void>>(Promise.resolve());
  const send = (how: { sure?: boolean; only?: boolean } = {}) => (puts.current = puts.current.then(() => putRef.current(how)));

  // ── Drawing ──

  const view: ScreenDesign = viewing ?? design;
  const shown = useMemo(() => (longVerse && !viewing
    ? { ...view, items: view.items.map((entry) => (entry.kind === "field" && entry.field === "bible-text" ? { ...entry, sample: LONG_VERSE } : entry)) } : view), [longVerse, view, viewing]);
  const lyrics = [item, ...items].find((entry) => entry?.kind === "field" && splitsLyrics(entry));
  const parts = lyrics?.kind === "field" ? lyricParts(lyrics.sample ?? fieldInfo(lyrics).sample, lyrics.maxLines).length : 1;
  const used = useMemo(() => new Set(items.flatMap((entry) => (entry.kind === "field" ? [entry.field as string] : []))), [items]);
  const status = saving ? t("multiviewBuilder.saving", "Saving…")
    : dirty || !isSaved ? t("multiviewBuilder.save", "Save screen")
      : fresh ? t("multiviewBuilder.savedNow", "Saved just now") : t("multiviewBuilder.saved", "Saved");
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "properties", label: t("multiviewBuilder.properties", "Properties") }, { id: "animation", label: t("multiviewBuilder.animation", "Animation") },
    { id: "layers", label: t("multiviewBuilder.layers", "Layers") }, { id: "history", label: t("multiviewBuilder.history", "History") },
  ];
  const openTab = (next: Tab) => { setTab(next); setFieldForm(null); if (next !== "history") setViewing(null); if (next !== "animation") timeline.stop(); };

  const above = viewing ? (
    <p className="mve-viewing"><Lock size={16} />{t("multiviewBuilder.viewing", { defaultValue: "Viewing {{time}} • Read only", time: versionTime(viewing.at, i18n.language) })}</p>
  ) : (
    <div className="mve-names">
      <Segmented label={t("multiviewBuilder.preview", "Preview")} value={names ? "names" : "sample"} onChange={(next) => setNames(next === "names")} options={[
        { id: "sample", label: t("multiviewBuilder.sample", "Sample text") }, { id: "names", label: t("multiviewBuilder.names", "Field names") },
      ]} />
    </div>
  );
  const below = viewing ? (
    <div className="mve-restore">
      <button type="button" className="app-btn" onClick={() => setViewing(null)}><Undo2 size={16} />{t("multiviewBuilder.backToCurrent", "Back to current")}</button>
      <button type="button" className="app-btn app-btn--primary" onClick={() => {
        if (screen) note(screen.id, screen.name, "before", design);
        change({ items: viewing.items, groups: viewing.groups ?? [] });
        setViewing(null);
        select([]);
      }}><History size={16} />{t("multiviewBuilder.restoreVersion", "Restore this version")}</button>
      <p><Info size={16} />{t("multiviewBuilder.restoreHelp", "Your current design will be kept in history.")}</p>
    </div>
  ) : tab === "animation" && timeline.any ? <TimelineBar timeline={timeline} />
    : isVideo ? <VideoBar video={video} />
      : parts > 1 ? <PartsBar part={Math.min(lyricPart, parts - 1)} parts={parts} onPart={setLyricPart} /> : null;

  return (
    <div className="mve" data-wide={(wide && !words) || undefined}>
      <header className="mve-top">
        <strong className="mve-top__brand">MakeChurchEazy</strong>
        <button type="button" className="mve-icon mve-icon--text" onClick={() => void leave()}><ArrowLeft size={18} /><span>{t("common.back", "Back")}</span></button>
        <span className="mve-top__crumb">
          <Layers size={24} /><b>{t("multiviewBuilder.title", "Multi-View")}</b><ChevronRight size={16} />
          {renaming ? (
            <input
              autoFocus type="text" maxLength={60} aria-label={t("multiviewBuilder.name", "Screen name")} defaultValue={screen?.name}
              onFocus={(event) => event.target.select()}
              onBlur={(event) => { const name = event.target.value.trim(); setRenaming(false); if (screen && name && name !== screen.name) { setScreen({ ...screen, name }); onEdit(); } }}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") setRenaming(false); }}
            />
          ) : <button type="button" onClick={() => setRenaming(true)} title={t("multiviewBuilder.rename", "Rename")}><span>{screen?.name}</span><Pencil size={16} /></button>}
        </span>
        {!words && (
          <span className="mve-top__end">
            <WatchTutorialButton page="multiview-editor" size="tight" />
            {!planOk && <button type="button" className="mve-plan" onClick={() => setDialog({ kind: "plan" })}><Lock size={14} />{t("multiviewBuilder.needsPlan", { defaultValue: "Needs {{plan}}", plan: PLAN_LABEL[neededPlan] })}</button>}
            {saveFailed && dirty && <span className="mve-error" role="alert">{t("multiviewBuilder.notSaved", "Not saved")}</span>}
            <button type="button" className="mve-icon" disabled={!editor.canUndo || Boolean(viewing)} onClick={editor.undo} aria-label={t("multiviewBuilder.undo", "Undo")} title={t("multiviewBuilder.undo", "Undo")}><Undo2 size={20} /></button>
            <button type="button" className="mve-icon" disabled={!editor.canRedo || Boolean(viewing)} onClick={editor.redo} aria-label={t("multiviewBuilder.redo", "Redo")} title={t("multiviewBuilder.redo", "Redo")}><Redo2 size={20} /></button>
            <button type="button" className="app-btn" disabled={Boolean(viewing)} onClick={() => { timeline.stop(); setWords(startWords(design)); setSent(""); }}><Play size={16} />{t("multiviewBuilder.preview", "Preview")}</button>
            <button type="button" className="app-btn app-btn--primary" disabled={!screen || saving || Boolean(viewing)} onClick={() => void saveNow()}>{!dirty && isSaved ? <CheckCircle size={16} /> : <Save size={16} />}<span role="status">{status}</span></button>
          </span>
        )}
      </header>

      <div className="mve-body">
        <SidePanel
          open={side} onOpen={setSide} disabled={Boolean(viewing || words)} importing={importing} library={library} used={used} custom={custom} editingField={fieldForm?.field?.id}
          templates={templates.map((template) => ({ ...template, label: t(`multiviewBuilder.layout.${template.id}`, template.label) }))}
          onImport={() => void bring().then((media) => { if (media) void placeMedia(media); })}
          onMedia={(media) => void placeMedia(media)}
          onCamera={() => add({ kind: "camera", scene: "", x: 480, y: 270, width: 960, height: 540 })}
          onText={(kind) => add(kind === "countdown"
            ? textItem("", { x: 560, y: 410, width: 800, height: 260 }, { size: 200, font: "anton", weight: 400, lineHeight: 1.1, countdown: { mode: "length", minutes: 5, at: "09:00" } })
            : kind === "heading"
            ? textItem(t("multiviewBuilder.newHeading", "Your heading"), { x: 460, y: 460, width: 1000, height: 160 }, { size: 96, font: "montserrat", weight: 800 })
            : textItem(t("multiviewBuilder.newText", "Your text"), { x: 560, y: 480, width: 800, height: 120 }, { size: 44, font: "montserrat", weight: 500 }))}
          onShape={(shape: PanelShape) => add({
            kind: "panel", shape, label: shapeOptions(t).find((entry) => entry.id === shape)!.label, line: "#E8B657", lineSide: "none",
            fill: shape === "rect" || shape === "circle" || shape === "triangle" ? "#0E2238" : shape === "torn" ? "#F0E4D3" : "#F3C969", ...(shape === "torn" ? { paper: true } : {}),
            ...(SHAPE_BOXES[shape] ?? { x: 760, y: 340, width: 400, height: 400 }),
          })}
          onField={addField}
          onNewField={() => { setFieldForm({}); setTab("properties"); setViewing(null); }}
          onEditField={(field) => { setFieldForm({ field }); setTab("properties"); setViewing(null); }}
          onTemplate={(id) => {
            const layout = templates.find((template) => template.id === id);
            if (!layout || !screen) return;
            if (items.length) note(screen.id, screen.name, "before", design);
            const starting = startingItems(layout.id, churchLogoUrl());
            change({ items: starting, groups: [] });
            const more = templateFields(starting, custom);
            brought.current = [...brought.current, ...more];
            setCustom([...custom, ...more]);
            select([]);
          }}
        />

        {words ? (
          <>
            <PreviewStage design={design} words={words} shots={sources.shots} connected={sources.connected} sending={sending} sent={sent} onBack={() => setWords(null)} onSend={() => void send()} />
            <TestContent design={design} words={words} setWords={(next) => setWords((current) => (current ? next(current) : current))} scenes={sources.scenes} inputs={sources.inputs} onCamera={pickCamera} />
          </>
        ) : (
          <>
            <main className="mve-main">
              {viewing ? <div className="mve-tools" /> : <Toolbar tools={tools} video={video} onMore={setMenu} onAnimation={() => openTab("animation")} />}
              <Canvas
                tools={tools} moving={tab === "animation" && !viewing} shown={shown} shots={sources.shots} names={names && !viewing} readOnly={Boolean(viewing)} lyricPart={lyricPart} rootRef={rootRef} inGroup={inGroup} setInGroup={setInGroup}
                onMenu={setMenu} above={above} below={below} wide={wide} onWide={() => setWide(!wide)}
                onOpen={(target) => {
                  openTab("properties");
                  if (target.kind === "camera" || target.kind === "image" || target.kind === "video") setCropping(true);
                  else setTimeout(() => document.querySelector<HTMLTextAreaElement>(".mve-panel textarea")?.select());
                }}
              />
            </main>
            <aside className="mve-side mve-side--right" aria-label={t("multiviewBuilder.settings", "Settings")}>
              <div className="mve-tabs" role="tablist">
                {tabs.map((entry) => <button key={entry.id} type="button" role="tab" aria-selected={tab === entry.id} onClick={() => openTab(entry.id)}>{entry.label}</button>)}
              </div>
              <div className="mve-panel" role="tabpanel">
                {fieldForm ? (
                  <FieldForm
                    key={fieldForm.field?.id ?? "new"} field={fieldForm.field} names={custom.filter((field) => field.id !== fieldForm.field?.id).map((field) => field.name)}
                    onSave={(field) => void saveField(field)} onClose={() => setFieldForm(null)}
                    onDelete={() => { const { field } = fieldForm; if (field) setDialog({ kind: "deleteField", name: field.name, go: () => void storeFields(custom.filter((entry) => entry.id !== field.id)).then((ok) => { if (ok) setFieldForm(null); }) }); }}
                  />
                ) : tab === "properties" ? <PropertiesPanel tools={tools} />
                  : tab === "animation" ? <AnimationPanel tools={tools} />
                    : tab === "layers" ? <LayersPanel tools={tools} />
                      : <HistoryPanel versions={versions} viewing={viewing} onView={(version) => { setViewing(version); select([]); }} />}
              </div>
            </aside>
          </>
        )}
      </div>

      {menu && ids.length > 0 && <ContextMenu at={menu} tools={tools} onClose={() => setMenu(null)} />}
      {dialog && <Dialogs
        dialog={dialog} name={screen?.name ?? ""} plan={PLAN_LABEL[neededPlan]} library={library} importing={importing}
        onClose={() => setDialog(null)}
        onSave={(go) => void saveNow().then((ok) => { if (ok) go(); })}
        onImport={() => { if (dialog.kind === "pick") void bring(dialog.only).then((media) => { if (media) { setDialog(null); dialog.pick(media); } }); }}
      />}
    </div>
  );
}
