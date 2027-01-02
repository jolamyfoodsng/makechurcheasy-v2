/**
 * DockCountdownsTab.tsx — the Dock's timers: the countdowns saved in the app (layer designs and
 * classic ones) plus the ready-made ones, as a scrolling list. This file owns the clock and the
 * output; StageTimerPanel draws the cards and stageTimer.ts holds the rules.
 */

import { useReportedProblem } from "../../services/activityTracking";
import { fuzzyFilter } from "../../services/fuzzySearch";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { WallClockCountdown } from "./wallClockCountdown";
import { useTranslation } from "react-i18next";
import { Upload } from "../../components/icons/NativeIcons";
import { dockObsClient } from "../dockObsClient";
import { showUpgradeModal } from "../dockEntitlement";
import { ensureObsConnected } from "../obsConnectionGuard";
import type { DockPresentationOutputTarget } from "../dockPresentationTarget";
import { isPresentationLinkTarget } from "../dockPresentationTarget";
import Icon from "../DockIcon";
import StageTimerPanel, { type RunOut, type StageTimerActions } from "./StageTimerPanel";
import {
  STAGE_TIMER_ID, applyTimerChoices, bottomTextOf, changeTimerChoices, readLiveTimer, readTimerChoices, showsMessage, timerPhase,
  writeLiveTimer, writeTimerChoices, type LiveTimerState, type TimerChoices,
} from "./stageTimer";
import DockSceneRoutingControl from "../components/DockSceneRoutingControl";
import { useDockSceneRoute } from "../dockSceneRouting";
import { settleRouteSends } from "../routeSends";
import { useApplySavedRoute } from "../useApplySavedRoute";
import type { CountdownConfig, BackgroundSettings, BackgroundType, CountdownTextSize, ImageFit, MessageSettings, OBSSettings, OverlaySyncState, CountdownOverlayPayload } from "../../countdowns/types";
// countdownDefaults removed — editBg initialized inline
import { getOverlayBaseUrlSync } from "../../services/overlayUrl";
import { designCountdown, loadDesigns } from "../../designs/uploadedDesigns";
import { createLayoutCountdown } from "../../countdowns/countdownDefaults";
import { RETIRED_PRESET_IDS, COUNTDOWN_PRESETS, countdownDesignName } from "../../countdowns/layouts/presets";
import { isCountdownLocked, lockedTimeDesignMessage, openFirst } from "../../countdowns/timeLocks";
import { attachLayoutMode, isLayoutDesign } from "../../countdowns/layoutMode";
import { isCountdownTextSize } from "../../countdowns/textSize";
import { validateMediaFile, backgroundFileAccept } from "../../countdowns/mediaValidation";
import { saveCountdownAsset, deleteCountdownAsset, deleteCountdown } from "../../countdowns/countdownStore";
import { dockClient } from "../../services/dockBridge";

/**
 * The Dock runs in OBS on its own origin, so saving or deleting here only touches the Dock's own copy
 * of the data. The saved list lives in the app, which rewrites the file the Dock reads - so the change
 * has to be sent there too, or the countdown comes back on the next refresh.
 */
