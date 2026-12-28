/**
 * MultiviewBuilderPage.tsx — build a Multi-View screen: own graphics, a camera and dynamic fields.
 *
 * Everything heavy (importing, placing, sizing) happens here in the main app; the Dock only uses
 * the finished screens.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ModalDialog, { type ModalAction } from "../components/ModalDialog";
import {
  AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, BookOpen, Camera, FileText, Image as ImageIcon, Images, Layers, Lock, Music,
  Plus, Save, Trash2, Type, Undo2, Video,
} from "../components/icons/NativeIcons";
import { useAuth } from "../contexts/AuthContext";
import { getAllMedia } from "../library/libraryDb";
import type { MediaItem } from "../library/libraryTypes";
import { importMediaPaths, isTauriRuntime, mediaKindForPath, pickMediaPaths, REFERENCE_MEDIA_EXTENSIONS } from "../library/mediaReferences";
import { registerDockMediaItem, uploadFileToDock } from "../dock/dockUploadService";
import { getEffectivePlan, getUserPlanLimits } from "../services/licenseService";
import { getMediaKind } from "../services/mediaValidation";
import { obsService } from "../services/obsService";
import { openDashboardSubscriptionPlans } from "../services/subscriptionNavigation";
import ScreenStage, { mediaBoxUrl } from "../multiview/screens/ScreenStage";
import {
  addItem, fieldItem, FIELD_IDS, FIELDS, itemLabel, keepOnScreen, loadScreens, moveBox, newId, placeBox, planHasScreen,
  resizeBox, saveScreens, screenPlan, shiftLayer, startingItems, STARTING_LAYOUTS, upsertScreen,
  type Box, type Corner, type FieldSource, type LineSide, type MultiviewScreen, type NewItem, type ScreenItem, type Spot,
  type StartingLayoutId, type TextAlign,
} from "../multiview/screens/screenModel";
import "./MultiviewBuilderPage.css";

const SOURCES: Array<{ id: FieldSource; label: string; Icon: typeof Music }> = [
  { id: "worship", label: "Worship", Icon: Music },
  { id: "bible", label: "Bible", Icon: BookOpen },
  { id: "notes", label: "Notes & prayer", Icon: FileText },
];
const SOURCE_TAB: Record<FieldSource, string> = { worship: "Worship", bible: "Bible", notes: "Notes" };
const SPOTS: Array<{ id: Spot; label: string }> = [
  { id: "left", label: "Left" }, { id: "right", label: "Right" }, { id: "top", label: "Top" }, { id: "bottom", label: "Bottom" }, { id: "fill", label: "Fill" },
];
const ALIGNS: Array<{ id: TextAlign; label: string }> = [{ id: "left", label: "Left" }, { id: "center", label: "Centre" }, { id: "right", label: "Right" }];
const CORNERS: Corner[] = ["nw", "ne", "sw", "se"];
const LINE_SIDES: Array<{ id: LineSide; label: string }> = [
  { id: "none", label: "No line" }, { id: "left", label: "Left" }, { id: "right", label: "Right" }, { id: "top", label: "Top" }, { id: "bottom", label: "Bottom" },
];
const PLAN_LABEL = { free: "Free", basic: "Basic", growth: "Growth" };
const IMPORT_EXTENSIONS = REFERENCE_MEDIA_EXTENSIONS.filter((ext) => mediaKindForPath(`a.${ext}`) !== "audio");
const UNDO_STEPS = 50;
/** The app's own scenes: showing one of these inside itself would loop or repeat what is on screen. */
const OWN_SCENE = /^(MV: |MCE )/;

const layoutPictures = STARTING_LAYOUTS.map((layout) => ({ ...layout, items: startingItems(layout.id) }));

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

function layerIcon(item: ScreenItem) {
  if (item.kind === "field") return <Type size={16} />;
  if (item.kind === "camera") return <Camera size={16} />;
  return item.kind === "video" ? <Video size={16} /> : <ImageIcon size={16} />;
}

type Dialog =
  | { kind: "unsaved"; go: () => void }
  | { kind: "delete" }
  | { kind: "plan" }
  | { kind: "media" }
  | { kind: "limit"; what: "images" | "videos" }
  | { kind: "error"; text: string };