// What was deleted here is remembered across reloads: the app may be closed, restarting or older than
// this Dock, and then it never hears about the delete and keeps listing the countdown in the file.
const DELETED_KEY = "mce-dock-countdowns-deleted";
const deletedHere = new Set<string>(((): string[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(DELETED_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
})());
function rememberDeleted() {
  try { localStorage.setItem(DELETED_KEY, JSON.stringify([...deletedHere].slice(-500))); } catch { /* ignore */ }
}
function removeSavedCountdowns(ids: string[]) {
  if (!ids.length) return;
  for (const id of ids) deletedHere.add(id);
  rememberDeleted();
  for (const id of ids) void deleteCountdown(id).catch(() => { });
  dockClient.sendCommand({ type: "countdown:delete", payload: { ids }, timestamp: Date.now(), commandId: `dock-countdown-delete-${ids.join(",")}` });
}
import type { MediaItem } from "../../library/libraryTypes";
import { describeTargets, newSessionId, readCountdownSession, sendCountdownUpdate, sessionFor, writeCountdownSession } from "./countdownLiveSession";
import { backUpLiveTimer, findLiveTimer, reloadBlankPages } from "./countdownResume";
import { fetchPresentationState } from "../../services/presentationState";
import { getPresentationSettings } from "../../services/presentationSettings";
import { trackOutputShown } from "../../services/tracking";
import {
  DOCK_COUNTDOWN_BG_SOURCE_NAME,
  DOCK_PRESENTATION_SCENE_NAME,
  DOCK_COUNTDOWN_SOURCE_NAME,
  resolveCountdownTargetScene,
} from "./dockCountdownScene";
import {
  clearPresentationScreen,
  publishCountdownToPresentation,
} from "../../services/presentationPublish";

// ── Hardcoded countdowns ───────────────────────────────────────────────────

/** A ready-made layer design with a fixed id (so a live countdown survives a reload). */
function makeDesignCountdown(title: string, subtitle: string, minutes: number, presetId: string, yellow: number, red: number): CountdownConfig {
  const base = createLayoutCountdown(presetId, `hardcoded-${title.toLowerCase().replace(/\s+/g, "-")}`);
  const seconds = minutes * 60;
  return {
    ...base,
    title,
    timer: { ...base.timer, durationSeconds: seconds, showHours: seconds >= 3600 },
    text: { ...base.text, title, subtitle },
    warnYellowSeconds: yellow,
    warnRedSeconds: red,
  };
}

export const HARDCODED_COUNTDOWNS: CountdownConfig[] = [
  makeDesignCountdown("Pre-Service", "", 15, "minimal-black", 120, 30),
  makeDesignCountdown("Worship Set", "Starting in", 5, "brush-circle", 60, 15),
  makeDesignCountdown("Sermon Start", "Until the message", 10, "segment-coral", 60, 15),
];

/** Every ready-made design as its own timer. "Timer 1" is the one made for a speaker, so it comes first. */
const USED_PRESET_IDS = new Set(["minimal-black", "brush-circle", "segment-coral"]);
const PRESET_COUNTDOWNS: CountdownConfig[] = COUNTDOWN_PRESETS
  .filter((p) => !USED_PRESET_IDS.has(p.id) && !RETIRED_PRESET_IDS.has(p.id))
  .map((p) => {
    const minutes = (p.sample.durationSeconds || 300) / 60;
    const id = `hardcoded-preset-${p.id}`;
    const title = id === STAGE_TIMER_ID ? "Timer 1" : p.name;
    return { ...makeDesignCountdown(title, p.sample.subtitle ?? "", minutes, p.id, p.sample.warnYellowSeconds || 60, p.sample.warnRedSeconds || 15), id };
  });
export const ALL_DESIGN_COUNTDOWNS: CountdownConfig[] = [
  ...PRESET_COUNTDOWNS.filter((c) => c.id === STAGE_TIMER_ID),
  ...HARDCODED_COUNTDOWNS,
  ...PRESET_COUNTDOWNS.filter((c) => c.id !== STAGE_TIMER_ID),
];

/** Saved designs from the app, written to /uploads/dock-countdowns.json by countdownStore. */
async function loadSavedDesigns(): Promise<CountdownConfig[] | null> {
  try {
    const res = await fetch(`/uploads/dock-countdowns.json?_=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { countdowns?: CountdownConfig[] };
    return Array.isArray(data.countdowns) ? data.countdowns : null;
  } catch {
    return null;
  }
}

// ── Text size ──────────────────────────────────────────────────────────────

// Kept here by countdown id: the ready-made cards are rebuilt on every open, and the saved ones are
// re-read from the app's file, so neither could hold the choice itself.
const TEXT_SIZES_KEY = "mce-dock-countdown-text-sizes";
type TextSizes = Record<string, CountdownTextSize>;

function readTextSizes(): TextSizes {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(TEXT_SIZES_KEY) || "{}");
    if (!raw || typeof raw !== "object") return {};
    return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, CountdownTextSize] => isCountdownTextSize(entry[1])));
  } catch { return {}; }
}

function writeTextSizes(sizes: TextSizes): void {
  try { localStorage.setItem(TEXT_SIZES_KEY, JSON.stringify(sizes)); } catch { /* ignore */ }
}

// ── The clock ──────────────────────────────────────────────────────────────

/** Where a saved timer is now. */
function clockAt(saved: LiveTimerState | null) {
  if (!saved) return { remaining: 0, running: false };
  const left = saved.running ? Math.ceil(saved.remaining - (Date.now() - saved.savedAt) / 1000) : saved.remaining;
  return { remaining: savedOvertime(saved.id) ? left : Math.max(0, left), running: saved.running };
}

/** Puts the clock where a saved timer is now. */
function continueFrom(clock: WallClockCountdown, saved: LiveTimerState) {
  clock.setOvertime(savedOvertime(saved.id));
  if (saved.running) clock.runUntil(saved.savedAt + saved.remaining * 1000);
  else clock.set(saved.remaining);
}

/** The clock of the timer on screen. It picks up where it really is after the Dock reloads. */
function useLiveClock(onComplete: () => void) {
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  const clockRef = useRef<WallClockCountdown | null>(null);
  // Right from the first draw: a moment at 0 would look like the end of the countdown.
  const [atOpen] = useState(() => clockAt(readLiveTimer()));
  const [remaining, setRemaining] = useState(atOpen.remaining);
  const [running, setRunning] = useState(atOpen.running);
  if (!clockRef.current) {
    clockRef.current = new WallClockCountdown(atOpen.remaining, { onRemaining: setRemaining, onRunning: setRunning, onComplete: () => completeRef.current() });
  }
  const clock = clockRef.current;

  useEffect(() => {
    const saved = readLiveTimer();
    if (saved) continueFrom(clock, saved);
    return () => clock.dispose();
  }, [clock]);

  return { clock, remaining, running, atOpen };
}

/** The presentation link draws its own page, not the design: a bottom text typed here goes in its message line. */
function forPresentationLink(cd: CountdownConfig): CountdownConfig {
  const typed = readTimerChoices()[cd.id]?.bottomText;
  if (typed === undefined || !isLayoutDesign(cd)) return cd;
  return { ...cd, message: { color: "#ffffff", ...cd.message, text: typed } };
}

const savedOvertime = (id: string) => readTimerChoices()[id]?.overtime ?? id === STAGE_TIMER_ID;

// ── Main Tab ───────────────────────────────────────────────────────────────

export default function DockCountdownsTab({
  presentationOutputTarget = "obs",
  designLimit = -1,
}: {
  presentationOutputTarget?: DockPresentationOutputTarget;
  /** Ready-made designs the plan opens (-1 = all). */
  designLimit?: number;
} = {}) {
  const { t } = useTranslation();
  const presentationLinkMode = isPresentationLinkTarget(presentationOutputTarget);
  const [sceneRoute, updateSceneRoute] = useDockSceneRoute("countdown");
  const [storedCountdowns, setCountdowns] = useState<CountdownConfig[]>(ALL_DESIGN_COUNTDOWNS);
  const [uploaded, setUploaded] = useState<CountdownConfig[]>([]);
  const [textSizes, setTextSizes] = useState<TextSizes>(readTextSizes);
  const [choices, setChoices] = useState(readTimerChoices);
  const overtimeLabel = t("countdowns.overtimeLabel", "OVERTIME");
  const timeUpLabel = t("countdowns.timeUpLabel", "TIME'S UP");
  const countdowns = useMemo(
    () => [...uploaded, ...storedCountdowns].map((stored) => {
      const cd = applyTimerChoices(stored, choices[stored.id]);
      return { ...cd, overtimeLabel, timeUpLabel: cd.timeUpLabel || timeUpLabel, textSize: textSizes[cd.id] };
    }),
    [uploaded, storedCountdowns, textSizes, choices, overtimeLabel, timeUpLabel],
  );
  /** Which output could not be updated, and why. */
  const [outputError, setOutputError] = useState("");
  useReportedProblem("dock", outputError, "Showing a countdown from the Dock");
  const [starting, setStarting] = useState(false);
  const [liveId, setLiveId] = useState<string | null>(() => readLiveTimer()?.id ?? null);
  const [savedLoaded, setSavedLoaded] = useState(false);
  /** Auto Scene Switch happens once in a run. */
  const switchedRef = useRef(readLiveTimer()?.switched ?? false);
  const switchBusyRef = useRef(false);
  /** The Dock was opened with a timer already on screen, and its trigger has not been looked at yet. */
  const reopenedRef = useRef(liveId !== null);

  const liveIdRef = useRef(liveId);
  liveIdRef.current = liveId;
  const { clock, remaining, running, atOpen } = useLiveClock(() => saveLive());
  /** Where the clock was when the Dock found the timer again. */
  const foundAtRef = useRef(atOpen);

  /** Remembers where the clock is. It is an end time, so this is only needed when something changes. */
  function saveLive(id = liveIdRef.current) {
    if (!id) return;
    writeLiveTimer({ id, remaining: clock.exactRemaining, running: clock.running, savedAt: Date.now(), switched: switchedRef.current });
    backUp();
  }
  /** The copy in OBS, for when OBS closes before the Dock's own storage is written. */
  function backUp() {
    if (!presentationLinkMode && dockObsClient.isConnected) backUpLiveTimer((type, data) => dockObsClient.call(type, data));
  }
  function endLive() {
    clock.reset(0);
    writeLiveTimer(null);
    backUp();
    liveIdRef.current = null;
    setLiveId(null);
  }

  const countdownsRef = useRef(countdowns);
  countdownsRef.current = countdowns;
  const liveCd = countdowns.find((c) => c.id === liveId) ?? null;

  // The timer on screen was deleted in the app: there is nothing left to control.
  useEffect(() => {
    if (savedLoaded && liveId && !liveCd) endLive();
  }, [savedLoaded, liveId, liveCd]);

  const changeChoices = useCallback((cd: CountdownConfig, patch: TimerChoices): CountdownConfig => {
    const next = changeTimerChoices(readTimerChoices(), cd, patch);
    writeTimerChoices(next);
    setChoices(next);
    return applyTimerChoices(cd, next[cd.id]);
  }, []);

  // Edit modal state
  const [editingCd, setEditingCd] = useState<CountdownConfig | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSubtitle, setEditSubtitle] = useState("");
  const [editMinutes, setEditMinutes] = useState("");
  const [obsScenes, setObsScenes] = useState<string[]>([]);
  const [editBg, setEditBg] = useState<BackgroundSettings>({
    type: "solid", color: "#1a1a2e", gradientStart: "#1a1a2e", gradientEnd: "#16213e", gradientAngle: 135,
    imageUrl: "", videoUrl: "", blur: 0, brightness: 100, overlayOpacity: 0, zoom: 1, positionX: 50, positionY: 50,
    source: "upload", imageFit: "cover", loop: true, muted: true, flyerMode: false,
  });
  const [editMessage, setEditMessage] = useState<MessageSettings>({ text: "", color: "#ffffff", position: "below" });
  const [editBgMediaModal, setEditBgMediaModal] = useState(false);
  const [editMediaSearch, setEditMediaSearch] = useState("");
  const [editMediaItems, setEditMediaItems] = useState<MediaItem[]>([]);
  const [editMediaLoading, setEditMediaLoading] = useState(false);
  const editBgFileRef = useRef<HTMLInputElement | null>(null);
  const [editBgUploading, setEditBgUploading] = useState(false);
  const [editBgUploadError, setEditBgUploadError] = useState("");

  // Designs saved in the app show up here too. Re-checked every few seconds so edits in the app appear
  // without reopening the Dock; the live / selected countdown is never swapped out from under the operator.
  const syncedStampsRef = useRef<Record<string, string>>({});
  const protectedIdsRef = useRef<Array<string | null>>([]);
  protectedIdsRef.current = [liveId, editingCd?.id ?? null];
  useEffect(() => {
    let cancelled = false;
    let round = 0;
    const refresh = async () => {
      // Uploaded designs seldom change, so they are looked at once a minute.
      const [fromFile, designs] = await Promise.all([loadSavedDesigns(), round++ % 10 === 0 ? loadDesigns() : null]);
      if (cancelled) return;
      if (designs) {
        const keep = designs.filter((design) => design.kind === "countdown").map(designCountdown).filter((cd) => !cd.design?.retired || cd.id === protectedIdsRef.current[0]);
        const same = (list: CountdownConfig[]) => JSON.stringify(list.map(({ id, title, design }) => [id, title, design]));
        setUploaded((prev) => (same(prev) === same(keep) ? prev : keep));
      }
      if (!fromFile) return;
      const loaded = fromFile.filter((cd) => !deletedHere.has(cd.id));
      // A design taken out of the app should take its saved countdowns with
      // it, or they sit in the list for good with no way back to the design.
      const retired = loaded.filter((cd) => cd.presetId && RETIRED_PRESET_IDS.has(cd.presetId));
      const saved = retired.length ? loaded.filter((cd) => !(cd.presetId && RETIRED_PRESET_IDS.has(cd.presetId))) : loaded;
      removeSavedCountdowns(retired.map((cd) => cd.id));
      const stamps = syncedStampsRef.current;
      const savedSorted = [...saved].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      const savedIds = new Set(savedSorted.map((c) => c.id));
      const protectedIds = protectedIdsRef.current;
      setCountdowns((prev) => {
        const merged: CountdownConfig[] = savedSorted.map((cd) => {
          const existing = prev.find((c) => c.id === cd.id);
          if (existing && (stamps[cd.id] === cd.updatedAt || protectedIds.includes(cd.id))) return existing;
          return cd;
        });
        const rest = prev.filter((c) => {
          if (savedIds.has(c.id)) return false;
          if (c.id.startsWith("hardcoded-")) return true;
          // Deleted in the app: drop it, unless it is on air right now.
          return !(c.id in stamps) || protectedIds.includes(c.id);
        });
        const next = [...merged, ...rest];
        for (const cd of savedSorted) {
          if (!protectedIds.includes(cd.id) || !(cd.id in stamps)) stamps[cd.id] = cd.updatedAt;
        }
        const same = next.length === prev.length && next.every((c, i) => c === prev[i]);
        return same ? prev : next;
      });
      setSavedLoaded(true);
    };
    void refresh();
    const timerId = window.setInterval(refresh, 6000);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timerId);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Auto scene switch: happens once, when the time left reaches the trigger.
  // Kept in flight until OBS confirms, and tried again on the next second when it fails.
  useEffect(() => {
    if (!liveCd || presentationLinkMode || switchedRef.current || switchBusyRef.current) return;
    const { autoSwitchEnabled, autoSwitchScene, autoSwitchAtSeconds } = liveCd.obs;
    // The moment passed while the Dock was closed: switching now would only surprise people.
    if (reopenedRef.current) {
      reopenedRef.current = false;
      if (foundAtRef.current.remaining < (autoSwitchAtSeconds ?? 0) - 10 || (!foundAtRef.current.running && foundAtRef.current.remaining <= 0)) {
        switchedRef.current = true;
        return;
      }
    }
    if (!autoSwitchEnabled || !autoSwitchScene || remaining > (autoSwitchAtSeconds ?? 0)) return;
    // Held timers do not switch scenes; one that has just finished does.
    if (!running && remaining !== 0) return;
    switchBusyRef.current = true;
    void (async () => {
      try {
        await ensureObsConnected(undefined, undefined, { background: true });
        if (!dockObsClient.isConnected) throw new Error("OBS is not connected");
        await dockObsClient.call("SetCurrentProgramScene", { sceneName: autoSwitchScene });
        switchedRef.current = true;
        saveLive();
      } catch (err) {
        console.warn("[DockCountdowns] Auto scene switch failed:", err);
      } finally {
        switchBusyRef.current = false;
      }
    })();
  }, [remaining, running, liveCd, presentationLinkMode]);

  // Load OBS scenes on mount so card dropdowns have data
  useEffect(() => {
    if (presentationLinkMode) {
      setObsScenes([]);
      return;
    }
    loadObsScenes().then(setObsScenes);
  }, [presentationLinkMode]);

  // ── OBS ─────────────────────────────────────────────────────────────────

  const COUNTDOWN_SOURCE = DOCK_COUNTDOWN_SOURCE_NAME;
  const BG_SOURCE = DOCK_COUNTDOWN_BG_SOURCE_NAME;

  const getObsTargets = useCallback((cd: CountdownConfig, route = sceneRoute) => {
    if (!route.enabled || route.targets.length === 0) {
      return [{
        sceneName: resolveCountdownTargetScene(cd.obs.sceneName),
        contentSourceName: COUNTDOWN_SOURCE,
        backgroundSourceName: BG_SOURCE,
      }];
    }

    const selectedTargets = route.targets.map((target) => ({
      sceneName: target.sceneName,
      contentSourceName: dockObsClient.getSceneRouteSourceName("countdown", target.sceneName),
      backgroundSourceName: dockObsClient.getSceneRouteSourceName("countdown", target.sceneName, "Background"),
    }));
    if (!route.syncPresentation) return selectedTargets;

    return [
      ...selectedTargets,
      {
        sceneName: resolveCountdownTargetScene(),
        contentSourceName: COUNTDOWN_SOURCE,
        backgroundSourceName: BG_SOURCE,
      },
    ];
  }, [sceneRoute]);

  async function loadObsScenes(): Promise<string[]> {
    if (presentationLinkMode) return [];
    try {
      await ensureObsConnected(undefined, undefined, { background: true });
      if (!dockObsClient.isConnected) return [];
      const result = await dockObsClient.call("GetSceneList", {}) as { scenes: Array<{ sceneName: string }> };
      return result.scenes.map((s) => s.sceneName);
    } catch {
      return [];
    }
  }

  async function ensureObsScene(sceneName: string): Promise<void> {
    const scenes = await dockObsClient.call("GetSceneList", {}) as { scenes: Array<{ sceneName: string }> };
    const exists = scenes.scenes.some((s) => s.sceneName === sceneName);
    if (!exists) {
      await dockObsClient.call("CreateScene", { sceneName });
    }
  }

  async function ensureObsSource(
    sourceName: string,
    url: string,
    sceneName: string,
    opts?: { setTransform?: boolean },
  ): Promise<void> {
    await ensureObsScene(sceneName);

    const inputs = await dockObsClient.call("GetInputList", { inputKind: "browser_source" }) as { inputs: Array<{ inputName: string }> };
    const existing = inputs.inputs.find((i) => i.inputName === sourceName);

    if (existing) {
      await dockObsClient.call("SetInputSettings", {
        inputName: sourceName,
        inputSettings: { url, width: 1920, height: 1080, shutdown: false, restart_when_active: false },
      });
    } else {
      await dockObsClient.call("CreateInput", {
        sceneName,
        inputName: sourceName,
        inputKind: "browser_source",
        inputSettings: { url, width: 1920, height: 1080, shutdown: false, restart_when_active: false },
      });
    }

    const sceneItems = await dockObsClient.call("GetSceneItemList", { sceneName }) as { sceneItems: Array<{ sceneItemId: number; sourceName: string }> };
    let item = sceneItems.sceneItems.find((i) => i.sourceName === sourceName);

    if (!item && existing) {
      const addResult = await dockObsClient.call("CreateSceneItem", {
        sceneName,
        sourceName,
        sceneItemEnabled: true,
      }) as { sceneItemId: number };
      item = { sceneItemId: addResult.sceneItemId, sourceName };
    }

    if (item) {
      await dockObsClient.call("SetSceneItemEnabled", {
        sceneName,
        sceneItemId: item.sceneItemId,
        sceneItemEnabled: true,
      });

      if (opts?.setTransform) {
        const vs = await dockObsClient.call("GetVideoSettings", {}) as any;
        await dockObsClient.call("SetSceneItemTransform", {
          sceneName,
          sceneItemId: item.sceneItemId,
          sceneItemTransform: {
            positionX: 0, positionY: 0,
            boundsType: "OBS_BOUNDS_STRETCH",
            boundsWidth: vs.baseWidth, boundsHeight: vs.baseHeight,
            boundsAlignment: 0,
          },
        });
      }

      await dockObsClient.ensureTickerAboveSource(sceneName, sourceName).catch(() => { });
    }
  }

  async function hideObsSource(sourceName: string, sceneName: string): Promise<void> {
    const sceneItems = await dockObsClient.call("GetSceneItemList", { sceneName }) as { sceneItems: Array<{ sceneItemId: number; sourceName: string }> };
    const item = sceneItems.sceneItems.find((i) => i.sourceName === sourceName);
    if (item) {
      await dockObsClient.call("SetSceneItemEnabled", {
        sceneName,
        sceneItemId: item.sceneItemId,
        sceneItemEnabled: false,
      });
    }
  }

  type ObsTarget = ReturnType<typeof getObsTargets>[number];

  const isPresentationCountdown = (target: ObsTarget) => (
    target.sceneName === DOCK_PRESENTATION_SCENE_NAME && target.contentSourceName === COUNTDOWN_SOURCE
  );

  /** Background first, then the countdown, on one output. */
  async function showOnTarget(target: ObsTarget, cd: CountdownConfig, contentUrl: () => string, keepProgramScene: boolean): Promise<void> {
    // Hide any old countdown text before preparing the new background.
    // This prevents the previous text from appearing over a still-loading background.
    // A design with its own scene (routing off) may still create it, as before.
    if (target.contentSourceName !== COUNTDOWN_SOURCE) await dockObsClient.requireRouteScene(target.sceneName);
    await hideObsSource(target.contentSourceName, target.sceneName).catch(() => { });
    if (isLayoutDesign(cd) || cd.design) {
      // Layer designs draw their own background: make sure no old picture/video source shows behind them.
      await hideObsSource(target.backgroundSourceName, target.sceneName).catch(() => { });
    } else {
      const baseUrl = getOverlayBaseUrlSync();
      const bgPayload = { config: cd, baseUrl, timestamp: Date.now() };
      const bgUrl = `${baseUrl}/countdown-bg-overlay.html#data=${encodeURIComponent(JSON.stringify(bgPayload))}`;
      await ensureObsSource(target.backgroundSourceName, bgUrl, target.sceneName, { setTransform: true });
      // Give OBS a frame to paint the background before enabling the text source.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 280));
    }
    await ensureObsSource(target.contentSourceName, contentUrl(), target.sceneName, { setTransform: true });
    if (isPresentationCountdown(target)) {
      await dockObsClient.applyMcePresentationSourceVisibility(COUNTDOWN_SOURCE);
      await dockObsClient.showPresentationAfterSend(undefined, keepProgramScene).catch(() => { });
    }
  }

  const pushToObs = useCallback(async (cd: CountdownConfig, sync?: OverlaySyncState) => {
    if (presentationLinkMode) {
      await publishCountdownToPresentation(forPresentationLink(cd), sync);
      return;
    }

    setOutputError("");
    try {
      await ensureObsConnected();
      if (!dockObsClient.isConnected) return;
      const baseUrl = getOverlayBaseUrlSync();
      const payload: CountdownOverlayPayload = attachLayoutMode({ config: cd, baseUrl, timestamp: Date.now(), sync, reveal: false });
      const targets = getObsTargets(cd);
      // Already on screen: hand the change to the open page. A new address would make OBS reload it,
      // and the countdown would go off and come back on air.
      const open = sessionFor(cd.id, targets);
      if (open && await sendCountdownUpdate((type, data) => dockObsClient.call(type as never, data as never), open.session, payload)) return;
      const session = newSessionId();
      payload.session = session;
      const url = `${baseUrl}/countdown-overlay.html#data=${encodeURIComponent(JSON.stringify(payload))}`;
      const { sent, error } = await dockObsClient.liveSend(() => settleRouteSends(targets.map((target) => ({
        name: target.sceneName,
        run: async () => {
          await ensureObsSource(target.contentSourceName, url, target.sceneName);
          if (isPresentationCountdown(target)) await dockObsClient.applyMcePresentationSourceVisibility(COUNTDOWN_SOURCE);
        },
      }))));
      // Nothing showed: leave no session, so the next change is pushed properly again.
      writeCountdownSession(sent.length ? { session, countdownId: cd.id, targets: describeTargets(targets) } : null);
      backUp();
      if (error) setOutputError(error);
    } catch (err) {
      console.warn("[DockCountdowns] Failed to push to OBS:", err);
      setOutputError(err instanceof Error ? err.message : String(err));
    }
  }, [getObsTargets, presentationLinkMode]);

  // ── Actions ─────────────────────────────────────────────────────────────

  /** Where the clock is now, in the form the output page takes. */
  const syncNow = useCallback((): OverlaySyncState => ({ paused: !clock.running, remaining: clock.remaining }), [clock]);

  /** Shows the timer from its full time and starts it. */
  const showAndStart = useCallback(async (cd: CountdownConfig) => {
    const full = Math.floor(cd.timer.durationSeconds);
    const goLive = () => {
      switchedRef.current = false;
      clock.setOvertime(!!cd.overtime);
      clock.reset(full);
      clock.start();
      liveIdRef.current = cd.id;
      setLiveId(cd.id);
      saveLive(cd.id);
      trackOutputShown("countdown_shown", "dock", { themeName: countdownDesignName(cd) });
    };
    setOutputError("");
    setStarting(true);
    try {
      if (presentationLinkMode) {
        await publishCountdownToPresentation(forPresentationLink(cd));
        goLive();
        return;
      }

      await ensureObsConnected();
      if (!dockObsClient.isConnected) throw new Error(t("countdowns.obsNotConnected", "OBS is not connected."));
      const baseUrl = getOverlayBaseUrlSync();
      const targets = getObsTargets(cd);
      const session = newSessionId();
      const contentUrl = () => {
        const payload: CountdownOverlayPayload = attachLayoutMode({ config: cd, baseUrl, timestamp: Date.now(), sync: { paused: false, remaining: full }, reveal: true });
        payload.session = session;
        return `${baseUrl}/countdown-overlay.html#data=${encodeURIComponent(JSON.stringify(payload))}`;
      };

      // The Dock's own clock starts with the first output that shows, so a slow scene cannot hold it back.
      let started = false;
      const markLive = () => {
        if (started) return;
        started = true;
        writeCountdownSession({ session, countdownId: cd.id, targets: describeTargets(targets) });
        goLive();
      };

      // Every output starts at the same moment; one that fails does not stop the others.
      const { error } = await dockObsClient.liveSend(() => settleRouteSends(targets.map((target) => ({
        name: target.sceneName,
        run: async () => {
          // With chosen scenes, those are where it shows: the live scene stays as it is.
          await showOnTarget(target, cd, contentUrl, targets.length > 1);
          markLive();
        },
      }))));
      if (error) setOutputError(error);
    } catch (err) {
      console.warn("[DockCountdowns] Failed to show in OBS:", err);
      setOutputError(err instanceof Error ? err.message : String(err));
    } finally {
      setStarting(false);
    }
  }, [getObsTargets, presentationLinkMode, clock, t]);

  const onRouteSaved = useApplySavedRoute("countdown", sceneRoute, {
    apply: async ({ added }) => {
      const cd = liveCd;
      if (presentationLinkMode || !cd) return;
      setOutputError("");
      const open = readCountdownSession();
      const session = open?.countdownId === cd.id ? open.session : newSessionId();
      const baseUrl = getOverlayBaseUrlSync();
      const contentUrl = () => {
        const sync = syncNow();
        const payload: CountdownOverlayPayload = attachLayoutMode({ config: cd, baseUrl, timestamp: Date.now(), sync, reveal: true });
        payload.session = session;
        return `${baseUrl}/countdown-overlay.html#data=${encodeURIComponent(JSON.stringify(payload))}`;
      };
      const { error } = await dockObsClient.liveSend(() => settleRouteSends((added ? getObsTargets(cd, added) : []).map((target) => ({
        name: target.sceneName,
        // A Save in Output is not a click to show it: the live scene stays as it is.
        run: () => showOnTarget(target, cd, contentUrl, true),
      }))));
      // The pages that were already open keep their id, so later changes still reach every output in place.
      if (open?.countdownId === cd.id) {
        writeCountdownSession({ session, countdownId: cd.id, targets: describeTargets(getObsTargets(cd)) });
        backUp();
      }
      if (error) setOutputError(error);
    },
  });

  // OBS or the app was closed and opened again: carry on with the countdown that was on screen.
  const resumeRef = useRef<() => Promise<void>>(async () => { });
  resumeRef.current = async () => {
    if (!liveIdRef.current) {
      const found = await findLiveTimer((type, data) => dockObsClient.call(type, data));
      if (!found || liveIdRef.current) return;
      foundAtRef.current = clockAt(found);
      reopenedRef.current = true;
      switchedRef.current = found.switched ?? false;
      continueFrom(clock, found);
      liveIdRef.current = found.id;
      setLiveId(found.id);
    }
    const shown = () => countdownsRef.current.find((c) => c.id === liveIdRef.current);
    const session = readCountdownSession();
    // The app's own list may still be loading; the places come from what was sent, not from the design.
    if (!session || session.countdownId !== liveIdRef.current) return;
    const places = (JSON.parse(session.targets) as Array<[string, string]>).map(([sceneName, contentSourceName]) => ({
      contentSourceName,
      backgroundSourceName: contentSourceName === COUNTDOWN_SOURCE ? BG_SOURCE : dockObsClient.getSceneRouteSourceName("countdown", sceneName, "Background"),
    }));
    if (!await reloadBlankPages((type, data) => dockObsClient.call(type, data), places)) return;
    // The page works its time out from its address; a pause or a change made since is sent again.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 2000));
    const cd = shown();
    if (cd) await pushToObs(cd, syncNow());
  };
  useEffect(() => {
    if (presentationLinkMode) return;
    let timer = 0;
    // A few seconds after connecting, so OBS has had time to load its pages.
    const onStatus = () => {
      window.clearTimeout(timer);
      if (dockObsClient.isConnected) timer = window.setTimeout(() => { void resumeRef.current().catch(() => { }); }, liveIdRef.current ? 4000 : 500);
    };
    onStatus();
    const off = dockObsClient.onStatusChange(onStatus);
    return () => { window.clearTimeout(timer); off(); };
  }, [presentationLinkMode]);

  // The presentation link (OBS or vMix) is empty after the app restarts. Null means nothing has been sent
  // since, so nothing newer is replaced.
  const linkCheckedRef = useRef(false);
  useEffect(() => {
    if (!presentationLinkMode || !savedLoaded || linkCheckedRef.current) return;
    linkCheckedRef.current = true;
    const cd = liveCd;
    if (!cd) return;
    void (async () => {
      try {
        const state = await fetchPresentationState(getPresentationSettings().sessionId);
        if (state === null && liveIdRef.current === cd.id) await publishCountdownToPresentation(forPresentationLink(cd), syncNow());
      } catch { /* the app is not answering: leave the screen as it is */ }
    })();
  }, [presentationLinkMode, savedLoaded, liveCd]);

  /** The timer on screen stays usable, so a plan change never interrupts a service. */
  const isLocked = (cd: CountdownConfig) => cd.id !== liveIdRef.current && isCountdownLocked(cd, designLimit);
  const askUpgrade = () => showUpgradeModal(lockedTimeDesignMessage("countdown", designLimit));

  const handleStart = useCallback(async (cd: CountdownConfig) => {
    const finished = clock.remaining <= 0 && !cd.overtime;
    if (cd.id !== liveIdRef.current || finished) { await showAndStart(cd); return; }
    clock.start();
    saveLive();
    await pushToObs(cd, syncNow());
  }, [clock, showAndStart, pushToObs, syncNow]);

  const handlePause = useCallback(async (cd: CountdownConfig) => {
    clock.pause();
    saveLive();
    await pushToObs(cd, syncNow());
  }, [clock, pushToObs, syncNow]);

  /** Back to the full time, held on screen until Start. */
  const handleReset = useCallback(async (cd: CountdownConfig) => {
    clock.reset(cd.timer.durationSeconds);
    switchedRef.current = false;
    saveLive();
    await pushToObs(cd, syncNow());
  }, [clock, pushToObs, syncNow]);

  const handleStopAndRemove = useCallback(async (cd: CountdownConfig) => {
    endLive();
    writeCountdownSession(null);
    try {
      if (presentationLinkMode) {
        await clearPresentationScreen();
        return;
      }
      await ensureObsConnected();
      if (!dockObsClient.isConnected) return;
      await Promise.allSettled(getObsTargets(cd).flatMap((target) => [
        hideObsSource(target.backgroundSourceName, target.sceneName),
        hideObsSource(target.contentSourceName, target.sceneName),
      ]));
      await dockObsClient.returnToSceneBeforeSend().catch(() => { });
    } catch (err) {
      console.warn("[DockCountdowns] Failed to hide OBS sources:", err);
      setOutputError(err instanceof Error ? err.message : String(err));
    }
  }, [getObsTargets, presentationLinkMode]);

  /** The time already used stays used: a minute more on the duration is a minute more on the clock. */
  const handleDuration = useCallback(async (cd: CountdownConfig, seconds: number) => {
    const next = changeChoices(cd, { durationSeconds: seconds });
    if (cd.id !== liveIdRef.current) return;
    clock.adjust(seconds - cd.timer.durationSeconds);
    saveLive();
    await pushToObs(next, syncNow());
  }, [changeChoices, clock, pushToObs, syncNow]);

  /** The title, the bottom text or the "time up" words. On screen, the open page takes the change without starting over. */
  const handleWords = useCallback(async (cd: CountdownConfig, patch: Pick<TimerChoices, "title" | "bottomText" | "timeUpLabel" | "words">) => {
    const next = changeChoices(cd, patch);
    if (cd.id === liveIdRef.current) await pushToObs(next, syncNow());
  }, [changeChoices, pushToObs, syncNow]);

  const handleOvertime = useCallback(async (cd: CountdownConfig, runOut: RunOut) => {
    const on = runOut !== "stop";
    const next = changeChoices(cd, { overtime: on, timeUp: runOut === "time-up" });
    if (cd.id !== liveIdRef.current) return;
    clock.setOvertime(on);
    saveLive();
    await pushToObs(next, syncNow());
  }, [changeChoices, clock, pushToObs, syncNow]);

  const handleTextSize = useCallback(async (cd: CountdownConfig, size: CountdownTextSize) => {
    const next = { ...textSizes };
    if (size === "normal") delete next[cd.id];
    else next[cd.id] = size;
    setTextSizes(next);
    writeTextSizes(next);
    // On screen now: redraw it at the new size, carrying on from the same second.
    if (cd.id === liveIdRef.current) await pushToObs({ ...cd, textSize: next[cd.id] }, syncNow());
  }, [textSizes, pushToObs, syncNow]);

  const handleAutoSwitch = useCallback((cd: CountdownConfig, patch: Partial<OBSSettings>) => {
    const { autoSwitchEnabled, autoSwitchScene, autoSwitchAtSeconds } = { ...cd.obs, ...patch };
    changeChoices(cd, { autoSwitch: { autoSwitchEnabled, autoSwitchScene, autoSwitchAtSeconds } });
    // A changed setting is a new instruction, even if this run has already passed the old trigger.
    if (cd.id === liveIdRef.current) { switchedRef.current = false; saveLive(); }
  }, [changeChoices]);

  const openEditor = async (cd: CountdownConfig) => {
    setEditingCd(cd);
    setEditTitle(cd.title);
    setEditSubtitle(bottomTextOf(cd) ?? "");
    setEditMinutes(String(cd.timer.durationSeconds / 60));
    setEditBg({ ...cd.background });
    setEditMessage(cd.message ? { ...cd.message } : { text: "", color: "#ffffff", position: "below" });
    setEditBgUploadError("");
    setEditBgUploading(false);
  };

  // ── Render ──────────────────────────────────────────────────────────────

  // Countdowns with no title are leftovers: the built-ins always have one. Whatever is live or being edited stays.
  const emptyCountdowns = countdowns.filter((c) => !c.title.trim() && !c.id.startsWith("hardcoded-") && c.id !== liveId && c.id !== editingCd?.id);
  const deleteTimers = (ids: string[]) => {
    removeSavedCountdowns(ids);
    const gone = new Set(ids);
    setCountdowns((prev) => prev.filter((c) => !gone.has(c.id)));
  };

  // The cards keep one set of handlers for good, so a tick of the clock only redraws the timer on screen.
  const findCd = (id: string) => countdowns.find((c) => c.id === id);
  const withCd = <A extends unknown[]>(run: (cd: CountdownConfig, ...args: A) => unknown) => (id: string, ...args: A) => {
    const cd = findCd(id);
    if (cd) void run(cd, ...args);
  };
  const latest: StageTimerActions = {
    onAdjust: withCd((cd, delta: number) => handleDuration(cd, cd.timer.durationSeconds + delta)),
    // On screen the typed time is the time left, so the length moves by the difference.
    onTime: withCd((cd, seconds: number) => handleDuration(cd, cd.id === liveIdRef.current ? cd.timer.durationSeconds + seconds - clock.remaining : seconds)),
    onTitle: withCd((cd, title: string) => handleWords(cd, { title })),
    onBottomText: withCd((cd, bottomText: string) => handleWords(cd, { bottomText })),
    onDesignWord: withCd((cd, key: string, text: string) => handleWords(cd, { words: { ...readTimerChoices()[cd.id]?.words, [key]: text } })),
    onRunOut: withCd(handleOvertime),
    onTimeUpLabel: withCd((cd, timeUpLabel: string) => handleWords(cd, { timeUpLabel })),
    onTextSize: withCd(handleTextSize),
    onStart: withCd((cd) => (isLocked(cd) ? askUpgrade() : handleStart(cd))),
    onPause: withCd(handlePause),
    onReset: withCd(handleReset),
    onRemove: withCd(handleStopAndRemove),
    onEdit: withCd(openEditor),
    onDelete: (id) => deleteTimers([id]),
    onUnlock: askUpgrade,
    onOpenAutoSwitch: () => void loadObsScenes().then(setObsScenes),
    onAutoSwitch: withCd(handleAutoSwitch),
  };
  const latestRef = useRef(latest);
  latestRef.current = latest;
  const actions = useMemo(() => Object.fromEntries(
    (Object.keys(latestRef.current) as Array<keyof StageTimerActions>).map((key) => [
      key, (...args: unknown[]) => (latestRef.current[key] as (...a: unknown[]) => void)(...args),
    ]),
  ) as unknown as StageTimerActions, []);

  return (
    <div className="dock-tab-content" style={{ display: "flex", flexDirection: "column", height: "100%", position: "relative" }}>
      <StageTimerPanel
        timers={openFirst(countdowns, isLocked)}
        isLocked={isLocked}
        liveId={liveId}
        phase={liveCd ? timerPhase({ live: true, running, remaining, durationSeconds: liveCd.timer.durationSeconds, overtime: !!liveCd.overtime }) : "idle"}
        remaining={remaining}
        busy={starting}
        error={outputError}
        scenes={obsScenes}
        autoSwitchUnavailable={presentationLinkMode}
        untitledCount={emptyCountdowns.length}
        onClearUntitled={() => deleteTimers(emptyCountdowns.map((c) => c.id))}
        output={presentationLinkMode ? null : (
          <DockSceneRoutingControl
            module="countdown"
            route={sceneRoute}
            onRouteChange={updateSceneRoute}
            onSaved={onRouteSaved}
            title={t("sceneRouting.countdownOutput", "Countdown output")}
          />
        )}
        actions={actions}
      />

      {/* Edit Modal */}
      {editingCd && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 12, background: "rgba(3,7,18,0.72)", backdropFilter: "blur(4px)" }}
          onClick={() => setEditingCd(null)}>
          <div style={{ background: "var(--dock-surface, var(--surface))", border: "1px solid var(--dock-border, var(--border))", borderRadius: 14, width: "min(430px, 100%)", maxHeight: "min(720px, 92vh)", overflow: "hidden", display: "flex", flexDirection: "column", boxShadow: "0 18px 60px rgba(0,0,0,0.45)" }}
            onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "16px 18px", borderBottom: "1px solid var(--dock-border, var(--border))" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <div style={{ width: 34, height: 34, borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: "var(--dock-accent, var(--primary))", background: "rgba(59,130,246,0.12)" }}>
                  <Icon name="edit" size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--dock-text)" }}>{t("countdowns.editCountdown", "Edit Countdown")}</div>
                  <div style={{ marginTop: 2, fontSize: 10, color: "var(--dock-text-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {t("countdowns.editCountdownHint", "Update what appears before your service starts.")}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingCd(null)}
                aria-label={t("common.close", "Close")}
                title={t("common.close", "Close")}
                style={{ width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, border: "1px solid var(--dock-border, var(--border))", borderRadius: 7, background: "transparent", color: "var(--dock-text-dim)", cursor: "pointer" }}
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "16px 18px 20px", display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Essentials */}
              <div style={{ padding: 12, border: "1px solid var(--dock-border, var(--border))", borderRadius: 10, background: "rgba(255,255,255,0.025)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 10 }}>
                  <Icon name="tune" size={15} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: "var(--dock-text)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{t("countdowns.basics", "Basics")}</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 124px", gap: 10 }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <span style={{ fontSize: 10, color: "var(--dock-text-dim)" }}>{t("countdowns.topText", "Top text")}</span>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder={t("countdowns.topTextPlaceholder", "e.g. Starting soon (also names this countdown)")}
                      style={{ background: "rgba(0,0,0,0.22)", border: "1px solid var(--dock-border, var(--border))", borderRadius: 7, padding: "8px 9px", color: "var(--dock-text)", fontSize: 12, outline: "none", minWidth: 0 }}
                    />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: 10, color: "var(--dock-text-dim)" }}>{t("countdowns.durationMinutes", "Minutes")}</span>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={editMinutes}
                      onChange={(e) => setEditMinutes(e.target.value)}
                      style={{ background: "rgba(0,0,0,0.22)", border: "1px solid var(--dock-border, var(--border))", borderRadius: 7, padding: "8px 9px", color: "var(--dock-text)", fontSize: 12, outline: "none", width: "100%", boxSizing: "border-box" }}
                    />
                  </label>
                </div>
                {isLayoutDesign(editingCd) && bottomTextOf(editingCd) !== null && (
                  <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, marginTop: 10 }}>
                    <span style={{ fontSize: 10, color: "var(--dock-text-dim)" }}>{t("countdowns.bottomText", "Bottom text")}</span>
                    <input
                      type="text"
                      value={editSubtitle}
                      onChange={(e) => setEditSubtitle(e.target.value)}
                      placeholder={t("countdowns.bottomTextPlaceholder", "e.g. Until we begin")}
                      style={{ background: "rgba(0,0,0,0.22)", border: "1px solid var(--dock-border, var(--border))", borderRadius: 7, padding: "8px 9px", color: "var(--dock-text)", fontSize: 12, outline: "none", minWidth: 0 }}
                    />
                  </label>
                )}
              </div>

            {!isLayoutDesign(editingCd) && (<>
            {/* ── Background Section ─────────────────────────────── */}
            <div style={{ padding: 12, border: "1px solid var(--dock-border, var(--border))", borderRadius: 10, background: "rgba(255,255,255,0.025)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10 }}>
                <Icon name="image" size={15} />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--dock-text)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{t("countdowns.background", "Background")}</div>
                  <div style={{ marginTop: 2, fontSize: 10, color: "var(--dock-text-dim)" }}>{t("countdowns.backgroundHint", "Choose the visual behind the countdown.")}</div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {/* Type selector */}
                  <div style={{ display: "flex", gap: 4 }}>
                    {(["solid", "gradient", "image", "video", "transparent"] as BackgroundType[]).map((bgType) => (
                      <button key={bgType} type="button" onClick={() => { setEditBgUploadError(""); setEditBg((prev) => ({ ...prev, type: bgType })); }}
                        style={{ flex: 1, padding: "5px 0", borderRadius: 6, fontSize: 11, fontWeight: 500, border: `1px solid ${editBg.type === bgType ? "#6366f1" : "var(--dock-border, var(--border))"}`, background: editBg.type === bgType ? "rgba(99,102,241,0.2)" : "transparent", color: editBg.type === bgType ? "var(--accent-blue)" : "var(--dock-text-dim)", cursor: "pointer", textTransform: "capitalize" }}>
                        {t(`countdowns.backgroundType.${bgType}`, bgType)}
                      </button>
                    ))}
                  </div>

                  {/* Solid */}
                  {editBg.type === "solid" && (
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <input type="color" value={editBg.color} onChange={(e) => setEditBg((p) => ({ ...p, color: e.target.value }))}
                        style={{ width: 34, height: 34, borderRadius: 6, border: "1px solid var(--dock-border, var(--border))", cursor: "pointer", padding: 2, background: "transparent" }} />
                      <input type="text" value={editBg.color} onChange={(e) => setEditBg((p) => ({ ...p, color: e.target.value }))}
                        style={{ background: "rgba(0,0,0,0.3)", border: "1px solid var(--dock-border, var(--border))", borderRadius: 6, padding: "6px 10px", color: "var(--dock-text)", fontSize: 12, outline: "none", fontFamily: "monospace", flex: 1 }} />
                    </div>
                  )}

                  {/* Gradient */}
                  {editBg.type === "gradient" && (
                    <>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                          <span style={{ fontSize: 10, color: "var(--dock-text-dim)" }}>{t("common.start", "Start")}</span>
                          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                            <input type="color" value={editBg.gradientStart} onChange={(e) => setEditBg((p) => ({ ...p, gradientStart: e.target.value }))}
                              style={{ width: 28, height: 28, borderRadius: 4, border: "1px solid var(--dock-border, var(--border))", cursor: "pointer", padding: 1, background: "transparent" }} />
                            <input type="text" value={editBg.gradientStart} onChange={(e) => setEditBg((p) => ({ ...p, gradientStart: e.target.value }))}
                              style={{ background: "rgba(0,0,0,0.3)", border: "1px solid var(--dock-border, var(--border))", borderRadius: 4, padding: "4px 6px", color: "var(--dock-text)", fontSize: 10, outline: "none", fontFamily: "monospace", flex: 1 }} />
                          </div>
                        </div>
                        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                          <span style={{ fontSize: 10, color: "var(--dock-text-dim)" }}>{t("bgPicker.end", "End")}</span>
                          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                            <input type="color" value={editBg.gradientEnd} onChange={(e) => setEditBg((p) => ({ ...p, gradientEnd: e.target.value }))}
                              style={{ width: 28, height: 28, borderRadius: 4, border: "1px solid var(--dock-border, var(--border))", cursor: "pointer", padding: 1, background: "transparent" }} />
                            <input type="text" value={editBg.gradientEnd} onChange={(e) => setEditBg((p) => ({ ...p, gradientEnd: e.target.value }))}
                              style={{ background: "rgba(0,0,0,0.3)", border: "1px solid var(--dock-border, var(--border))", borderRadius: 4, padding: "4px 6px", color: "var(--dock-text)", fontSize: 10, outline: "none", fontFamily: "monospace", flex: 1 }} />
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <span style={{ fontSize: 10, color: "var(--dock-text-dim)" }}>{t("bgPicker.angle", "Angle")}: {editBg.gradientAngle}°</span>
                        <input type="range" min={0} max={360} value={editBg.gradientAngle}
                          onChange={(e) => setEditBg((p) => ({ ...p, gradientAngle: Number(e.target.value) }))}
                          style={{ width: "100%", accentColor: "#6366f1" }} />
                      </div>
                    </>
                  )}

                  {/* Image */}
                  {editBg.type === "image" && (
                    <>
                      {(editBg.type === "image" && editBg.imageUrl) ? (
                        <div style={{ position: "relative", borderRadius: 8, overflow: "hidden" }}>
                          <img src={editBg.imageUrl} alt="" style={{ width: "100%", height: 80, objectFit: "cover", display: "block" }} />
                          <div style={{ position: "absolute", bottom: 4, right: 4, display: "flex", gap: 4 }}>
                            <button type="button" onClick={() => editBgFileRef.current?.click()}
                              style={{ padding: "3px 8px", borderRadius: 4, background: "rgba(0,0,0,0.7)", color: "#fff", fontSize: 10, border: "none", cursor: "pointer" }}>{t("common.replace", "Replace")}</button>
                            <button type="button" onClick={async () => {
                              if (editBg.assetId) await deleteCountdownAsset(editBg.assetId).catch(() => { });
                              setEditBg((p) => ({ ...p, type: "solid", imageUrl: "", assetId: "", builtinId: "", source: "upload" }));
                            }}
                              style={{ padding: "3px 8px", borderRadius: 4, background: "rgba(220,38,38,0.8)", color: "#fff", fontSize: 10, border: "none", cursor: "pointer" }}>{t("common.remove", "Remove")}</button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div style={{ display: "flex", gap: 6 }}>
                            {editBgUploading ? (
                              <div style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: "1px dashed var(--dock-border, var(--border))", background: "rgba(0,0,0,0.2)", color: "var(--dock-text-dim)", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                                {t("common.uploading", "Uploading…")}
                              </div>
                            ) : (
                              <button type="button" onClick={() => { setEditBgUploadError(""); editBgFileRef.current?.click(); }}
                                style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: "1px dashed var(--dock-border, var(--border))", background: "rgba(0,0,0,0.2)", color: "var(--dock-text-dim)", fontSize: 12, fontWeight: 500, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                                <Upload size={14} /> {t("common.upload", "Upload")}
                              </button>
                            )}
                            <button type="button" onClick={async () => {
                              setEditBgMediaModal(true);
                              setEditMediaLoading(true);
                              try {
                                const { getAllMedia } = await import("../../library/libraryDb");
                                const all = await getAllMedia();
                                setEditMediaItems(all.filter((m) => m.type === "image"));
                              } catch { setEditMediaItems([]); }
                              setEditMediaLoading(false);
                            }}
                              style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: "1px dashed var(--dock-border, var(--border))", background: "rgba(0,0,0,0.2)", color: "var(--dock-text-dim)", fontSize: 12, fontWeight: 500, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                              <Icon name="folder" size={14} /> {t("common.library", "Library")}
                            </button>
                          </div>
                          {editBgUploadError && (
                            <div style={{ fontSize: 10, color: "#ef4444", lineHeight: 1.3 }}>{editBgUploadError}</div>
                          )}
                        </>
                      )}
                      {/* Image fit */}
                      <div style={{ display: "flex", gap: 4 }}>
                        {(["cover", "contain", "stretch"] as ImageFit[]).map((fit) => (
                          <button key={fit} type="button" onClick={() => setEditBg((p) => ({ ...p, imageFit: fit }))}
                            style={{ flex: 1, padding: "4px 0", borderRadius: 6, fontSize: 10, fontWeight: 500, border: `1px solid ${editBg.imageFit === fit ? "#6366f1" : "var(--dock-border, var(--border))"}`, background: editBg.imageFit === fit ? "rgba(99,102,241,0.2)" : "transparent", color: editBg.imageFit === fit ? "var(--accent-blue)" : "var(--dock-text-dim)", cursor: "pointer", textTransform: "capitalize" }}>
                            {t(`countdowns.imageFit.${fit}`, fit)}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <span style={{ fontSize: 10, color: "var(--dock-text-dim)" }}>{t("countdowns.brightness", "Brightness")}: {editBg.brightness}%</span>
                        <input type="range" min={10} max={200} value={editBg.brightness}
                          onChange={(e) => setEditBg((p) => ({ ...p, brightness: Number(e.target.value) }))}
                          style={{ width: "100%", accentColor: "#6366f1" }} />
                      </div>
                    </>
                  )}

                  {/* Video */}
                  {editBg.type === "video" && (
                    <>
                      {(editBg.type === "video" && editBg.videoUrl) ? (
                        <div style={{ position: "relative", borderRadius: 8, overflow: "hidden", background: "#000" }}>
                          <video src={editBg.videoUrl} muted loop style={{ width: "100%", height: 80, objectFit: "cover", display: "block" }} />
                          <div style={{ position: "absolute", bottom: 4, right: 4, display: "flex", gap: 4 }}>
                            <button type="button" onClick={() => editBgFileRef.current?.click()}
                              style={{ padding: "3px 8px", borderRadius: 4, background: "rgba(0,0,0,0.7)", color: "#fff", fontSize: 10, border: "none", cursor: "pointer" }}>{t("common.replace", "Replace")}</button>
                            <button type="button" onClick={async () => {
                              if (editBg.assetId) await deleteCountdownAsset(editBg.assetId).catch(() => { });
                              setEditBg((p) => ({ ...p, type: "solid", videoUrl: "", assetId: "", builtinId: "", source: "upload" }));
                            }}
                              style={{ padding: "3px 8px", borderRadius: 4, background: "rgba(220,38,38,0.8)", color: "#fff", fontSize: 10, border: "none", cursor: "pointer" }}>{t("common.remove", "Remove")}</button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div style={{ display: "flex", gap: 6 }}>
                            {editBgUploading ? (
                              <div style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: "1px dashed var(--dock-border, var(--border))", background: "rgba(0,0,0,0.2)", color: "var(--dock-text-dim)", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                                {t("common.uploading", "Uploading…")}
                              </div>
                            ) : (
                              <button type="button" onClick={() => { setEditBgUploadError(""); editBgFileRef.current?.click(); }}
                                style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: "1px dashed var(--dock-border, var(--border))", background: "rgba(0,0,0,0.2)", color: "var(--dock-text-dim)", fontSize: 12, fontWeight: 500, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                                <Upload size={14} /> {t("common.upload", "Upload")}
                              </button>
                            )}
                            <button type="button" onClick={async () => {
                              setEditBgMediaModal(true);
                              setEditMediaLoading(true);
                              try {
                                const { getAllMedia } = await import("../../library/libraryDb");
                                const all = await getAllMedia();
                                setEditMediaItems(all.filter((m) => m.type === "video"));
                              } catch { setEditMediaItems([]); }
                              setEditMediaLoading(false);
                            }}
                              style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: "1px dashed var(--dock-border, var(--border))", background: "rgba(0,0,0,0.2)", color: "var(--dock-text-dim)", fontSize: 12, fontWeight: 500, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                              <Icon name="folder" size={14} /> {t("common.library", "Library")}
                            </button>
                          </div>
                          {editBgUploadError && (
                            <div style={{ fontSize: 10, color: "#ef4444", lineHeight: 1.3 }}>{editBgUploadError}</div>
                          )}
                        </>
                      )}
                      <div style={{ display: "flex", gap: 10, marginBottom: 4 }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--dock-text-dim)", cursor: "pointer" }}>
                          <input type="checkbox" checked={editBg.loop} onChange={(e) => setEditBg((p) => ({ ...p, loop: e.target.checked }))} style={{ accentColor: "#6366f1" }} /> {t("ministry.loop", "Loop")}
                        </label>
                        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--dock-text-dim)", cursor: "pointer" }}>
                          <input type="checkbox" checked={editBg.muted} onChange={(e) => setEditBg((p) => ({ ...p, muted: e.target.checked }))} style={{ accentColor: "#6366f1" }} /> {t("countdowns.muted", "Muted")}
                        </label>
                      </div>
                    </>
                  )}




                  {/* Hidden file input */}
                  <input ref={editBgFileRef} type="file" accept={backgroundFileAccept()} style={{ display: "none" }}
                    onChange={async (e) => {
                      const files = e.target.files;
                      if (!files?.length) return;
                      const file = files[0];
                      const result = validateMediaFile(file);
                      if (!result.valid) {
                        setEditBgUploadError(result.error || t("media.unsupportedFileType", "Unsupported file type"));
                        if (editBgFileRef.current) editBgFileRef.current.value = "";
                        return;
                      }
                      setEditBgUploadError("");
                      setEditBgUploading(true);
                      try {
                        if (editBg.assetId) await deleteCountdownAsset(editBg.assetId).catch(() => { });
                        const { assetId, overlayUrl } = await saveCountdownAsset(file);
                        const isImage = result.mediaType === "image";
                        setEditBg((p) => ({
                          ...p,
                          type: isImage ? "image" : "video",
                          source: "upload",
                          assetId,
                          builtinId: "",
                          imageUrl: isImage ? overlayUrl : p.imageUrl,
                          videoUrl: !isImage ? overlayUrl : p.videoUrl,
                        }));
                      } catch (err) {
                        const msg = err instanceof Error ? err.message : String(err);
                        console.warn("[DockCountdowns] Upload failed:", msg);
                        setEditBgUploadError(msg);
                      } finally {
                        setEditBgUploading(false);
                        if (editBgFileRef.current) editBgFileRef.current.value = "";
                      }
                    }} />

                  {/* Media library modal */}
                  {editBgMediaModal && (
                    <div style={{ border: "1px solid var(--dock-border, var(--border))", borderRadius: 8, padding: 10, background: "rgba(0,0,0,0.3)" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--dock-text)" }}>{t("common.chooseFromLibrary", "Choose from Library")}</span>
                        <button type="button" onClick={() => { setEditBgMediaModal(false); setEditMediaSearch(""); }}
                          style={{ background: "none", border: "none", color: "var(--dock-text-dim)", cursor: "pointer", fontSize: 16 }}>×</button>
                      </div>
                      <input type="text" placeholder={t("common.searchEllipsis", "Search...")} value={editMediaSearch} onChange={(e) => setEditMediaSearch(e.target.value)}
                        style={{ background: "rgba(0,0,0,0.3)", border: "1px solid var(--dock-border, var(--border))", borderRadius: 6, padding: "6px 10px", color: "var(--dock-text)", fontSize: 12, outline: "none", width: "100%", marginBottom: 8 }} />
                      <div style={{ maxHeight: 180, overflowY: "auto" }}>
                        {editMediaLoading ? (
                          <div style={{ padding: 16, textAlign: "center", color: "var(--dock-text-dim)", fontSize: 12 }}>{t("common.loading", "Loading…")}</div>
                        ) : editMediaItems.length === 0 ? (
                          <div style={{ padding: 16, textAlign: "center", color: "var(--dock-text-dim)", fontSize: 12 }}>{t("media.noMediaFilesFound", "No media files found")}</div>
                        ) : (
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                            {fuzzyFilter(editMediaItems, editMediaSearch, (m) => m.name)
                              .map((item) => (
                                <button key={item.id} type="button"
                                  onClick={() => {
                                    const isImage = item.type === "image";
                                    setEditBg((p) => ({
                                      ...p,
                                      type: isImage ? "image" : "video",
                                      source: "media-library",
                                      assetId: "",
                                      builtinId: "",
                                      imageUrl: isImage ? (item.url || "") : p.imageUrl,
                                      videoUrl: !isImage ? (item.url || "") : p.videoUrl,
                                    }));
                                    setEditBgMediaModal(false);
                                    setEditMediaSearch("");
                                  }}
                                  style={{ borderRadius: 6, overflow: "hidden", border: "2px solid transparent", cursor: "pointer", background: "none", padding: 0, textAlign: "left" }}
                                  title={item.name}>
                                  <div style={{ width: "100%", height: 50, backgroundImage: `url(${item.thumbnailUrl || item.url})`, backgroundSize: "cover", backgroundPosition: "center" }} />
                                  <div style={{ fontSize: 9, padding: "3px 4px", color: "var(--dock-text-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</div>
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
            </div>

            </>)}
            {/* ── Message Section ────────────────────────────────── */}
            {showsMessage(editingCd) && <div style={{ padding: 12, border: "1px solid var(--dock-border, var(--border))", borderRadius: 10, background: "rgba(255,255,255,0.025)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10 }}>
                <Icon name="text_fields" size={15} />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--dock-text)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{t("countdowns.message", "Message")}</div>
                  <div style={{ marginTop: 2, fontSize: 10, color: "var(--dock-text-dim)" }}>{t("countdowns.messageHint", "Add a short line below or above the timer.")}</div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontSize: 10, color: "var(--dock-text-dim)" }}>{t("countdowns.messageText", "Message text")}</span>
                  <input
                    type="text"
                    value={editMessage.text}
                    onChange={(e) => setEditMessage((p) => ({ ...p, text: e.target.value }))}
                    placeholder={t("countdowns.messagePlaceholder", "e.g. Welcome to our service")}
                    style={{ background: "rgba(0,0,0,0.22)", border: "1px solid var(--dock-border, var(--border))", borderRadius: 7, padding: "8px 9px", color: "var(--dock-text)", fontSize: 12, outline: "none" }}
                  />
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 10 }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: 10, color: "var(--dock-text-dim)" }}>{t("common.color", "Color")}</span>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input type="color" value={editMessage.color} onChange={(e) => setEditMessage((p) => ({ ...p, color: e.target.value }))}
                        style={{ width: 32, height: 32, borderRadius: 6, border: "1px solid var(--dock-border, var(--border))", cursor: "pointer", padding: 1, background: "transparent" }} />
                      <input type="text" value={editMessage.color} onChange={(e) => setEditMessage((p) => ({ ...p, color: e.target.value }))}
                        style={{ background: "rgba(0,0,0,0.22)", border: "1px solid var(--dock-border, var(--border))", borderRadius: 7, padding: "8px 7px", color: "var(--dock-text)", fontSize: 11, outline: "none", fontFamily: "monospace", flex: 1, minWidth: 0 }} />
                    </div>
                  </label>
                  <div>
                    <span style={{ display: "block", marginBottom: 4, fontSize: 10, color: "var(--dock-text-dim)" }}>{t("ministry.position", "Position")}</span>
                    <div style={{ display: "flex", gap: 4 }}>
                      {(["above", "below"] as const).map((pos) => (
                        <button key={pos} type="button" onClick={() => setEditMessage((p) => ({ ...p, position: pos }))}
                          style={{ flex: 1, padding: "8px 4px", borderRadius: 7, border: "1px solid var(--dock-border, var(--border))", background: editMessage.position === pos ? "rgba(59,130,246,0.18)" : "rgba(0,0,0,0.18)", color: editMessage.position === pos ? "var(--dock-accent, var(--primary))" : "var(--dock-text-dim)", fontSize: 11, cursor: "pointer", textTransform: "capitalize" }}>
                          {t(`countdowns.messagePosition.${pos}`, pos)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>}

            </div>

            {/* Actions stay visible while the editor content scrolls. */}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", padding: "12px 18px", borderTop: "1px solid var(--dock-border, var(--border))", background: "var(--dock-surface, var(--surface))", flexShrink: 0 }}>
              <button type="button" className="dock-btn dock-btn--small" onClick={() => setEditingCd(null)} style={{ fontSize: 11 }}>
                {t("common.cancel", "Cancel")}
              </button>
              <button type="button" className="dock-btn dock-btn--small dock-btn--success" onClick={async () => {
                const mins = parseFloat(editMinutes) || 0;
                const secs = Math.round(mins * 60);
                const updatedCd: CountdownConfig = {
                  ...editingCd,
                  title: editTitle.trim() || editingCd.title,
                  text: isLayoutDesign(editingCd) ? { ...editingCd.text, title: editTitle.trim() || editingCd.text.title, subtitle: editSubtitle.trim() } : editingCd.text,
                  timer: { ...editingCd.timer, durationSeconds: secs || editingCd.timer.durationSeconds },
                  background: { ...editBg },
                  message: editMessage.text.trim() ? { ...editMessage } : undefined,
                };
                const bottomText = isLayoutDesign(editingCd) ? editSubtitle.trim() : editMessage.position === "above" ? undefined : editMessage.text.trim();
                changeChoices(editingCd, {
                  ...(secs > 0 ? { durationSeconds: secs } : {}),
                  ...(editTitle.trim() ? { title: editTitle.trim() } : {}),
                  ...(bottomTextOf(editingCd) === bottomText ? {} : { bottomText }),
                });
                setCountdowns((prev) => prev.map((c) => c.id === editingCd.id ? updatedCd : c));
                setEditingCd(null);
              }} style={{ fontSize: 11 }}>
                {t("common.save", "Save")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