interface Draft { id: string; name: string; items: ScreenItem[] }

const newDraft = (layout: StartingLayoutId = "bible-worship", name = "Sunday worship"): Draft => ({ id: newId(), name, items: startingItems(layout) });

export default function MultiviewBuilderPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const plan = getEffectivePlan(user);

  const [screens, setScreens] = useState<MultiviewScreen[] | null>(null);
  const [draft, setDraft] = useState<Draft>(newDraft);
  const [past, setPast] = useState<ScreenItem[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [names, setNames] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"" | "saving" | "importing">("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [scenes, setScenes] = useState<string[]>([]);
  const [library, setLibrary] = useState<MediaItem[]>([]);
  const [scale, setScale] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const stopDrag = useRef<(() => void) | null>(null);
  const lastChange = useRef({ same: "", at: 0 });
  const itemsRef = useRef(draft.items);
  itemsRef.current = draft.items;

  const { items } = draft;
  const selected = items.find((item) => item.id === selectedId);
  const isSaved = Boolean(screens?.some((screen) => screen.id === draft.id));

  const open = useCallback((next: Draft, unsaved = false) => {
    setDraft(next);
    setPast([]);
    setSelectedId(null);
    setDirty(unsaved);
  }, []);

  useEffect(() => {
    let gone = false;
    void loadScreens().then((saved) => {
      if (gone) return;
      setScreens(saved);
      if (saved[0]) open(saved[0]);
    });
    return () => { gone = true; };
  }, [open]);

  useEffect(() => {
    const read = () => {
      if (obsService.status !== "connected") { setScenes([]); return; }
      obsService.getSceneList()
        .then((list) => setScenes(list.map((scene) => scene.sceneName).filter((name) => !OWN_SCENE.test(name))))
        .catch(() => setScenes([]));
    };
    read();
    return obsService.onStatusChange(read);
  }, []);

  useEffect(() => () => stopDrag.current?.(), []);

  // ── Changing the screen ──

  const show = useCallback((next: ScreenItem[]) => {
    setDraft((current) => ({ ...current, items: next }));
    setDirty(true);
  }, []);

  /** `same` names a run of small changes, such as one slide of a slider, that undo takes back together. */
  const change = useCallback((next: ScreenItem[], same = "") => {
    const before = itemsRef.current;
    if (next === before) return;
    const last = lastChange.current;
    const now = Date.now();
    lastChange.current = { same, at: now };
    if (!same || last.same !== same || now - last.at > 800) setPast((steps) => [...steps.slice(1 - UNDO_STEPS), before]);
    show(next);
  }, [show]);

  const patch = useCallback((id: string, values: Partial<ScreenItem>) => {
    change(itemsRef.current.map((item) => (item.id === id ? { ...item, ...values } as ScreenItem : item)), `${id}:${Object.keys(values).join()}`);
  }, [change]);

  const undo = useCallback(() => {
    lastChange.current = { same: "", at: 0 };
    const before = past[past.length - 1];
    if (!before) return;
    setPast(past.slice(0, -1));
    show(before);
  }, [past, show]);

  const add = useCallback((item: NewItem) => {
    const next = addItem(itemsRef.current, item);
    change(next.items);
    setSelectedId(next.id);
  }, [change]);

  const remove = useCallback((id: string) => {
    change(itemsRef.current.filter((item) => item.id !== id));
    setSelectedId(null);
  }, [change]);

  /** Follows the pointer until it is let go; the whole drag is one undo step. */
  const drag = useCallback((event: ReactPointerEvent, id: string, reshape: (box: Box, dx: number, dy: number) => Box) => {
    const start = itemsRef.current;
    const item = start.find((entry) => entry.id === id);
    if (event.button !== 0 || !item || !scale) return;
    stopDrag.current?.();
    const { clientX, clientY } = event;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const box = reshape(item, (ev.clientX - clientX) / scale, (ev.clientY - clientY) / scale);
      if (!moved) {
        if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 3) return;
        moved = true;
        setPast((steps) => [...steps.slice(1 - UNDO_STEPS), start]);
      }
      show(start.map((entry) => (entry.id === id ? { ...entry, ...box } : entry)));
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      stopDrag.current = null;
    };
    stopDrag.current = stop;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }, [scale, show]);

  const grab = useCallback((event: ReactPointerEvent, id: string) => {
    setSelectedId(id);
    drag(event, id, moveBox);
  }, [drag]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (dialog || target?.closest("input, select, textarea")) return;
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
        event.preventDefault();
        undo();
        return;
      }
      if (!selectedId) return;
      const step = event.shiftKey ? 50 : 10;
      const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      const item = itemsRef.current.find((entry) => entry.id === selectedId);
      if (by && item) {
        event.preventDefault();
        patch(item.id, moveBox(item, by[0], by[1]));
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        remove(selectedId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, patch, remove, selectedId, undo]);

  // ── Graphics ──

  const placeMedia = useCallback(async (media: MediaItem) => {
    if (media.type === "audio") return;
    const url = mediaBoxUrl({ url: media.url, diskFileName: media.diskFileName });
    const ratio = media.width && media.height ? media.width / media.height : await readRatio(url, media.type);
    const width = Math.min(1920, Math.round(700 * (ratio ?? 16 / 9)));
    const height = Math.round(width / (ratio ?? 16 / 9));
    add({
      kind: media.type, label: media.name, mediaId: media.id, url: media.url, diskFileName: media.diskFileName, filePath: media.filePath,
      ratio, fit: "cover", ...keepOnScreen({ x: (1920 - width) / 2, y: (1080 - height) / 2, width, height }),
    });
  }, [add]);

  /** The plan's room for one more picture or video. If it cannot be counted, nothing is added. */
  const hasRoom = useCallback(async (kind: "image" | "video"): Promise<boolean> => {
    const limits = getUserPlanLimits(user);
    const limit = kind === "image" ? limits.images : limits.videos;
    if (limit === Infinity || limit === -1) return true;
    const count = (await getAllMedia()).filter((media) => media.type === kind).length;
    if (count < limit) return true;
    setDialog({ kind: "limit", what: kind === "image" ? "images" : "videos" });
    return false;
  }, [user]);

  const importFailed = useCallback(() => {
    setDialog({ kind: "error", text: t("multiviewBuilder.importFailed", "This file could not be imported. Try another picture or video.") });
  }, [t]);

  const importGraphic = useCallback(async () => {
    if (!isTauriRuntime()) { fileRef.current?.click(); return; }
    setBusy("importing");
    try {
      const [path] = await pickMediaPaths({ multiple: false, extensions: IMPORT_EXTENSIONS });
      const kind = path ? mediaKindForPath(path) : null;
      if (!path) return;
      if (kind !== "image" && kind !== "video") { importFailed(); return; }
      if (!(await hasRoom(kind))) return;
      const { saved } = await importMediaPaths([path]);
      if (saved[0]) await placeMedia(saved[0]);
      else importFailed();
    } catch (error) {
      console.warn("[MultiviewBuilder] import failed:", error);
      importFailed();
    } finally {
      setBusy("");
    }
  }, [hasRoom, importFailed, placeMedia]);

  /** Only used outside the desktop app, where there is no native file picker. */
  const importFile = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const kind = getMediaKind(file);
    if (kind !== "image" && kind !== "video") { importFailed(); return; }
    setBusy("importing");
    try {
      if (!(await hasRoom(kind))) return;
      const { item, error } = await uploadFileToDock(file);
      if (error || !item) { importFailed(); return; }
      await registerDockMediaItem(item);
      await placeMedia(item);
    } catch (error) {
      console.warn("[MultiviewBuilder] import failed:", error);
      importFailed();
    } finally {
      setBusy("");
    }
  }, [hasRoom, importFailed, placeMedia]);

  const openLibrary = useCallback(async () => {
    const media = await getAllMedia().catch(() => []);
    setLibrary(media.filter((item) => item.type !== "audio"));
    setDialog({ kind: "media" });
  }, []);

  // ── Saving and switching ──

  const save = useCallback(async (): Promise<boolean> => {
    if (!screens) return false;
    if (!planHasScreen(plan, items)) { setDialog({ kind: "plan" }); return false; }
    setBusy("saving");
    try {
      const name = draft.name.trim() || t("multiviewBuilder.untitled", "My screen");
      const next = upsertScreen(screens, { id: draft.id, name, items, updatedAt: new Date().toISOString() });
      await saveScreens(next);
      setScreens(next);
      setDraft((current) => ({ ...current, name }));
      setDirty(false);
      return true;
    } catch (error) {
      console.warn("[MultiviewBuilder] save failed:", error);
      setDialog({ kind: "error", text: t("multiviewBuilder.saveFailed", "Your screen was not saved. Please try again.") });
      return false;
    } finally {
      setBusy("");
    }
  }, [draft.id, draft.name, items, plan, screens, t]);

  const leaveTo = useCallback((go: () => void) => {
    if (dirty) setDialog({ kind: "unsaved", go });
    else go();
  }, [dirty]);

  const pickScreen = (id: string) => {
    if (id === draft.id) return;
    const screen = screens?.find((entry) => entry.id === id);
    leaveTo(() => open(screen ?? newDraft("empty", t("multiviewBuilder.newName", "New screen")), !screen));
  };

  const deleteScreen = async () => {
    setDialog(null);
    const next = (screens ?? []).filter((screen) => screen.id !== draft.id);
    try {
      await saveScreens(next);
      setScreens(next);
      open(next[0] ?? newDraft());
    } catch {
      setDialog({ kind: "error", text: t("multiviewBuilder.deleteFailed", "The screen was not deleted. Please try again.") });
    }
  };

  const applyLayout = (layout: StartingLayoutId) => {
    change(startingItems(layout));
    setSelectedId(null);
  };

  const neededPlan = screenPlan(items);
  const planOk = planHasScreen(plan, items);
  const layers = useMemo(() => [...items].reverse(), [items]);
  const status = busy === "saving" ? t("multiviewBuilder.saving", "Saving…")
    : dirty ? t("multiviewBuilder.unsaved", "Not saved")
      : isSaved ? t("multiviewBuilder.saved", "Saved") : "";

  const number = (label: string, key: keyof Box) => selected && (
    <label className="mvb-field">
      <span>{label}</span>
      <input
        key={`${selected.id}-${key}-${selected[key]}`}
        type="number"
        defaultValue={selected[key]}
        onBlur={(event) => {
          const value = Number(event.currentTarget.value);
          if (event.currentTarget.value !== "" && Number.isFinite(value) && value !== selected[key]) patch(selected.id, keepOnScreen({ ...selected, [key]: value }));
          else event.currentTarget.value = String(selected[key]);
        }}
        onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
      />
    </label>
  );

  const colour = (label: string, value: string, set: (value: string) => void) => (
    <label className="mvb-field mvb-field--colour">
      <span>{label}</span>
      <input type="color" value={value} onChange={(event) => set(event.target.value)} />
    </label>
  );

  return (
    <div className="mvb">
      <header className="mvb-top">
        <button type="button" className="app-btn" onClick={() => leaveTo(() => navigate("/"))}><ArrowLeft size={16} />{t("common.back", "Back")}</button>
        <Layers size={20} className="mvb-top__icon" />
        <h1 className="mvb-top__title">{t("multiviewBuilder.title", "Multi-View")}</h1>
        <select
          aria-label={t("multiviewBuilder.myScreens", "My screens")}
          value={isSaved ? draft.id : "draft"}
          onChange={(event) => pickScreen(event.target.value)}
        >
          {!isSaved && <option value="draft">{t("multiviewBuilder.unsavedScreen", "New, not saved yet")}</option>}
          {screens?.map((screen) => <option key={screen.id} value={screen.id}>{screen.name}</option>)}
          <option value="new">{t("multiviewBuilder.newScreen", "+ New screen")}</option>
        </select>
        <input
          className="mvb-top__name"
          type="text"
          aria-label={t("multiviewBuilder.name", "Screen name")}
          value={draft.name}
          maxLength={60}
          onChange={(event) => { setDraft({ ...draft, name: event.target.value }); setDirty(true); }}
        />
        <span className="mvb-top__space" />
        {!planOk && (
          <button type="button" className="mvb-plan" onClick={() => setDialog({ kind: "plan" })}>
            <Lock size={14} />{t("multiviewBuilder.needsPlan", { defaultValue: "Needs {{plan}}", plan: PLAN_LABEL[neededPlan] })}
          </button>
        )}
        <span className="mvb-top__status" role="status">{status}</span>
        {isSaved && (
          <button type="button" className="app-btn" onClick={() => setDialog({ kind: "delete" })} aria-label={t("multiviewBuilder.deleteScreen", "Delete screen")} title={t("multiviewBuilder.deleteScreen", "Delete screen")}>
            <Trash2 size={16} />
          </button>
        )}
        <button type="button" className="app-btn app-btn--primary" disabled={!screens || Boolean(busy) || (!dirty && isSaved)} onClick={() => void save()}>
          <Save size={16} />{t("multiviewBuilder.save", "Save screen")}
        </button>
      </header>

      <div className="mvb-body">
        <aside className="mvb-side" aria-label={t("multiviewBuilder.add", "Add to screen")}>
          <h2 className="mvb-heading">{t("multiviewBuilder.add", "Add to screen")}</h2>
          <button type="button" className="app-btn mvb-wide" disabled={busy === "importing"} onClick={() => void importGraphic()}>
            <ImageIcon size={16} />{busy === "importing" ? t("multiviewBuilder.importing", "Importing…") : t("multiviewBuilder.import", "Import image or video")}
          </button>
          <button type="button" className="app-btn mvb-wide" onClick={() => void openLibrary()}><Images size={16} />{t("multiviewBuilder.fromMedia", "Choose from Media")}</button>
          <button type="button" className="app-btn mvb-wide" onClick={() => add({ kind: "camera", scene: "", x: 480, y: 270, width: 960, height: 540 })}>
            <Camera size={16} />{t("multiviewBuilder.addCamera", "Add camera")}
          </button>
          <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={(event) => void importFile(event)} />

          <div className="mvb-rule" />
          <h2 className="mvb-heading">{t("multiviewBuilder.fields", "Dynamic fields")}</h2>
          <p className="mvb-help">{t("multiviewBuilder.fieldsHelp", "They fill themselves with what you put on screen.")}</p>
          {SOURCES.map(({ id, label, Icon }) => (
            <section key={id} className="mvb-group">
              <h3><Icon size={16} />{t(`multiviewBuilder.source.${id}`, label)}</h3>
              {FIELD_IDS.filter((field) => FIELDS[field].source === id).map((field) => (
                <button key={field} type="button" className="app-btn mvb-wide mvb-add" onClick={() => add(fieldItem(field))}>
                  <span>{t(`multiviewBuilder.field.${field}`, FIELDS[field].label)}</span><Plus size={14} />
                </button>
              ))}
            </section>
          ))}
        </aside>

        <main className="mvb-main">
          <div className="mvb-main__bar">
            <h2 className="mvb-heading">{t("multiviewBuilder.preview", "Preview")}</h2>
            <span className="mvb-top__space" />
            <button type="button" className="app-btn" disabled={!past.length} onClick={undo}><Undo2 size={16} />{t("multiviewBuilder.undo", "Undo")}</button>
            <div className="mvb-switch" role="group" aria-label={t("multiviewBuilder.preview", "Preview")}>
              <button type="button" className="app-btn" aria-pressed={!names} onClick={() => setNames(false)}>{t("multiviewBuilder.sample", "Sample words")}</button>
              <button type="button" className="app-btn" aria-pressed={names} onClick={() => setNames(true)}>{t("multiviewBuilder.names", "Field names")}</button>
            </div>
          </div>

          <div className="mvb-stage">
            <ScreenStage items={items} names={names} onGrab={grab} onSelect={setSelectedId} onScale={setScale}>
              {!items.length && <p className="mvb-empty">{t("multiviewBuilder.empty", "Add a graphic, a camera or a dynamic field to begin.")}</p>}
              {selected && (
                <div className="mvb-frame" style={{ left: selected.x * scale, top: selected.y * scale, width: selected.width * scale, height: selected.height * scale }}>
                  {CORNERS.map((corner) => (
                    <span
                      key={corner}
                      className={`mvb-corner mvb-corner--${corner}`}
                      onPointerDown={(event) => { event.preventDefault(); drag(event, selected.id, (box, dx, dy) => resizeBox(box, corner, dx, dy)); }}
                    />
                  ))}
                </div>
              )}
            </ScreenStage>
          </div>
          <p className="mvb-help mvb-hint">
            <span>{t("multiviewBuilder.hint", "Drag to move. Pull a corner to resize. Arrow keys move the selected item.")}</span>
            <span>16:9 · 1920 × 1080</span>
          </p>

          <div className="mvb-rule" />
          <h2 className="mvb-heading">{t("multiviewBuilder.layouts", "Starting layouts")}</h2>
          <div className="mvb-layouts">
            {layoutPictures.map((layout) => (
              <button key={layout.id} type="button" className="mvb-layout" onClick={() => applyLayout(layout.id)}>
                <span className="mvb-layout__picture" aria-hidden="true">
                  {layout.items.length ? <ScreenStage items={layout.items} /> : <Plus size={24} />}
                </span>
                {t(`multiviewBuilder.layout.${layout.id}`, layout.label)}
              </button>
            ))}
          </div>
        </main>

        <aside className="mvb-side mvb-side--right" aria-label={t("multiviewBuilder.settings", "Settings")}>
          {selected ? (
            <section className="mvb-settings" key={selected.id}>
              <div className="mvb-settings__head">
                <h2 className="mvb-heading" title={itemLabel(selected)}>{itemLabel(selected)}</h2>
                <button type="button" className="app-btn" onClick={() => remove(selected.id)} aria-label={t("multiviewBuilder.remove", "Remove from screen")} title={t("multiviewBuilder.remove", "Remove from screen")}>
                  <Trash2 size={16} />
                </button>
              </div>

              {selected.kind === "field" ? (
                <>
                  <p className="mvb-help">{t("multiviewBuilder.fillsFrom", { defaultValue: "Fills itself from the {{tab}} tab. Long words shrink to fit the box.", tab: SOURCE_TAB[FIELDS[selected.field].source] })}</p>
                  <label className="mvb-field">
                    <span>{t("multiviewBuilder.size", "Largest text size")}: {selected.size}</span>
                    <input type="range" min={20} max={160} step={2} value={selected.size} onChange={(event) => patch(selected.id, { size: Number(event.target.value) })} />
                  </label>
                  <div className="mvb-field">
                    <span>{t("multiviewBuilder.align", "Align")}</span>
                    <div className="mvb-three">
                      {ALIGNS.map((align) => (
                        <button key={align.id} type="button" className="app-btn" aria-pressed={selected.align === align.id} onClick={() => patch(selected.id, { align: align.id })}>
                          {t(`multiviewBuilder.alignTo.${align.id}`, align.label)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {colour(t("multiviewBuilder.colour", "Text colour"), selected.color, (color) => patch(selected.id, { color }))}
                  <label className="mvb-field">
                    <span>{t("multiviewBuilder.whenEmpty", "When there are no words")}</span>
                    <select value={selected.whenEmpty} onChange={(event) => patch(selected.id, { whenEmpty: event.target.value === "hide" ? "hide" : "keep" })}>
                      <option value="keep">{t("multiviewBuilder.keepGraphic", "Keep the graphic behind it")}</option>
                      <option value="hide">{t("multiviewBuilder.hideGraphic", "Hide the graphic too")}</option>
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <div className="mvb-field">
                    <span>{t("multiviewBuilder.position", "Position")}</span>
                    <div className="mvb-two">
                      {SPOTS.map((spot) => (
                        <button key={spot.id} type="button" className="app-btn" onClick={() => patch(selected.id, placeBox(selected, spot.id))}>
                          {t(`multiviewBuilder.spot.${spot.id}`, spot.label)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {selected.kind === "camera" && (
                    <label className="mvb-field">
                      <span>{t("multiviewBuilder.cameraScene", "Camera scene")}</span>
                      <select value={selected.scene} onChange={(event) => patch(selected.id, { scene: event.target.value })}>
                        <option value="">{t("multiviewBuilder.chooseInDock", "Choose in the Dock")}</option>
                        {selected.scene && !scenes.includes(selected.scene) && <option value={selected.scene}>{selected.scene}</option>}
                        {scenes.map((scene) => <option key={scene} value={scene}>{scene}</option>)}
                      </select>
                    </label>
                  )}
                  {selected.kind === "panel" && (
                    <>
                      <div className="mvb-two">
                        {colour(t("multiviewBuilder.fill", "Colour"), selected.fill, (fill) => patch(selected.id, { fill }))}
                        {colour(t("multiviewBuilder.line", "Line colour"), selected.line, (line) => patch(selected.id, { line }))}
                      </div>
                      <label className="mvb-field">
                        <span>{t("multiviewBuilder.lineSide", "Line")}</span>
                        <select value={selected.lineSide} onChange={(event) => patch(selected.id, { lineSide: event.target.value as LineSide })}>
                          {LINE_SIDES.map((side) => <option key={side.id} value={side.id}>{t(`multiviewBuilder.lineOn.${side.id}`, side.label)}</option>)}
                        </select>
                      </label>
                    </>
                  )}
                  {(selected.kind === "image" || selected.kind === "video") && (
                    <label className="mvb-field">
                      <span>{t("multiviewBuilder.fit", "Fit in the box")}</span>
                      <select value={selected.fit} onChange={(event) => patch(selected.id, { fit: event.target.value === "contain" ? "contain" : "cover" })}>
                        <option value="cover">{t("multiviewBuilder.cover", "Fill the box")}</option>
                        <option value="contain">{t("multiviewBuilder.contain", "Show all of it")}</option>
                      </select>
                    </label>
                  )}
                </>
              )}

              <details className="mvb-more">
                <summary>{t("multiviewBuilder.exact", "Exact position and size")}</summary>
                <div className="mvb-two">
                  {number(t("multiviewBuilder.fromLeft", "From left"), "x")}
                  {number(t("multiviewBuilder.fromTop", "From top"), "y")}
                  {number(t("multiviewBuilder.width", "Width"), "width")}
                  {number(t("multiviewBuilder.height", "Height"), "height")}
                </div>
              </details>
            </section>
          ) : (
            <p className="mvb-help">{t("multiviewBuilder.nothing", "Click something on the screen to change it.")}</p>
          )}

          <div className="mvb-rule" />
          <div className="mvb-settings__head">
            <h2 className="mvb-heading">{t("multiviewBuilder.layers", "Layers")}</h2>
            <button type="button" className="app-btn" disabled={!selected || items[items.length - 1] === selected} onClick={() => selected && change(shiftLayer(items, selected.id, 1))} aria-label={t("multiviewBuilder.forward", "Bring forward")} title={t("multiviewBuilder.forward", "Bring forward")}><ArrowUp size={16} /></button>
            <button type="button" className="app-btn" disabled={!selected || items[0] === selected} onClick={() => selected && change(shiftLayer(items, selected.id, -1))} aria-label={t("multiviewBuilder.backward", "Send back")} title={t("multiviewBuilder.backward", "Send back")}><ArrowDown size={16} /></button>
          </div>
          <div className="mvb-layers">
            {layers.map((item) => (
              <button key={item.id} type="button" className="mvb-layer" aria-pressed={item.id === selectedId} onClick={() => setSelectedId(item.id)}>
                {layerIcon(item)}<span>{itemLabel(item)}</span>
              </button>
            ))}
          </div>
        </aside>
      </div>

      {dialog && <BuilderDialog
        dialog={dialog}
        name={draft.name}
        plan={PLAN_LABEL[neededPlan]}
        library={library}
        onClose={() => setDialog(null)}
        onDelete={() => void deleteScreen()}
        onSave={() => {
          const go = dialog.kind === "unsaved" ? dialog.go : null;
          setDialog(null);
          void save().then((ok) => { if (ok) go?.(); });
        }}
        onPick={(media) => { setDialog(null); void placeMedia(media); }}
      />}
    </div>
  );
}

function BuilderDialog({ dialog, name, plan, library, onClose, onDelete, onSave, onPick }: {
  dialog: Dialog;
  name: string;
  plan: string;
  library: MediaItem[];
  onClose: () => void;
  onDelete: () => void;
  onSave: () => void;
  onPick: (media: MediaItem) => void;
}) {
  const { t } = useTranslation();
  const cancel: ModalAction = { label: t("common.cancel", "Cancel"), onClick: onClose };
  const upgrade: ModalAction = {
    label: t("multiviewBuilder.seePlans", "See plans"), variant: "primary",
    onClick: () => { onClose(); void openDashboardSubscriptionPlans({ source: "multiview-builder" }); },
  };

  switch (dialog.kind) {
    case "unsaved":
      return (
        <ModalDialog
          tone="warning" icon={<AlertTriangle size={26} />} onClose={onClose}
          title={t("multiviewBuilder.unsavedTitle", "Save your changes?")}
          actions={[
            { label: t("multiviewBuilder.dontSave", "Don't save"), onClick: () => { onClose(); dialog.go(); } },
            { label: t("multiviewBuilder.save", "Save screen"), variant: "primary", onClick: onSave },
          ]}
        >{t("multiviewBuilder.unsavedText", { defaultValue: "\"{{name}}\" has changes that are not saved.", name, interpolation: { escapeValue: false } })}</ModalDialog>
      );
    case "delete":
      return (
        <ModalDialog
          tone="danger" icon={<Trash2 size={26} />} onClose={onClose}
          title={t("multiviewBuilder.deleteTitle", "Delete this screen?")}
          actions={[cancel, { label: t("multiviewBuilder.delete", "Delete"), variant: "danger", onClick: onDelete }]}
        >{t("multiviewBuilder.deleteText", { defaultValue: "\"{{name}}\" will be removed. Your pictures and videos stay in Media.", name, interpolation: { escapeValue: false } })}</ModalDialog>
      );
    case "plan":
      return (
        <ModalDialog
          icon={<Lock size={26} />} onClose={onClose}
          title={t("multiviewBuilder.planTitle", { defaultValue: "This screen needs the {{plan}} plan", plan })}
          actions={[cancel, upgrade]}
        >{t("multiviewBuilder.planText", "Free shows one live part, Basic shows two, and Growth shows three or more. Bible, worship, notes and each camera count as one part each.")}</ModalDialog>
      );
    case "limit":
      return (
        <ModalDialog
          icon={<Lock size={26} />} onClose={onClose}
          title={dialog.what === "images" ? t("multiviewBuilder.imagesFull", "Your plan's pictures are full") : t("multiviewBuilder.videosFull", "Your plan's videos are full")}
          actions={[cancel, upgrade]}
        >{t("multiviewBuilder.limitText", "Graphics you import are kept in Media and count towards your plan. Choose one you already have, remove some, or upgrade.")}</ModalDialog>
      );
    case "media":
      return (
        <ModalDialog icon={null} width={640} onClose={onClose} title={t("multiviewBuilder.fromMedia", "Choose from Media")} actions={[cancel]}
          extra={library.length ? (
            <div className="mvb-media">
              {library.map((media) => (
                <button key={media.id} type="button" onClick={() => onPick(media)}>
                  <span className="mvb-media__picture">
                    {media.thumbnailUrl ? <img src={media.thumbnailUrl} alt="" loading="lazy" /> : media.type === "video" ? <Video size={24} /> : <img src={mediaBoxUrl(media)} alt="" loading="lazy" />}
                  </span>
                  <span className="mvb-media__name">{media.name}</span>
                </button>
              ))}
            </div>
          ) : undefined}
        >{library.length ? null : t("multiviewBuilder.noMedia", "Media is empty. Import a picture or video first.")}</ModalDialog>
      );
    case "error":
      return (
        <ModalDialog tone="danger" icon={<AlertTriangle size={26} />} onClose={onClose} title={t("multiviewBuilder.errorTitle", "Something went wrong")}
          actions={[{ label: t("common.ok", "OK"), variant: "primary", onClick: onClose }]}
        >{dialog.text}</ModalDialog>
      );
  }
}
