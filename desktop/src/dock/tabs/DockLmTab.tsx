import { uiLocale } from "../../i18n/uiLocale";
import i18n from "../../i18n";
import { uiText } from "../../i18n/uiText";
import { useReportedProblem } from "../../services/activityTracking";
import { loadLmSettings as loadSettings, saveLmSettings as saveSettings, type LmDockSettings, type LmOverlayMode } from "../../services/lmSettings";
export { normalizeLmOverlayMode } from "../../services/lmSettings";
import { resolveScriptureProjection, isConfidentScriptureSuggestion } from "../../services/scriptureProjection";
import { useState, useEffect, useCallback, useRef, useMemo, type MutableRefObject } from "react";
import { useTranslation } from "react-i18next";
import { useInstalledTranslations } from "../useInstalledTranslations";
import { Copy, Edit2, MonitorUp, Check, StickyNote, MoreHorizontal, X, MicOff, StopCircle, HelpCircle } from "../../components/icons/NativeIcons";
import ModalDialog, { ModalPanel } from "../../components/ModalDialog";
import { useAppTheme } from "../../hooks/useAppTheme";
import { dockObsClient, type DockObsStatus } from "../dockObsClient";
import { promptIfObsDisconnected } from "../obsConnectPrompt";
import {
  dockClient,
  DOCK_BIBLE_LIVE_THEME_KEY,
  type DockStateMessage,
  type DockCommandType,
} from "../../services/dockBridge";
import type { DockPresentationOutputTarget } from "../dockPresentationTarget";
import { isPresentationLinkTarget } from "../dockPresentationTarget";
import type { VoiceBibleCandidate, TranscriptEntry } from "../../services/voiceBibleTypes";
import { HeardVerseCard, HeardVerseEditForm, HeardVerseMenu, formatHeardVerseForCopy } from "./VerseAiHeardVerse";

import { parseScriptureReference } from "../../services/scriptureParser";
import { trackStsPushToLive, trackTranscriptCreated } from "../../services/tracking";
import { onCreditChange, isProUnlocked } from "../../services/credits";
import Icon from "../DockIcon";
import { getUserScopedKey } from "../../services/userScopedStorage";
import { getDockPlan } from "../dockEntitlement";
import { readNativeDockSetting, writeNativeDockSetting } from "../../services/localDockSettings";
import { getOverlayBaseUrlSync } from "../../services/overlayUrl";
import { getEnvConfig } from "../../services/envConfig";
import type { LmDockSnapshot } from "../../services/lmDockService";
import { publishDockStagedItemToPresentation } from "../../services/presentationDockBridge";
import {
  appendTextToDockNotes,
  resolveDockNotesPresentationSettings,
} from "../dockNotesStorage";
import {
  loadDockBibleOutputPreferences,
  resolveDockBibleReferenceLabels,
  resolveDockBibleThemeForOverlayMode,
} from "../dockBibleThemeResolution";
import {
  pickNewestLiveBibleSnapshot,
  resolveLmEffectiveOverlayMode,
  resolveLmReferencePrefs,
  resolveLmVerseLineCount,
  type LiveBibleStyleHints,
} from "../lmBibleStyle";
import {
  createDockNotesAppendCommand,
  postDockNotesAppendCommand,
} from "../../services/dockNotesInterop";
import { getRecommendedPollingInterval } from "../../services/performanceManager";
import DockNotesTextTools from "../components/DockNotesTextTools";
import { formatNoteText, type NoteTextToolAction } from "../noteTextTools";
import { loadDockSceneRoute } from "../dockSceneRouting";
import { runRouteSends } from "../routeSends";
import { fitPopover } from "../useKeepInViewport";

type LmStatus = "idle" | "requesting-mic" | "connecting" | "listening" | "error";

const PREFERRED_MIC_STORAGE_KEY = "ocs-speech-to-scripture-mic-id";
const HISTORY_STORAGE_KEY = "ocs-lm-dock-history";
const MAX_HISTORY = 50;
const MAX_TRANSCRIPT_LINES = 40;
const MAX_QUEUE_SIZE = 3;
const LM_QUEUE_RETENTION_MS = 90_000;
/**
 * Auto-push only acts on a verse detected moments ago. Anything older is
 * history: it stays clickable, but is never sent to the screen on its own.
 */
export const LM_AUTO_PUSH_MAX_AGE_MS = 15_000;
const LM_LIVE_VERSE_STORAGE_KEY = "ocs-lm-dock-live-verse";
const SUGGESTION_COOLDOWN_MS = 60_000;
// The relay is local-only. Poll often enough for a detected reference to feel live;
// performanceManager still applies a device-specific minimum interval.
const LM_RELAY_POLL_MS = 500;
const LM_RELAY_HIDDEN_POLL_MS = 2_000;
export const LM_COMPACT_HEIGHT_PX = 400;
const DEFAULT_SUGGESTIONS_HEIGHT_PERCENT = 42;
const MIN_SUGGESTIONS_HEIGHT_PERCENT = 18;
const MAX_SUGGESTIONS_HEIGHT_PERCENT = 72;

export function isLmCompactHeight(height: number): boolean {
  return Number.isFinite(height) && height > 0 && height < LM_COMPACT_HEIGHT_PX;
}

function clampSuggestionsHeightPercent(value: number): number {
  return Math.min(
    MAX_SUGGESTIONS_HEIGHT_PERCENT,
    Math.max(MIN_SUGGESTIONS_HEIGHT_PERCENT, value),
  );
}

async function loadLmDockService() {
  const module = await import("../../services/lmDockService");
  return module.lmDockService;
}

interface DockLmTabProps {
  presentationOutputTarget?: DockPresentationOutputTarget;
  enablePresentationMicControls?: boolean;
  onNavigateToBible?: () => void;
  /**
   * "bible": shown at the top of the Dock's Bible tab. It has a compact view
   * (live transcript and heard verses) and an enlarged view that fills the
   * Bible tab with every Verse AI tool.
   */
  variant?: "standalone" | "bible";
  /** Jump to the verse in the Bible tab ("Open in Bible"). */
  onOpenInBible?: () => void;
  /** "bible" variant: true while Verse AI fills the Bible tab. */
  expanded?: boolean;
  /** "bible" variant: shown as its own column in a wide dock. The transcript sits at the top and the heard verses at the bottom. */
  column?: boolean;
  /** "bible" variant: true when only the Verse AI header shows. */
  collapsed?: boolean;
  onToggleExpanded?: () => void;
  onToggleCollapsed?: () => void;
  /** "bible" variant: status, heard-verse count and newest verse for the Bible tab. */
  onActivity?: (activity: VerseAiActivity) => void;
  /** "bible" variant: lets the Bible tab's suggestion banner show a heard verse. */
  controlRef?: MutableRefObject<VerseAiControl | null>;
  /** "bible" variant: each increase opens the settings panel (from the gear on the Verse AI bar). */
  settingsRequest?: number;
  /** "bible" variant: the live microphone level (0 to 1) the app reports, for the Verse AI bar's meter. */
  onInputLevel?: (level: number) => void;
}

export interface VerseAiHeardSummary {
  key: string;
  label: string;
  snippet: string;
  suggestion: boolean;
}

export interface VerseAiActivity {
  status: "listening" | "starting" | "off" | "offline";
  heard: number;
  /** The most recently heard verse, newest first. */
  latest: VerseAiHeardSummary | null;
  /** The newest heard verses (queue first, then suggestions), newest first. Shown as chips in the Bible tab. */
  recent: VerseAiHeardSummary[];
  /** A short notice for the Bible tab, such as "NLT is not installed". */
  notice?: string | null;
}

/** How many heard verses the Bible tab keeps as chips. */
export const VERSE_AI_CHIP_LIMIT = 6;

export interface VerseAiControl {
  /** Puts a heard verse on screen, exactly like its Show button. */
  showHeardVerse: (key: string) => void;
}

/** In the small view at the top of the Bible tab, only the newest verses show. */
export const VERSE_AI_COMPACT_LIMIT = 2;
/** A wide dock's Verse AI column has room for a longer list of heard verses. */
const VERSE_AI_COLUMN_LIMIT = 20;

/**
 * A heard verse the operator corrected in the Verse AI tab. The edited reference,
 * version and text are what goes on screen; everything else is a normal candidate.
 */
export type VerseAiEditedCandidate = VoiceBibleCandidate & {
  editedTranslation?: string;
  editedText?: string;
};

interface FreshnessInfo {
  label: string;
  color: string;
  level: "fresh" | "warning" | "stale";
}

interface LiveBibleThemeSnapshot extends LiveBibleStyleHints {
  fullscreen?: {
    themeId?: string;
    themeSettings?: Record<string, unknown>;
    liveOverrides?: Record<string, unknown> | null;
  };
  lowerThird?: {
    themeId?: string;
    themeSettings?: Record<string, unknown>;
    liveOverrides?: Record<string, unknown> | null;
  };
}

const BIBLE_BACKGROUND_SETTING_KEYS = [
  "backgroundType",
  "backgroundColor",
  "backgroundColorEnd",
  "bgGradientAngle",
  "backgroundImage",
  "backgroundImageFilePath",
  "backgroundPattern",
  "backgroundVideo",
  "backgroundVideoFilePath",
  "backgroundOpacity",
  "fullscreenShadeEnabled",
  "fullscreenShadeColor",
  "fullscreenShadeOpacity",
  "boxBackground",
  "boxOpacity",
  "boxBackgroundImage",
] as const;

function mergeBibleBackgroundSettings(
  baseSettings: Record<string, unknown>,
  bibleSettings: Record<string, unknown>,
): Record<string, unknown> {
  const backgroundSettings: Record<string, unknown> = {};
  for (const key of BIBLE_BACKGROUND_SETTING_KEYS) {
    if (key in bibleSettings) backgroundSettings[key] = bibleSettings[key];
  }
  return { ...baseSettings, ...backgroundSettings };
}

async function resolveLmBibleTheme(
  overlayMode: LmOverlayMode,
  liveSnapshot: LiveBibleThemeSnapshot | null,
) {
  const resolvedBibleTheme = await resolveDockBibleThemeForOverlayMode(overlayMode);
  const liveTheme = overlayMode === "fullscreen"
    ? liveSnapshot?.fullscreen
    : liveSnapshot?.lowerThird;
  if (!liveTheme?.themeSettings) return resolvedBibleTheme;

  return {
    ...resolvedBibleTheme,
    themeId: liveTheme.themeId || resolvedBibleTheme.themeId,
    themeSettings: liveTheme.themeSettings,
    liveOverrides: liveTheme.liveOverrides === undefined
      ? resolvedBibleTheme.liveOverrides
      : liveTheme.liveOverrides,
  };
}

function loadLiveBibleThemeSnapshot(): LiveBibleThemeSnapshot | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(getUserScopedKey(DOCK_BIBLE_LIVE_THEME_KEY));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveBibleThemeSnapshot;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export interface RetainedLmCandidate {
  key: string;
  candidate: VoiceBibleCandidate;
  detectedAt: number;
  lastSeenAt: number;
}

function getFreshness(detectedAt: number, now: number): FreshnessInfo {
  const elapsed = (now - detectedAt) / 1000;
  if (elapsed <= 10) return { label: uiText("dock.ui.sAgo", "{{elapsed}}s ago", { elapsed: Math.round(elapsed) }), color: "#4caf50", level: "fresh" };
  if (elapsed <= 20) return { label: uiText("dock.ui.sAgo", "{{elapsed}}s ago", { elapsed: Math.round(elapsed) }), color: "#FFC107", level: "warning" };
  return { label: uiText("dock.ui.sAgo2", "~{{elapsed}}s ago", { elapsed: Math.round(elapsed) }), color: "#EF4444", level: "stale" };
}

export function isLmAutoPushSuppressed(
  lastPushedAt: number | undefined,
  nowMs: number,
  duplicateWindowSec: number,
): boolean {
  if (!lastPushedAt) return false;
  const windowMs = Math.max(0, Number(duplicateWindowSec) || 0) * 1000;
  return windowMs > 0 && nowMs - lastPushedAt < windowMs;
}

export function getSelectedTranscriptEntries(
  entries: TranscriptEntry[],
  selectedEntryIds: ReadonlySet<string>,
): TranscriptEntry[] {
  return entries.filter((entry) => selectedEntryIds.has(entry.id));
}

export function getLmCandidateKey(candidate: Pick<VoiceBibleCandidate, "book" | "chapter" | "verse">): string {
  return `${candidate.book}:${candidate.chapter}:${candidate.verse}`;
}

/** True when a detection is recent enough to be auto-pushed. Unknown age = not fresh. */
export function isFreshForLmAutoPush(detectedAt: number | undefined, nowMs: number): boolean {
  if (!detectedAt || !Number.isFinite(detectedAt)) return false;
  const age = nowMs - detectedAt;
  return age >= -5_000 && age <= LM_AUTO_PUSH_MAX_AGE_MS;
}

export function claimNextLmAutoPushCandidate<T extends { key: string; candidate: VoiceBibleCandidate }>(
  candidates: T[],
  claimedKeys: Set<string>,
  lastPushedAt: ReadonlyMap<string, number>,
  nowMs: number,
  duplicateWindowSec: number,
): T | null {
  const target = candidates.find(({ key, candidate }) => (
    !claimedKeys.has(key) &&
    !isLmAutoPushSuppressed(
      lastPushedAt.get(getLmCandidateKey(candidate)),
      nowMs,
      duplicateWindowSec,
    )
  ));

  if (target) claimedKeys.add(target.key);
  return target ?? null;
}

export function mergeRetainedLmQueue(
  current: RetainedLmCandidate[],
  incoming: VoiceBibleCandidate[],
  nowMs: number,
  retentionMs = LM_QUEUE_RETENTION_MS,
): RetainedLmCandidate[] {
  const previous = new Map(current.map((item) => [item.key, item]));
  const next = new Map<string, RetainedLmCandidate>();
  for (const [index, candidate] of incoming.entries()) {
    const key = getLmCandidateKey(candidate);
    const existing = previous.get(key);
    const newlySelected = index === 0 && current[0]?.key !== key;
    next.set(key, {
      key,
      candidate,
      detectedAt: candidate.detectedAt ?? (newlySelected || !existing ? nowMs : existing.detectedAt),
      lastSeenAt: nowMs,
    });
  }
  for (const item of current) {
    if (!next.has(item.key) && nowMs - item.lastSeenAt <= retentionMs) next.set(item.key, item);
  }
  return Array.from(next.values())
    .sort((a, b) => b.detectedAt - a.detectedAt)
    .slice(0, 20);
}

function loadPreferredMicId(): string {
  return readNativeDockSetting<string>(PREFERRED_MIC_STORAGE_KEY) || "";
}

function savePreferredMicId(micId: string): void {
  writeNativeDockSetting(PREFERRED_MIC_STORAGE_KEY, micId);
}

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(getUserScopedKey(HISTORY_STORAGE_KEY));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory(history: string[]): void {
  try {
    localStorage.setItem(getUserScopedKey(HISTORY_STORAGE_KEY), JSON.stringify(history.slice(0, MAX_HISTORY)));
  } catch { }
}

function loadLiveVerse(): VoiceBibleCandidate | null {
  try {
    const raw = localStorage.getItem(getUserScopedKey(LM_LIVE_VERSE_STORAGE_KEY));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed as VoiceBibleCandidate : null;
  } catch {
    return null;
  }
}

function saveLiveVerse(candidate: VoiceBibleCandidate | null): void {
  try {
    if (candidate) {
      localStorage.setItem(getUserScopedKey(LM_LIVE_VERSE_STORAGE_KEY), JSON.stringify(candidate));
    } else {
      localStorage.removeItem(getUserScopedKey(LM_LIVE_VERSE_STORAGE_KEY));
    }
  } catch { }
}


/** "4:05" or "1:02:07" for how long Verse AI has been listening. */
export function formatVerseAiElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export default function DockLmTab({
  presentationOutputTarget = "obs",
  enablePresentationMicControls = false,
  onNavigateToBible,
  variant = "standalone",
  onOpenInBible,
  settingsRequest,
  onInputLevel,
  expanded = false,
  column = false,
  collapsed = false,
  onToggleExpanded,
  onToggleCollapsed,
  onActivity,
  controlRef,
}: DockLmTabProps = {}) {
  const { t: tr } = useTranslation();
  const { t } = useTranslation();
  const installedTranslations = useInstalledTranslations();
  useAppTheme();
  const presentationLinkMode = isPresentationLinkTarget(presentationOutputTarget);
  const allowLocalMicControls = presentationLinkMode && enablePresentationMicControls;
  const isTestEnv = getEnvConfig().isTest;
  const openAppToStartText = isTestEnv
    ? t("dock.ui.openVerseAiInMakechurcheazyTestOn", "Open Verse AI in MakeChurchEazy Test on this computer to start listening.")
    : allowLocalMicControls
      ? t("dock.ui.chooseAMicrophoneInSettingsThenStart", "Choose a microphone in settings, then start listening from this presentation page.")
      : t("lm.openAppToStart");
  const pushActionTitle = t("common.sendToObs", "Send to OBS");
  const transcriptPushLabel = t("common.sendToObs", "Send to OBS");
  const transcriptPushShortLabel = t("common.sendToObs", "Send to OBS");

  const [settings, setSettings] = useState<LmDockSettings>(() => loadSettings());
  const [showSettings, setShowSettings] = useState(false);
  useEffect(() => {
    if (settingsRequest) setShowSettings(true);
  }, [settingsRequest]);
  const [showHelp, setShowHelp] = useState(false);

  const updateSetting = useCallback(<K extends keyof LmDockSettings>(key: K, value: LmDockSettings[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      saveSettings(next);
      return next;
    });
  }, []);

  const [obsStatus, setObsStatus] = useState<DockObsStatus>(() => dockObsClient.status);

  useEffect(() => {
    if (presentationLinkMode) return () => { };
    // OBS may already be connected when this tab opens: read it now, not only on the next change.
    setObsStatus(dockObsClient.status);
    const unsub = dockObsClient.onStatusChange((status) => setObsStatus(status));
    void dockObsClient.connect();
    return unsub;
  }, [presentationLinkMode]);

  const [appConnected, setAppConnected] = useState(false);
  const [dockPlan, setDockPlan] = useState(() => getDockPlan());
  const isFreePlan = dockPlan === "free";

  useEffect(() => {
    dockClient.init();
    const unsub = dockClient.onState((msg: DockStateMessage) => {
      if (msg.type === "state:pong") {
        setAppConnected(true);
      }
      if (msg.type === "state:plan-update") {
        setDockPlan(getDockPlan());
      }
    });
    dockClient.sendCommand({ type: "ping", timestamp: Date.now() });
    const interval = setInterval(() => {
      dockClient.sendCommand({ type: "ping", timestamp: Date.now() });
    }, 5000);
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, []);

  const [lmStatus, setLmStatus] = useState<LmStatus>("idle");
  const [lmSessionStartedAt, setLmSessionStartedAt] = useState<number | null>(null);
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [candidates, setCandidates] = useState<VoiceBibleCandidate[]>([]);
  const [retainedQueue, setRetainedQueue] = useState<RetainedLmCandidate[]>([]);
  const [suggestions, setSuggestions] = useState<VoiceBibleCandidate[]>([]);
  const [matching, setMatching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useReportedProblem("dock", error, "Using Verse AI in the Dock");
  const [mics, setMics] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedMic, setSelectedMic] = useState(() => loadPreferredMicId());
  const [micLoading, setMicLoading] = useState(false);
  const [micError, setMicError] = useState("");
  useReportedProblem("dock", micError, "Using the microphone for Verse AI");

  const pollRelayRef = useRef<(() => Promise<void>) | null>(null);
  const relayBusyRef = useRef(false);

  const [activeTab, setActiveTab] = useState<"up-next" | "transcript" | "history">("up-next");
  const [history, setHistory] = useState<string[]>(() => loadHistory());
  const [liveVerse, setLiveVerseState] = useState<VoiceBibleCandidate | null>(() => loadLiveVerse());
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  const [inactivityNotice, setInactivityNotice] = useState<string | null>(null);
  const [translationNotice, setTranslationNotice] = useState<string | null>(null);

  const detectedAtRef = useRef<Map<string, number>>(new Map());
  const suggestionCooldownRef = useRef<Map<string, number>>(new Map());
  const autoPushedKeysRef = useRef<Set<string>>(new Set());
  const autoPushInFlightRef = useRef<Set<string>>(new Set());
  const autoPushLastPushedAtRef = useRef<Map<string, number>>(new Map());
  const liveVerseRef = useRef<VoiceBibleCandidate | null>(liveVerse);
  const lastRepublishedOverlayModeRef = useRef<{ key: string; effective: LmOverlayMode } | null>(null);
  const liveBibleThemeSnapshotRef = useRef<LiveBibleThemeSnapshot | null>(loadLiveBibleThemeSnapshot());
  const resolvedProjectionCacheRef = useRef<Map<string, VoiceBibleCandidate>>(new Map());
  const resolvedBibleThemeCacheRef = useRef<Map<LmOverlayMode, { theme: Awaited<ReturnType<typeof resolveLmBibleTheme>>; ts: number; stamp: number }>>(new Map());

  const getProjectionCacheKey = useCallback((c: VoiceBibleCandidate, tr: string) => {
    return `${c.book}:${c.chapter}:${c.verse}:${c.endVerse ?? c.verse}:${tr.trim().toUpperCase()}`;
  }, []);

  const prefetchProjections = useCallback((items: VoiceBibleCandidate[], translation: string) => {
    for (const item of items) {
      if (!item.book || !item.chapter || !item.verse) continue;
      const key = `${item.book}:${item.chapter}:${item.verse}:${item.endVerse ?? item.verse}:${translation.trim().toUpperCase()}`;
      if (resolvedProjectionCacheRef.current.has(key)) continue;
      resolveScriptureProjection(item, translation)
        .then((resolved) => {
          resolvedProjectionCacheRef.current.set(key, resolved);
        })
        .catch(() => { });
    }
  }, []);

  const getCachedLmBibleTheme = useCallback(async (
    overlayMode: LmOverlayMode,
    liveSnapshot: LiveBibleThemeSnapshot | null,
  ) => {
    // The cache is only valid for the exact Bible-tab snapshot it was built
    // from. A newer snapshot (the operator changed text size, theme or
    // background) must never be answered with an older cached style. Without
    // a snapshot the saved Bible preferences are the only source, so keep that
    // cache short.
    const stamp = Number(liveSnapshot?.updatedAt) || 0;
    const maxAgeMs = liveSnapshot?.fullscreen || liveSnapshot?.lowerThird ? 10000 : 2000;
    const cached = resolvedBibleThemeCacheRef.current.get(overlayMode);
    if (cached && cached.stamp === stamp && Date.now() - cached.ts < maxAgeMs) {
      return cached.theme;
    }
    const resolved = await resolveLmBibleTheme(overlayMode, liveSnapshot);
    resolvedBibleThemeCacheRef.current.set(overlayMode, { theme: resolved, ts: Date.now(), stamp });
    return resolved;
  }, []);

  // The Bible tab can live in another OBS dock (another process), where the
  // BroadcastChannel never reaches us. Its snapshot is also written to
  // localStorage, so read that again whenever we are about to project and
  // keep whichever copy is newer.
  const getLiveBibleSnapshot = useCallback((): LiveBibleThemeSnapshot | null => {
    const newest = pickNewestLiveBibleSnapshot(
      liveBibleThemeSnapshotRef.current,
      loadLiveBibleThemeSnapshot(),
    );
    liveBibleThemeSnapshotRef.current = newest;
    return newest;
  }, []);

  // The mode LM projects in right now: the Bible tab's own mode while LM is
  // following it (default), otherwise LM's Full/LT buttons.
  const getEffectiveLmOverlayMode = useCallback((): LmOverlayMode => resolveLmEffectiveOverlayMode({
    follow: settings.followBibleStyle,
    lmMode: settings.overlayMode,
    hints: getLiveBibleSnapshot(),
    prefs: loadDockBibleOutputPreferences(),
  }), [getLiveBibleSnapshot, settings.followBibleStyle, settings.overlayMode]);

  const setLiveVerse = useCallback((candidate: VoiceBibleCandidate | null) => {
    liveVerseRef.current = candidate;
    setLiveVerseState(candidate);
    saveLiveVerse(candidate);
    if (candidate) {
      detectedAtRef.current.set(getLmCandidateKey(candidate), Date.now());
    }
  }, []);

  const syncQueueSnapshot = useCallback((incoming: VoiceBibleCandidate[]) => {
    const nowMs = Date.now();
    setRetainedQueue((current) => mergeRetainedLmQueue(current, incoming, nowMs));
    for (const candidate of incoming) {
      detectedAtRef.current.set(getLmCandidateKey(candidate), candidate.detectedAt ?? detectedAtRef.current.get(getLmCandidateKey(candidate)) ?? nowMs);
    }
    prefetchProjections(incoming, settings.translation);
  }, [prefetchProjections, settings.translation]);

  const syncSuggestionSnapshot = useCallback((
    incoming: VoiceBibleCandidate[],
    clearEmpty = false,
  ) => {
    if (incoming.length > 0) {
      const nowMs = Date.now();
      for (const candidate of incoming) {
        detectedAtRef.current.set(getLmCandidateKey(candidate), candidate.detectedAt ?? detectedAtRef.current.get(getLmCandidateKey(candidate)) ?? nowMs);
      }
      prefetchProjections(incoming, settings.translation);
    }
    // A relay poll can briefly return the previous empty state while a new
    // search result is being posted. Do not erase a clickable suggestion
    // during an active listening session; explicit session resets may clear.
    if (incoming.length > 0 || clearEmpty) {
      setSuggestions(incoming);
    }
  }, [prefetchProjections, settings.translation]);

  // ── Pinned verses ──
  const PINNED_STORAGE_KEY = "ocs-lm-dock-pinned";
  const [pinnedVerses, setPinnedVerses] = useState<VoiceBibleCandidate[]>(() => {
    try {
      const raw = localStorage.getItem(getUserScopedKey(PINNED_STORAGE_KEY));
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  });
  const savePinned = useCallback((verses: VoiceBibleCandidate[]) => {
    try { localStorage.setItem(getUserScopedKey(PINNED_STORAGE_KEY), JSON.stringify(verses)); } catch { }
  }, []);

  const applyLmSnapshot = useCallback((snapshot: LmDockSnapshot) => {
    setAppConnected(true);
    setLmStatus(snapshot.status);
    setLmSessionStartedAt((current) => (
      typeof snapshot.startedAt === "number"
        ? snapshot.startedAt
        : snapshot.status === "idle" ? null : current
    ));
    setEntries(snapshot.entries);
    setCandidates(snapshot.candidates);
    syncQueueSnapshot(snapshot.queue);
    syncSuggestionSnapshot(
      snapshot.suggestions,
      snapshot.status === "idle" || snapshot.status === "requesting-mic" || snapshot.status === "connecting",
    );
    setMatching(snapshot.matching);
    setError(snapshot.error ?? null);
  }, [syncQueueSnapshot, syncSuggestionSnapshot]);

  const selectPresentationMic = useCallback((micId: string) => {
    setSelectedMic(micId);
    savePreferredMicId(micId);
  }, []);

  const refreshPresentationMics = useCallback(async () => {
    if (!allowLocalMicControls) return;
    setMicLoading(true);
    setMicError("");
    try {
      const service = await loadLmDockService();
      const devices = await service.getMics();
      setMics(devices);
      if (devices.length > 0) {
        const savedMic = loadPreferredMicId();
        const selectedStillAvailable = selectedMic && devices.some((device) => device.id === selectedMic);
        const savedStillAvailable = savedMic && devices.some((device) => device.id === savedMic);
        if (!selectedStillAvailable) {
          selectPresentationMic(savedStillAvailable ? savedMic : devices[0].id);
        }
      }
    } catch (err) {
      setMicError(err instanceof Error ? err.message : t("dock.ui.couldNotLoadMicrophones", "Could not load microphones."));
    } finally {
      setMicLoading(false);
    }
  }, [allowLocalMicControls, selectPresentationMic, selectedMic, t]);

  const handlePinVerse = useCallback((c: VoiceBibleCandidate) => {
    setPinnedVerses((prev) => {
      const key = `${c.book}:${c.chapter}:${c.verse}`;
      const exists = prev.some((p) => `${p.book}:${p.chapter}:${p.verse}` === key);
      if (exists) return prev;
      const next = [...prev, c];
      savePinned(next);
      return next;
    });
  }, [savePinned]);

  const handleUnpinVerse = useCallback((key: string) => {
    setPinnedVerses((prev) => {
      const next = prev.filter((p) => `${p.book}:${p.chapter}:${p.verse}` !== key);
      savePinned(next);
      return next;
    });
  }, [savePinned]);

  const [creditBalance, setCreditBalance] = useState<number>(0);
  const [proUnlocked] = useState(() => isProUnlocked());

  useEffect(() => {
    const unsub = onCreditChange((newBalance) => {
      setCreditBalance(newBalance);
    });
    return unsub;
  }, []);

  const creditLabel = proUnlocked ? "Full" : creditBalance > 0 ? i18n.t("ui.cr", { creditBalance }) : null;

  const [pushing, setPushing] = useState(false);
  /** The verse push in flight, if any. Ignores a repeat click on the same verse, never blocks for long. */
  const pushVerseStartedAtRef = useRef<{ key: string; at: number } | null>(null);
  const [pushSuccess, setPushSuccess] = useState<string | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);
  useReportedProblem("dock", pushError, "Sending a Verse AI verse to the screen");

  // ── Transcript interaction state ──
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(new Set());
  const [selectionActionsOpen, setSelectionActionsOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ visible: boolean; x: number; y: number; entryId: string | null }>({
    visible: false, x: 0, y: 0, entryId: null,
  });
  const [editModal, setEditModal] = useState<{ visible: boolean; text: string }>({
    visible: false, text: "",
  });
  const clickTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectionActionsRef = useRef<HTMLDivElement | null>(null);

  const transcriptRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const tabBarRef = useRef<HTMLDivElement>(null);
  const [tabBarWidth, setTabBarWidth] = useState(0);
  const [suggestionsHeightPercent, setSuggestionsHeightPercent] = useState(DEFAULT_SUGGESTIONS_HEIGHT_PERCENT);
  const [isResizingSuggestions, setIsResizingSuggestions] = useState(false);
  const [rootHeight, setRootHeight] = useState(() => (
    typeof window === "undefined" ? 0 : window.innerHeight
  ));
  const [now, setNow] = useState(Date.now());
  const isCompactHeight = isLmCompactHeight(rootHeight);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 2000);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (contextMenu.visible) setContextMenu(prev => ({ ...prev, visible: false }));
      if (
        selectionActionsOpen &&
        !selectionActionsRef.current?.contains(event.target as Node)
      ) {
        setSelectionActionsOpen(false);
      }
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, [contextMenu.visible, selectionActionsOpen]);

  // ── Polling / BroadcastChannel ──
  useEffect(() => {
    const unsub = dockClient.onState((msg: DockStateMessage) => {
      if (msg.type === "state:lm-status") {
        const payload = msg.payload as {
          status: LmStatus;
          startedAt?: number;
          entries?: TranscriptEntry[];
          suggestions?: VoiceBibleCandidate[];
          matching: boolean;
          error?: string;
          inactivityPrompt?: { active: boolean; remainingSeconds: number; intervalMinutes: number } | null;
          inactivityNotice?: string | null;
          translationNotice?: string | null;
        };
        setLmStatus(payload.status);
        setLmSessionStartedAt((current) => (
          typeof payload.startedAt === "number"
            ? payload.startedAt
            : payload.status === "idle" ? null : current
        ));
        if (payload.entries) setEntries(payload.entries);
        if (payload.suggestions) {
          syncSuggestionSnapshot(
            payload.suggestions,
            payload.status === "idle" || payload.status === "requesting-mic" || payload.status === "connecting",
          );
        }
        setMatching(payload.matching);
        setError(payload.error ?? null);
        if (payload.inactivityNotice !== undefined) {
          setInactivityNotice(payload.inactivityNotice);
        }
        if (payload.translationNotice !== undefined) {
          setTranslationNotice(payload.translationNotice);
        }
      } else if (msg.type === "state:lm-transcript") {
        const payload = msg.payload as { entries: TranscriptEntry[] };
        setEntries(payload.entries);
      } else if (msg.type === "state:lm-candidates") {
        const payload = msg.payload as {
          candidates: VoiceBibleCandidate[];
          queue?: VoiceBibleCandidate[];
          suggestions?: VoiceBibleCandidate[];
        };
        setCandidates(payload.candidates);
        prefetchProjections(payload.candidates, settings.translation);
        if (payload.queue) syncQueueSnapshot(payload.queue);
        if (payload.suggestions) syncSuggestionSnapshot(payload.suggestions);
      } else if (msg.type === "state:bible-theme-updated") {
        const payload = msg.payload as LiveBibleThemeSnapshot | null;
        if (payload && typeof payload === "object") {
          liveBibleThemeSnapshotRef.current = payload;
          resolvedBibleThemeCacheRef.current.clear();
        }
      }
    });

    const pollRelay = async () => {
      if (relayBusyRef.current) return;
      relayBusyRef.current = true;
      try {
        const res = await fetch(`${getOverlayBaseUrlSync()}/api/lm-state`);
        const state = await res.json();
        // The relay lives inside the app's own local server: any answer means
        // the app is running, even before Verse AI has published a status.
        if (res.ok) setAppConnected(true);
        if (state && state.status) {
          setAppConnected(true);
          setLmStatus(state.status);
          setLmSessionStartedAt((current) => (
            typeof state.startedAt === "number"
              ? state.startedAt
              : state.status === "idle" ? null : current
          ));
          if (state.entries) setEntries(state.entries);
          onInputLevel?.(state.status === "listening" && typeof state.inputLevel === "number" ? state.inputLevel : 0);
          setMatching(state.matching ?? false);
          setError(state.error ?? null);
          if (state.candidates) {
            setCandidates(state.candidates);
            prefetchProjections(state.candidates, settings.translation);
          }
          if (state.queue) syncQueueSnapshot(state.queue);
          if (state.suggestions) {
            syncSuggestionSnapshot(
              state.suggestions,
              state.status === "idle" || state.status === "requesting-mic" || state.status === "connecting",
            );
          }
          if (state.inactivityNotice !== undefined) {
            setInactivityNotice(state.inactivityNotice);
          }
          if (state.translationNotice !== undefined) {
            setTranslationNotice(state.translationNotice);
          }
        }
      } catch (err) {
        console.warn("[DockLmTab] pollRelay FAILED:", err);
      } finally {
        relayBusyRef.current = false;
      }
    };
    const getRelayPollInterval = () =>
      document.visibilityState === "hidden"
        ? getRecommendedPollingInterval(LM_RELAY_HIDDEN_POLL_MS)
        : getRecommendedPollingInterval(LM_RELAY_POLL_MS);
    let relayTimer: number | null = null;
    let stopped = false;
    const scheduleRelayPoll = () => {
      if (stopped) return;
      relayTimer = window.setTimeout(async () => {
        relayTimer = null;
        await pollRelay();
        scheduleRelayPoll();
      }, getRelayPollInterval());
    };

    pollRelayRef.current = pollRelay;
    void pollRelay();
    scheduleRelayPoll();

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && pollRelayRef.current) {
        if (relayTimer) window.clearTimeout(relayTimer);
        void pollRelayRef.current();
        scheduleRelayPoll();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      stopped = true;
      unsub();
      if (relayTimer) window.clearTimeout(relayTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [syncQueueSnapshot, syncSuggestionSnapshot]);

  useEffect(() => {
    if (!allowLocalMicControls) return undefined;
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;

    void loadLmDockService().then((service) => {
      if (cancelled) return;
      unsubscribe = service.subscribe(applyLmSnapshot);
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [allowLocalMicControls, applyLmSnapshot]);

  useEffect(() => {
    if (!allowLocalMicControls) return;
    void refreshPresentationMics();
  }, [allowLocalMicControls, refreshPresentationMics]);

  useEffect(() => {
    const all = [...retainedQueue.map((item) => item.candidate), ...suggestions];
    for (const c of all) {
      const key = getLmCandidateKey(c);
      if (!detectedAtRef.current.has(key)) {
        detectedAtRef.current.set(key, Date.now());
      }
    }
  }, [retainedQueue, suggestions]);

  const hasFreshnessItems = retainedQueue.length > 0 || suggestions.length > 0;

  useEffect(() => {
    if (!hasFreshnessItems) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [hasFreshnessItems]);

  useEffect(() => {
    if (settings.autoScroll && transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [entries, settings.autoScroll]);

  const pushBibleCandidateToOutput = useCallback(async (
    candidate: VoiceBibleCandidate,
    overlayMode: LmOverlayMode,
    /** The verse is only being redrawn in another mode, so the live scene must not change. */
    restyleOnly = false,
  ) => {
    // A verse corrected in the Verse AI tab carries its own version and text.
    const edited = candidate as VerseAiEditedCandidate;
    const translation = edited.editedTranslation || settings.translation;
    const cacheKey = getProjectionCacheKey(candidate, translation);
    let resolvedCandidate = resolvedProjectionCacheRef.current.get(cacheKey);
    if (!resolvedCandidate) {
      resolvedCandidate = await resolveScriptureProjection(candidate, translation);
      resolvedProjectionCacheRef.current.set(cacheKey, resolvedCandidate);
    }
    candidate = edited.editedText?.trim()
      ? { ...resolvedCandidate, snippet: edited.editedText.trim() }
      : resolvedCandidate;

    // Use the Bible tab's current style: its newest theme snapshot, plus the
    // reference format and line count it is using for this mode.
    const liveSnapshot = getLiveBibleSnapshot();
    const savedBiblePrefs = loadDockBibleOutputPreferences();
    const bibleTheme = await getCachedLmBibleTheme(overlayMode, liveSnapshot);
    const lineCount = resolveLmVerseLineCount(overlayMode, liveSnapshot, savedBiblePrefs);
    const verseRange = candidate.endVerse ? `${candidate.verse}-${candidate.endVerse}` : String(candidate.verse);
    const referenceLabels = resolveDockBibleReferenceLabels(
      candidate.book,
      candidate.chapter,
      verseRange,
      translation,
      resolveLmReferencePrefs(liveSnapshot, savedBiblePrefs),
    );
    // Redrawing the verse that is already on screen in a new look is not another verse.
    if (!restyleOnly) {
      trackStsPushToLive({
        ref: `${candidate.book} ${candidate.chapter}:${verseRange}`,
        translation,
        overlayMode,
        themeName: bibleTheme.theme.id === bibleTheme.themeId ? bibleTheme.theme.name : undefined,
      });
    }

    // Open the Bible browser source and put it on top first, exactly as a click in the Bible tab does.
    // Without this a verse could be written to a source that OBS still had hidden or buried under others,
    // so it showed in the app but never on the output.
    // Not awaited: it holds the source hidden until this verse has been delivered, so waiting for it
    // here made the first verse after a clear or a Dock reload three seconds late.
    if (!presentationLinkMode) {
      void dockObsClient.ensureModuleSourceOpenAndOnTop("bible", overlayMode).catch(() => { });
    }

    if (presentationLinkMode) {
      await publishDockStagedItemToPresentation({
        type: "bible",
        label: referenceLabels.displayReferenceLabel,
        subtitle: candidate.snippet,
        data: {
          book: candidate.book,
          chapter: candidate.chapter,
          verse: candidate.verse,
          verseEnd: candidate.endVerse ?? candidate.verse,
          verseRange,
          rawReferenceLabel: referenceLabels.rawReferenceLabel,
          referenceLabel: referenceLabels.displayReferenceLabel,
          displayReferenceLabel: referenceLabels.displayReferenceLabel,
          referenceBaseLabel: referenceLabels.referenceBaseLabel,
          translation,
          verseText: candidate.snippet,
          ...(lineCount ? { lineCount } : {}),
          overlayMode,
          theme: bibleTheme.themeId,
          bibleThemeSettings: bibleTheme.themeSettings,
          liveOverrides: bibleTheme.liveOverrides,
          _dockLive: true,
        },
      });
      return candidate;
    }

    const targetScene = settings.pushScene === "ai" ? "MCE Presentation" : undefined;
    const stageData: Parameters<typeof dockObsClient.pushBible>[0] = {
      book: candidate.book,
      chapter: candidate.chapter,
      verse: candidate.verse,
      verseEnd: candidate.endVerse ?? candidate.verse,
      verseRange,
      translation,
      rawReferenceLabel: referenceLabels.rawReferenceLabel,
      referenceLabel: referenceLabels.displayReferenceLabel,
      displayReferenceLabel: referenceLabels.displayReferenceLabel,
      referenceBaseLabel: referenceLabels.referenceBaseLabel,
      verseText: candidate.snippet,
      ...(lineCount ? { lineCount } : {}),
      overlayMode,
      theme: bibleTheme.themeId,
      bibleThemeSettings: bibleTheme.themeSettings,
      liveOverrides: bibleTheme.liveOverrides,
      targetScene,
    };
    // Keep the theme's live overrides (full-screen background preset). They
    // used to be dropped here, so a verse sent from LM could look different
    // from the same verse sent from the Bible tab.
    const overlayPayload = {
      verseText: candidate.snippet,
      referenceText: referenceLabels.displayReferenceLabel,
      verseRange,
      ...(lineCount ? { lineCount } : {}),
      bibleThemeSettings: bibleTheme.themeSettings,
      liveOverrides: bibleTheme.liveOverrides,
      themeId: bibleTheme.themeId,
      overlayMode,
    };
    const pushLive = (keepProgramScene = restyleOnly) => (
      dockObsClient.pushBibleOverlayFast(overlayPayload, { keepProgramScene })
    );

    const bibleSceneRoute = loadDockSceneRoute("bible");
    if (bibleSceneRoute.enabled && bibleSceneRoute.targets.length > 0) {
      await runRouteSends([
        ...bibleSceneRoute.targets.map((target) => ({
          name: target.sceneName,
          run: () => dockObsClient.pushBibleToScene(
            target.mode === "inherit" ? stageData : { ...stageData, overlayMode: target.mode },
            target.sceneName,
          ),
        })),
        ...(bibleSceneRoute.syncPresentation ? [{ name: "MCE Presentation", run: () => pushLive(true) }] : []),
      ]);
      return candidate;
    }

    await pushLive();
    return candidate;
  }, [getCachedLmBibleTheme, getLiveBibleSnapshot, getProjectionCacheKey, presentationLinkMode, settings.pushScene, settings.translation]);

  // Re-project the verse that is live when the operator changes how LM
  // projects (Bible / Full / LT buttons). Changes made in the Bible tab are
  // not republished from here: the Bible tab owns its own output.
  useEffect(() => {
    const key = `${settings.followBibleStyle ? "bible" : "own"}|${settings.overlayMode}`;
    const effectiveMode = getEffectiveLmOverlayMode();
    const last = lastRepublishedOverlayModeRef.current;
    lastRepublishedOverlayModeRef.current = { key, effective: effectiveMode };
    // First run, or one of the other dependencies changed (OBS connected,
    // translation...): not a reason to touch what is on the output. The Bible
    // tab changing its own mode must not republish LM's verse either.
    if (!last || last.key === key) return;
    // The buttons changed but the resulting mode did not: nothing to redo.
    if (last.effective === effectiveMode) return;
    const live = liveVerseRef.current;
    if (!live) return;
    if (!presentationLinkMode && obsStatus !== "connected") return;

    setPushError(null);
    void pushBibleCandidateToOutput(live, effectiveMode, true)
      .then((projected) => {
        setLiveVerse(projected);
        setPushSuccess(effectiveMode === "lower-third" ? t("dock.ui.switchedToLt", "Switched to LT") : t("dock.ui.switchedToFull", "Switched to Full"));
        setTimeout(() => setPushSuccess(null), 1600);
      })
      .catch((err) => {
        setPushError(err instanceof Error ? err.message : String(err));
      });
  }, [getEffectiveLmOverlayMode, obsStatus, presentationLinkMode, pushBibleCandidateToOutput, setLiveVerse, settings.followBibleStyle, settings.overlayMode]);

  const sendLmCommand = useCallback((type: DockCommandType, payload?: unknown) => {
    const cmd = {
      type,
      payload: payload ?? {},
      commandId: `lm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: Date.now(),
    };
    dockClient.sendCommand(cmd);
    fetch(`${getOverlayBaseUrlSync()}/api/lm-command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
      keepalive: true,
    }).catch(() => { });
  }, []);

  const navigateBibleDock = useCallback((
    reference: Pick<VoiceBibleCandidate, "book" | "chapter" | "verse">,
    pushToPreview = false,
    markLive = false,
  ) => {
    sendLmCommand("lm:navigate", {
      book: reference.book,
      chapter: reference.chapter,
      verse: reference.verse,
      translation: settings.translation,
      ...(pushToPreview ? { pushToPreview: true } : {}),
      // LM already projected this verse; the Bible tab only needs to mark it live.
      ...(markLive ? { markLive: true } : {}),
    });
  }, [sendLmCommand, settings.translation]);

  // ── Show/push detected scripture ──
  const handlePushVerse = useCallback(async (candidate: VoiceBibleCandidate, source?: "queue" | "suggestion") => {
    // Choosing an AI match moves the Bible dock to the exact reference in the background, so the
    // operator can continue from the neighboring verses later. It must NOT switch tabs: Show means
    // "put this on the screen", and jumping to the Bible tab hid the result and any error.
    // "Open in Bible" is the button for going there. Deferred so it doesn't race the OBS push.
    // The Bible tab is told AFTER the push (see below). Telling it first made it "stage" the same verse
    // while this push was still going out, and the two raced over the same OBS browser source.

    // Read the live connection, not the copy in React state, which can lag behind or be stale after a
    // reconnect. If OBS looks disconnected, try to reconnect once before giving up, so the button
    // keeps working instead of being greyed out with no explanation.
    if (!presentationLinkMode && !dockObsClient.isConnected) {
      promptIfObsDisconnected();
      try {
        await dockObsClient.connect();
      } catch {
        /* the check below reports it */
      }
      if (!dockObsClient.isConnected) {
        navigateBibleDock(candidate);
        setPushError(t("lm.notConnected"));
        return false;
      }
    }

    // Ignore only a repeat click on the same verse while it is still being sent. A different verse always
    // goes through (the OBS client keeps the newest one), so a quick second pick is never swallowed.
    const pushKey = getLmCandidateKey(candidate);
    const inFlight = pushVerseStartedAtRef.current;
    if (inFlight && inFlight.key === pushKey && Date.now() - inFlight.at < 8_000) return false;
    pushVerseStartedAtRef.current = { key: pushKey, at: Date.now() };
    setPushing(true);
    setPushError(null);
    setPushSuccess(null);
    try {
      const overlayMode = getEffectiveLmOverlayMode();
      // A push that never answers must not leave every Send to OBS button disabled for good.
      candidate = await Promise.race([
        pushBibleCandidateToOutput(candidate, overlayMode),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error(t("lm.notConnected"))), 20_000);
        }),
      ]);
      setLiveVerse(candidate);
      // The verse is on the output now: tell the Bible tab so its list stays
      // on this verse and it knows this is what is live (it will not push its
      // own, older verse over it when the operator changes size or theme).
      navigateBibleDock(candidate, false, true);
      setRetainedQueue((current) => mergeRetainedLmQueue(current, [candidate], Date.now()));

      if (source === "suggestion") {
        suggestionCooldownRef.current.set(getLmCandidateKey(candidate), Date.now());
      }

      setHistory((prev) => {
        const next = [candidate.label, ...prev.filter((h) => h !== candidate.label)].slice(0, MAX_HISTORY);
        saveHistory(next);
        return next;
      });

      setPushSuccess(`${t("lm.pushed")} ${candidate.label}`);
      setTimeout(() => setPushSuccess(null), 4000);
      return true;
    } catch (err) {
      // The push failed: still move the Bible tab to the verse so the operator can send it from there.
      navigateBibleDock(candidate);
      setPushError(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      if (pushVerseStartedAtRef.current?.key === pushKey) pushVerseStartedAtRef.current = null;
      setPushing(false);
    }
  }, [getEffectiveLmOverlayMode, navigateBibleDock, obsStatus, onNavigateToBible, presentationLinkMode, pushBibleCandidateToOutput, setLiveVerse, t]);

  // ── Show/push transcript text ──
  const pushTranscriptToOBS = useCallback(async (text: string) => {
    const cleanText = text.trim();
    if (!cleanText) {
      showToast(t("dock.ui.nothingToPush", "Nothing to push"));
      return;
    }
    // Same as the verse buttons: check the live connection and try to reconnect, rather than trusting
    // a possibly stale copy of the status.
    if (!presentationLinkMode && !dockObsClient.isConnected) {
      promptIfObsDisconnected();
      try {
        await dockObsClient.connect();
      } catch {
        /* the check below reports it */
      }
      if (!dockObsClient.isConnected) {
        showToast(t("lm.notConnected"));
        return;
      }
    }
    setPushing(true);
    try {
      const effectiveMode = getEffectiveLmOverlayMode();
      const notesSettings = await resolveDockNotesPresentationSettings(effectiveMode, {
        forceOverlayMode: true,
      });
      const bibleTheme = await resolveLmBibleTheme(effectiveMode, getLiveBibleSnapshot());
      const obsData = {
        sectionText: cleanText,
        sectionLabel: "Transcript Note",
        songTitle: "Transcript Note",
        overlayMode: notesSettings.overlayMode,
        bibleThemeSettings: mergeBibleBackgroundSettings(
          notesSettings.themeSettings ?? {},
          bibleTheme.themeSettings,
        ),
        liveOverrides: null,
        backgroundOnly: false,
      };

      if (presentationLinkMode) {
        await publishDockStagedItemToPresentation({
          type: "notes",
          label: t("dock.ui.transcriptNote", "Transcript Note"),
          subtitle: cleanText,
          data: {
            ...obsData,
            theme: notesSettings.themeId,
            _dockLive: true,
          },
        });
        showToast(t("dock.ui.shownOnPresentationScreen", "Shown on presentation screen"));
        return;
      }

      const notesSceneRoute = loadDockSceneRoute("notes");
      if (notesSceneRoute.enabled && notesSceneRoute.targets.length > 0) {
        await runRouteSends([
          ...notesSceneRoute.targets.map((target) => ({
            name: target.sceneName,
            run: () => dockObsClient.pushNotesToScene(
              target.mode === "inherit" ? obsData : { ...obsData, overlayMode: target.mode },
              target.sceneName,
            ),
          })),
          ...(notesSceneRoute.syncPresentation
            ? [{ name: "MCE Presentation", run: () => dockObsClient.pushNotesOverlayFast(obsData) }]
            : []),
        ]);
        showToast(t("dock.ui.pushedToObs", "Pushed to OBS"));
        return;
      }

      const bringNotesForward = dockObsClient
        .bringNotesOverlayForward(notesSettings.overlayMode)
        .catch(() => { });

      void bringNotesForward
        .then(() => dockObsClient.primeNotesOverlay(obsData))
        .catch(() => { });

      await bringNotesForward.then(() => dockObsClient.pushNotesOverlayFast(obsData));

      showToast(t("dock.ui.pushedToObs", "Pushed to OBS"));
    } catch (err) {
      showToast(presentationLinkMode ? t("dock.ui.failedToShowOnPresentationScreen", "Failed to show on presentation screen") : t("dock.ui.failedToPushToObs", "Failed to push to OBS"));
    } finally {
      setPushing(false);
    }
  }, [getEffectiveLmOverlayMode, getLiveBibleSnapshot, obsStatus, presentationLinkMode, showToast, t]);

  const isListening = lmStatus === "listening" || lmStatus === "connecting" || lmStatus === "requesting-mic";

  const handlePresentationListeningToggle = useCallback(async () => {
    if (!allowLocalMicControls) return;
    if (isListening) {
      setShowStopConfirm(true);
      return;
    }
    setMicError("");
    try {
      if (mics.length === 0) {
        await refreshPresentationMics();
      }
      const service = await loadLmDockService();
      await service.startListening(selectedMic || undefined);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : t("dock.ui.couldNotStartListening", "Could not start listening."));
    }
  }, [allowLocalMicControls, isListening, mics.length, refreshPresentationMics, selectedMic, t]);

  // The Verse AI switch: start or stop listening. In OBS the app does the
  // listening (with the microphone chosen in the app); in the presentation
  // screen this computer's microphone is used.
  const handleListeningSwitch = useCallback(() => {
    if (isListening) {
      setShowStopConfirm(true);
      return;
    }
    if (allowLocalMicControls) {
      void handlePresentationListeningToggle();
      return;
    }
    if (!appConnected) {
      showToast(openAppToStartText);
      return;
    }
    sendLmCommand("lm:start");
  }, [allowLocalMicControls, appConnected, handlePresentationListeningToggle, isListening, openAppToStartText, sendLmCommand, showToast]);

  const autoNavigatedReferenceRef = useRef<string | null>(null);
  useEffect(() => {
    if (!settings.autoNavigate || lmStatus !== "listening") {
      autoNavigatedReferenceRef.current = null;
      return;
    }
    const latest = retainedQueue[0]?.candidate;
    if (!latest) return;
    const key = `${getLmCandidateKey(latest)}:${settings.translation}`;
    if (autoNavigatedReferenceRef.current === key) return;
    autoNavigatedReferenceRef.current = key;
    navigateBibleDock(latest);
  }, [lmStatus, navigateBibleDock, retainedQueue, settings.autoNavigate, settings.translation]);


  // ── Track tab bar width for responsive layout ──
  useEffect(() => {
    const el = tabBarRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setTabBarWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
    // The tab bar only exists in the enlarged view of the Bible-tab Verse AI.
  }, [variant, expanded]);

  // The LM dock can be resized independently of the main Dock. Measure its
  // actual container so the short-height layout also works inside OBS and
  // presentation browser sources, not only when the window is resized.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const updateHeight = () => setRootHeight(el.getBoundingClientRect().height);
    updateHeight();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateHeight);
      return () => window.removeEventListener("resize", updateHeight);
    }

    const ro = new ResizeObserver(([entry]) => {
      setRootHeight(entry.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const adjustSuggestionsHeight = useCallback((deltaPercent: number) => {
    setSuggestionsHeightPercent((current) => clampSuggestionsHeightPercent(current + deltaPercent));
  }, []);

  const handleSuggestionsResizeKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      adjustSuggestionsHeight(5);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      adjustSuggestionsHeight(-5);
    } else if (event.key === "Home") {
      event.preventDefault();
      setSuggestionsHeightPercent(MAX_SUGGESTIONS_HEIGHT_PERCENT);
    } else if (event.key === "End") {
      event.preventDefault();
      setSuggestionsHeightPercent(MIN_SUGGESTIONS_HEIGHT_PERCENT);
    }
  }, [adjustSuggestionsHeight]);

  const startSuggestionsResize = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();

    const tabContent = event.currentTarget.parentElement?.parentElement;
    const tabContentHeight = tabContent?.getBoundingClientRect().height ?? 0;
    if (tabContentHeight <= 0) return;

    const startY = event.clientY;
    const startHeightPercent = suggestionsHeightPercent;
    setIsResizingSuggestions(true);

    const updateHeight = (clientY: number) => {
      const deltaPercent = ((clientY - startY) / tabContentHeight) * 100;
      setSuggestionsHeightPercent(
        clampSuggestionsHeightPercent(startHeightPercent - deltaPercent),
      );
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      updateHeight(moveEvent.clientY);
    };
    const stopResize = () => {
      setIsResizingSuggestions(false);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);
  }, [suggestionsHeightPercent]);

  // ── Auto-navigate inside the dock only ──
  useEffect(() => {
    if (!settings.autoNavigate) return;
    if (candidates.length === 0) return;
    const best = candidates[0];
    if (!best) return;

    navigateBibleDock(best);
  }, [candidates, settings.autoNavigate, navigateBibleDock]);

  const confirmStop = useCallback(() => {
    if (allowLocalMicControls) {
      void loadLmDockService().then((service) => service.stopListening());
    } else {
      sendLmCommand("lm:stop");
    }
    setShowStopConfirm(false);
  }, [allowLocalMicControls, sendLmCommand]);

  useEffect(() => {
    if (!inactivityNotice) return;
    const timer = setTimeout(() => {
      setInactivityNotice(null);
      void loadLmDockService().then((s) => s.clearInactivityNotice());
    }, 6000);
    return () => clearTimeout(timer);
  }, [inactivityNotice]);

  const processedQueue = useMemo(() => {
    const seen = new Set<string>();
    const result: VoiceBibleCandidate[] = [];
    for (const retained of retainedQueue) {
      const item = retained.candidate;
      const key = retained.key;
      detectedAtRef.current.set(key, retained.detectedAt);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(item);
    }
    return result.slice(0, MAX_QUEUE_SIZE);
  }, [retainedQueue]);

  const queueVerses = processedQueue;
  const suggestionExpiryMs = Math.max(5, Number(settings.suggestionLifetime) || 20) * 1000;
  const queuedVerseKeys = useMemo(() => new Set(processedQueue.map((c) => getLmCandidateKey(c))), [processedQueue]);
  const pinnedVerseKeys = useMemo(
    () => new Set(pinnedVerses.map((candidate) => getLmCandidateKey(candidate))),
    [pinnedVerses],
  );

  const filteredSuggestions = useMemo(() => {
    const nowMs = Date.now();
    return suggestions.filter((s) => {
      const key = getLmCandidateKey(s);
      if (queuedVerseKeys.has(key)) return false;
      const detectedAt = detectedAtRef.current.get(key) ?? nowMs;
      // Keep the last usable suggestion mounted while speech is active. A
      // relay poll can briefly expose an older or empty snapshot between a
      // match and its follow-up update, which otherwise makes the panel blink.
      if (!isListening && nowMs - detectedAt > suggestionExpiryMs) return false;
      const cooldownAt = suggestionCooldownRef.current.get(key);
      if (cooldownAt && nowMs - cooldownAt < SUGGESTION_COOLDOWN_MS) return false;
      return true;
    });
  }, [isListening, queuedVerseKeys, suggestionExpiryMs, suggestions, now]);

  // ── Heard verses: select, show, edit, copy, pin, remove (Verse AI tab) ──
  // Edits and removals are kept apart from the app's list, keyed by the verse
  // the AI heard, because every new list from the app replaces the old one.
  const [selectedVerseKey, setSelectedVerseKey] = useState<string | null>(null);
  const [editingVerseKey, setEditingVerseKey] = useState<string | null>(null);
  const [verseMenu, setVerseMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  const [heardVerseEdits, setHeardVerseEdits] = useState<Map<string, VerseAiEditedCandidate>>(() => new Map());
  const [removedHeardVerses, setRemovedHeardVerses] = useState<Map<string, number>>(() => new Map());
  // Only disabled while a push is in flight. A disconnected OBS is handled when the button is
  // clicked (reconnect, then an error message), never by silently greying the button out.
  // Never grey the button out: a stuck or slow push used to leave every suggestion unclickable.
  // Double clicks are handled by pushVerseStartedAtRef in handlePushVerse instead.
  const showVerseDisabled = false;

  const isHeardVerseRemoved = useCallback((key: string) => {
    const removedAt = removedHeardVerses.get(key);
    if (removedAt === undefined) return false;
    // A verse heard again after it was removed comes back.
    return (detectedAtRef.current.get(key) ?? 0) <= removedAt;
  }, [removedHeardVerses]);

  const displayHeardVerse = useCallback(
    (candidate: VoiceBibleCandidate): VoiceBibleCandidate => heardVerseEdits.get(getLmCandidateKey(candidate)) ?? candidate,
    [heardVerseEdits],
  );

  const visibleQueueVerses = useMemo(
    () => queueVerses.filter((c) => !isHeardVerseRemoved(getLmCandidateKey(c))),
    [isHeardVerseRemoved, queueVerses],
  );
  const visibleSuggestions = useMemo(
    () => filteredSuggestions.filter((c) => !isHeardVerseRemoved(getLmCandidateKey(c))),
    [filteredSuggestions, isHeardVerseRemoved],
  );

  const findHeardVerse = useCallback((key: string): VoiceBibleCandidate | null => {
    const match = [...queueVerses, ...filteredSuggestions].find((c) => getLmCandidateKey(c) === key);
    return match ? displayHeardVerse(match) : null;
  }, [displayHeardVerse, filteredSuggestions, queueVerses]);

  const heardVerseTranslation = useCallback(
    (candidate: VoiceBibleCandidate) => (candidate as VerseAiEditedCandidate).editedTranslation || settings.translation,
    [settings.translation],
  );

  const handleShowHeardVerse = useCallback((key: string, candidate: VoiceBibleCandidate, source: "queue" | "suggestion") => {
    setSelectedVerseKey(key);
    void handlePushVerse(candidate, source);
  }, [handlePushVerse]);

  const handleOpenHeardVerseInBible = useCallback((candidate: VoiceBibleCandidate) => {
    navigateBibleDock(candidate);
    (onOpenInBible ?? onNavigateToBible)?.();
  }, [navigateBibleDock, onNavigateToBible, onOpenInBible]);

  const handleCopyHeardVerse = useCallback(async (candidate: VoiceBibleCandidate, referenceOnly = false) => {
    const translation = heardVerseTranslation(candidate);
    const text = referenceOnly ? `${candidate.label} (${translation})` : formatHeardVerseForCopy(candidate, translation);
    try {
      await navigator.clipboard.writeText(text);
      showToast(referenceOnly ? t("dock.ui.referenceCopied", "Reference copied") : t("dock.ui.verseCopied", "Verse copied"));
    } catch {
      showToast(t("dock.ui.couldntCopySelectTheTextAndCopy", "Couldn't copy. Select the text and copy it instead."));
    }
  }, [heardVerseTranslation, showToast, t]);

  const handleTogglePinHeardVerse = useCallback((key: string, candidate: VoiceBibleCandidate) => {
    if (pinnedVerseKeys.has(key)) handleUnpinVerse(key);
    else handlePinVerse(candidate);
  }, [handlePinVerse, handleUnpinVerse, pinnedVerseKeys]);

  const handleRemoveHeardVerse = useCallback((key: string) => {
    setRemovedHeardVerses((current) => new Map(current).set(key, Date.now()));
    setHeardVerseEdits((current) => {
      if (!current.has(key)) return current;
      const next = new Map(current);
      next.delete(key);
      return next;
    });
    if (pinnedVerseKeys.has(key)) handleUnpinVerse(key);
    setSelectedVerseKey((current) => (current === key ? null : current));
    setEditingVerseKey((current) => (current === key ? null : current));
  }, [handleUnpinVerse, pinnedVerseKeys]);

  const handleSaveHeardVerseEdit = useCallback((key: string, edited: VerseAiEditedCandidate, show: boolean) => {
    setHeardVerseEdits((current) => new Map(current).set(key, edited));
    setEditingVerseKey(null);
    setSelectedVerseKey(key);
    if (show) void handlePushVerse(edited, "queue");
  }, [handlePushVerse]);

  useEffect(() => {
    // Forget an auto-pushed detection only once it is far too old to be pushed
    // again. Forgetting it as soon as it left the list let it be pushed again
    // when a later snapshot brought the same old detection back.
    const nowMs = Date.now();
    for (const key of Array.from(autoPushedKeysRef.current)) {
      const detectedAt = Number(key.slice(key.lastIndexOf(":") + 1));
      if (!Number.isFinite(detectedAt) || nowMs - detectedAt > 10 * 60_000) {
        autoPushedKeysRef.current.delete(key);
      }
    }
  }, [filteredSuggestions, queueVerses]);

  useEffect(() => {
    if (!settings.autoPushQueue && !settings.autoPushSuggestions) return;
    // Auto-push follows live speech only; nothing is pushed while not listening.
    if (!isListening) return;
    if (!presentationLinkMode && obsStatus !== "connected") return;
    if (pushing || autoPushInFlightRef.current.size > 0) return;
    const nowMs = Date.now();

    const candidatesToPush: Array<{
      key: string;
      source: "queue" | "suggestion";
      candidate: VoiceBibleCandidate;
    }> = [];

    if (settings.autoPushQueue) {
      for (const candidate of queueVerses) {
        if (!isFreshForLmAutoPush(candidate.detectedAt, nowMs)) continue;
        candidatesToPush.push({
          key: `queue:${getLmCandidateKey(candidate)}:${candidate.detectedAt ?? "legacy"}`,
          source: "queue",
          candidate,
        });
      }
    }

    if (settings.autoPushSuggestions) {
      for (const candidate of filteredSuggestions.slice(0, 1).filter(isConfidentScriptureSuggestion)) {
        if (!isFreshForLmAutoPush(candidate.detectedAt, nowMs)) continue;
        candidatesToPush.push({
          key: `suggestion:${getLmCandidateKey(candidate)}:${candidate.detectedAt ?? "legacy"}`,
          source: "suggestion",
          candidate,
        });
      }
    }

    const target = claimNextLmAutoPushCandidate(
      candidatesToPush,
      autoPushedKeysRef.current,
      autoPushLastPushedAtRef.current,
      nowMs,
      settings.autoPushDedupWindow,
    );
    if (!target) return;

    // Send one verse at a time. Other candidates stay unclaimed for the next
    // render after this push completes.
    autoPushInFlightRef.current.add(target.key);
    void handlePushVerse(target.candidate, target.source).then((success) => {
      if (success) autoPushLastPushedAtRef.current.set(getLmCandidateKey(target.candidate), Date.now());
    }).finally(() => {
      autoPushInFlightRef.current.delete(target.key);
    });
  }, [
    filteredSuggestions,
    handlePushVerse,
    isListening,
    obsStatus,
    presentationLinkMode,
    queueVerses,
    pushing,
    settings.autoPushDedupWindow,
    settings.autoPushQueue,
    settings.autoPushSuggestions,
  ]);

  useEffect(() => {
    const cutoff = Date.now() - Math.max(suggestionExpiryMs, LM_QUEUE_RETENTION_MS);
    for (const [key, time] of Array.from(detectedAtRef.current.entries())) {
      if (time < cutoff) {
        detectedAtRef.current.delete(key);
      }
    }
  }, [filteredSuggestions, now, suggestionExpiryMs]);

  useEffect(() => {
    const cutoff = Date.now() - SUGGESTION_COOLDOWN_MS;
    for (const [key, time] of Array.from(suggestionCooldownRef.current.entries())) {
      if (time < cutoff) {
        suggestionCooldownRef.current.delete(key);
      }
    }
  }, [now]);

  const recentEntries = useMemo(() => entries.slice(-MAX_TRANSCRIPT_LINES), [entries]);
  const selectedEntries = useMemo(
    () => getSelectedTranscriptEntries(recentEntries, selectedEntryIds),
    [recentEntries, selectedEntryIds],
  );
  const contextEntry = useMemo(
    () => contextMenu.entryId
      ? recentEntries.find((entry) => entry.id === contextMenu.entryId) ?? null
      : null,
    [contextMenu.entryId, recentEntries],
  );

  // Keep selection limited to entries that are still in the visible transcript
  // window, while preserving selected entries when new lines are appended.
  useEffect(() => {
    const visibleIds = new Set(recentEntries.map((entry) => entry.id));
    setSelectedEntryIds((current) => {
      const next = new Set(Array.from(current).filter((id) => visibleIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [recentEntries]);

  // ── Live word indicator ──
  const liveEntryIndex = useMemo(() => {
    for (let i = recentEntries.length - 1; i >= 0; i--) {
      if (!recentEntries[i].finalized) return i;
    }
    return recentEntries.length > 0 ? recentEntries.length - 1 : -1;
  }, [recentEntries]);

  const renderText = useCallback((text: string, isLive: boolean) => {
    if (!isLive || !text) return text;
    const words = text.trim().split(/\s+/);
    if (words.length <= 1) return text;
    const lastWord = words.pop()!;
    return (
      <>
        {words.join(" ")} <span style={S.liveWord}>{lastWord}</span>
      </>
    );
  }, []);

  // ── Transcript interaction handlers ──
  const handleContextMenu = useCallback((e: React.MouseEvent, entryId: string) => {
    e.preventDefault();
    setContextMenu({ visible: true, x: e.clientX, y: e.clientY, entryId });
  }, []);

  const handleLineClick = useCallback((entryId: string) => {
    if (isSelectionMode) {
      setSelectedEntryIds((prev) => {
        const next = new Set(prev);
        if (next.has(entryId)) next.delete(entryId);
        else next.add(entryId);
        return next;
      });
    } else {
      if (clickTimeout.current) {
        clearTimeout(clickTimeout.current);
        clickTimeout.current = null;
        setIsSelectionMode(true);
        setSelectedEntryIds(new Set([entryId]));
        window.getSelection()?.removeAllRanges();
      } else {
        clickTimeout.current = setTimeout(() => {
          const text = recentEntries.find((entry) => entry.id === entryId)?.text;
          if (text) {
            navigator.clipboard.writeText(text).catch(() => { });
            showToast(t("dock.ui.copiedToClipboard", "Copied to clipboard!"));
          }
          clickTimeout.current = null;
        }, 250);
      }
    }
  }, [isSelectionMode, recentEntries, showToast, t]);

  const handleCancelSelection = useCallback(() => {
    setIsSelectionMode(false);
    setSelectedEntryIds(new Set());
    setSelectionActionsOpen(false);
  }, []);

  const handleCopyAll = useCallback(() => {
    const text = selectedEntries.map((entry) => entry.text).filter(Boolean).join("\n");
    if (text) {
      navigator.clipboard.writeText(text).catch(() => { });
      showToast(t("dock.ui.copiedLines", "Copied {{length}} lines", { length: selectedEntries.length }));
    }
    handleCancelSelection();
  }, [selectedEntries, showToast, handleCancelSelection, t]);

  const handleEditAll = useCallback(() => {
    const text = selectedEntries.map((entry) => entry.text).filter(Boolean).join("\n");
    setEditModal({ visible: true, text });
    handleCancelSelection();
  }, [selectedEntries, handleCancelSelection]);

  const applyEditTextTool = useCallback((action: NoteTextToolAction, linesPerSlide?: number) => {
    setEditModal((current) => ({
      ...current,
      text: formatNoteText(current.text, action, linesPerSlide),
    }));
  }, []);

  const appendTranscriptToNotes = useCallback(async (text: string): Promise<boolean> => {
    const cleanText = text.trim();
    if (!cleanText) {
      showToast(t("dock.ui.nothingToSave", "Nothing to save"));
      return false;
    }

    const sessionId = isListening && lmSessionStartedAt !== null
      ? `lm-session-${lmSessionStartedAt}`
      : undefined;
    const sessionTitle = sessionId
      ? i18n.t("ui.speechNotes", { value: new Date(lmSessionStartedAt!).toLocaleString(uiLocale()) })
      : undefined;
    const command = createDockNotesAppendCommand(cleanText, sessionTitle, "lm", sessionId);
    const result = appendTextToDockNotes(cleanText, sessionTitle, {
      sourceId: command.commandId,
      sessionId,
    });
    const relayCommand = {
      ...command,
      ...(result?.note.title ? { title: result.note.title } : {}),
    };
    dockClient.sendCommand({
      type: "notes:append",
      payload: relayCommand,
      commandId: relayCommand.commandId,
      timestamp: Date.now(),
    });
    // Complete the cross-window relay before an OBS publish can navigate or
    // replace the dock. The local append above remains immediate, while the
    // timeout prevents an unavailable relay from blocking the OBS action.
    await Promise.race([
      postDockNotesAppendCommand(relayCommand).catch((err) => {
        console.warn("[DockLmTab] Notes relay failed:", err);
      }),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
    ]);
    showToast(result ? t("dock.ui.savedInNotes", "Saved in Notes") : t("dock.ui.nothingToSave", "Nothing to save"));
    return Boolean(result);
  }, [isListening, lmSessionStartedAt, showToast, t]);

  const handlePushToNotes = useCallback(async (text: string): Promise<boolean> => {
    if (isFreePlan) {
      showToast(t("dock.ui.saveInNotesRequiresAPaidPlan", "Save in Notes requires a paid plan"));
      return false;
    }
    return appendTranscriptToNotes(text);
  }, [appendTranscriptToNotes, isFreePlan, showToast, t]);

  const handleSaveAndShowTranscript = useCallback(async (text: string) => {
    const cleanText = text.trim();
    if (!cleanText) {
      showToast(t("dock.ui.nothingToPush", "Nothing to push"));
      return;
    }
    // Sending to OBS includes saving the transcript in Notes, even for Free
    // users. The standalone Save in Notes action remains plan-gated.
    await appendTranscriptToNotes(cleanText);
    trackTranscriptCreated(cleanText.split(/\s+/).filter(Boolean).length);
    await pushTranscriptToOBS(cleanText);
  }, [appendTranscriptToNotes, pushTranscriptToOBS, showToast, t]);

  const handleEditPushToOBS = useCallback(() => {
    void handleSaveAndShowTranscript(editModal.text);
    setEditModal({ visible: false, text: "" });
  }, [editModal.text, handleSaveAndShowTranscript]);

  const lastSelectedEntryId = selectedEntries.length > 0
    ? selectedEntries[selectedEntries.length - 1].id
    : null;
  const renderOverlayModeSwitch = useCallback(() => {
    const options: Array<{ mode: LmOverlayMode | "bible"; label: string; ariaLabel: string; title: string }> = [
      {
        mode: "bible",
        label: t("dock.ui.bible", "Bible"),
        ariaLabel: t("lm.followBible", "Same as Bible tab"),
        title: t("dock.ui.projectExactlyLikeTheBibleTabIts", "Project exactly like the Bible tab: its Full/LT mode, theme, text size and reference style"),
      },
      {
        mode: "fullscreen",
        label: t("dock.ui.full2", "Full"),
        ariaLabel: t("lm.fullscreen"),
        title: t("dock.ui.showDetectedScripturesAsAFullScreen", "Show detected scriptures as a full-screen slide"),
      },
      {
        mode: "lower-third",
        label: t("dock.ui.lt", "LT"),
        ariaLabel: t("lm.lowerThird"),
        title: t("dock.ui.showDetectedScripturesAsALowerThird", "Show detected scriptures as a lower-third overlay"),
      },
    ];

    return (
      <div
        style={S.modeSwitchPanel}
        data-testid="lm-overlay-mode-switch"
      >
        <div style={S.modeSwitchLabelWide}>
          <Icon name="slideshow" size={13} />
          <span>{t("lm.overlayMode")}</span>
        </div>
        <div
          style={{ ...S.modeSegmentedWide, gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}
          role="group"
          aria-label={t("lm.overlayMode")}
        >
          {options.map((option) => {
            const active = option.mode === "bible"
              ? settings.followBibleStyle
              : !settings.followBibleStyle && settings.overlayMode === option.mode;
            return (
              <button
                key={option.mode}
                type="button"
                style={{
                  ...S.modeSegmentButton,
                  ...S.modeSegmentButtonWide,
                  ...(active ? S.modeSegmentButtonActive : undefined),
                }}
                onClick={() => {
                  if (option.mode === "bible") {
                    updateSetting("followBibleStyle", true);
                    return;
                  }
                  // One write so Full/LT and "not following" are saved together.
                  setSettings((prev) => {
                    const next = { ...prev, followBibleStyle: false, overlayMode: option.mode as LmOverlayMode };
                    saveSettings(next);
                    return next;
                  });
                }}
                aria-pressed={active}
                aria-label={option.ariaLabel}
                title={option.title}
                data-testid={`lm-mode-${option.mode}`}
              >
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }, [settings.followBibleStyle, settings.overlayMode, t, updateSetting]);

  const isBibleVariant = variant === "bible";
  const bibleCompact = isBibleVariant && (!expanded || column);
  const heardVerseCount = visibleQueueVerses.length + visibleSuggestions.length;
  const latestTranscriptText = entries.slice(-2).map((entry) => entry.text).join(" ").trim();
  const activityStatus: VerseAiActivity["status"] = lmStatus === "listening"
    ? "listening"
    : isListening
      ? "starting"
      : appConnected
        ? "off"
        : "offline";
  const newestHeardRaw = visibleQueueVerses[0] ?? visibleSuggestions[0] ?? null;
  const newestHeard = newestHeardRaw ? displayHeardVerse(newestHeardRaw) : null;
  const newestHeardKey = newestHeardRaw ? getLmCandidateKey(newestHeardRaw) : "";
  const newestHeardLabel = newestHeard?.label ?? "";
  const newestHeardSnippet = newestHeard?.snippet ?? "";
  const newestIsSuggestion = !visibleQueueVerses[0] && Boolean(visibleSuggestions[0]);
  const recentHeard = useMemo<VerseAiHeardSummary[]>(() => {
    const rows: Array<{ raw: (typeof visibleQueueVerses)[number]; suggestion: boolean }> = [
      ...visibleQueueVerses.map((raw) => ({ raw, suggestion: false })),
      ...visibleSuggestions.map((raw) => ({ raw, suggestion: true })),
    ];
    return rows.slice(0, VERSE_AI_CHIP_LIMIT).map(({ raw, suggestion }) => {
      const shown = displayHeardVerse(raw);
      return { key: getLmCandidateKey(raw), label: shown.label, snippet: shown.snippet, suggestion };
    });
  }, [displayHeardVerse, visibleQueueVerses, visibleSuggestions]);
  useEffect(() => {
    onActivity?.({
      status: activityStatus,
      heard: heardVerseCount,
      latest: newestHeardKey
        ? { key: newestHeardKey, label: newestHeardLabel, snippet: newestHeardSnippet, suggestion: newestIsSuggestion }
        : null,
      recent: recentHeard,
      notice: translationNotice,
    });
  }, [activityStatus, heardVerseCount, newestHeardKey, newestHeardLabel, newestHeardSnippet, newestIsSuggestion, recentHeard, translationNotice, onActivity]);

  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = {
      showHeardVerse: (key: string) => {
        const candidate = findHeardVerse(key);
        if (!candidate) return;
        const source = queueVerses.some((c) => getLmCandidateKey(c) === key) ? "queue" : "suggestion";
        handleShowHeardVerse(key, candidate, source);
      },
    };
    return () => {
      controlRef.current = null;
    };
  }, [controlRef, findHeardVerse, handleShowHeardVerse, queueVerses]);

  // Small view: the newest verses, plus the one being edited or selected.
  const compactHeardVerses = (() => {
    const all = [
      ...visibleQueueVerses.map((c) => ({ c, source: "queue" as const })),
      ...visibleSuggestions.map((c) => ({ c, source: "suggestion" as const })),
    ];
    const shown = all.slice(0, column ? VERSE_AI_COLUMN_LIMIT : VERSE_AI_COMPACT_LIMIT);
    const keep = all.find(({ c }) => {
      const key = getLmCandidateKey(c);
      return key === editingVerseKey || key === selectedVerseKey;
    });
    if (keep && !shown.includes(keep)) shown.push(keep);
    return { shown, more: all.length - shown.length };
  })();

  const renderHeardVerse = (raw: VoiceBibleCandidate, source: "queue" | "suggestion", index: number) => {
    const isNewest = getLmCandidateKey(raw) === newestHeardKey;
    const key = getLmCandidateKey(raw);
    const candidate = displayHeardVerse(raw);
    const detectedAt = detectedAtRef.current.get(key) ?? Date.now();
    const freshness = getFreshness(detectedAt, now);
    const isLive = liveVerse ? getLmCandidateKey(liveVerse) === getLmCandidateKey(candidate) : false;
    const isPinned = pinnedVerseKeys.has(key);
    if (editingVerseKey === key) {
      return (
        <HeardVerseEditForm
          key={`${source}-edit-${key}`}
          candidate={candidate}
          translation={settings.translation}
          showDisabled={showVerseDisabled}
          onCancel={() => setEditingVerseKey(null)}
          onSave={(edited, show) => handleSaveHeardVerseEdit(key, edited, show)}
        />
      );
    }
    return (
      <HeardVerseCard
        key={`${source}-${key}-${index}`}
        candidate={candidate}
        freshnessLabel={freshness.label}
        translation={heardVerseTranslation(candidate)}
        selected={selectedVerseKey === key}
        live={isLive}
        pinned={isPinned}
        suggestion={source === "suggestion"}
        newest={isNewest}
        showDisabled={showVerseDisabled}
        showLabel={pushActionTitle}
        onSelect={() => setSelectedVerseKey(key)}
        onShow={() => handleShowHeardVerse(key, candidate, source)}
        onEdit={() => {
          setSelectedVerseKey(key);
          setEditingVerseKey(key);
        }}
        onCopy={() => void handleCopyHeardVerse(candidate)}
        onOpenInBible={() => handleOpenHeardVerseInBible(candidate)}
        onTogglePin={() => handleTogglePinHeardVerse(key, candidate)}
        onOpenMenu={(x, y) => setVerseMenu({ key, x, y })}
      />
    );
  };

  const menuVerse = verseMenu ? findHeardVerse(verseMenu.key) : null;

  return (
    <div
      style={bibleCompact ? { ...S.root, height: "auto", maxHeight: "100%" } : S.root}
      ref={rootRef}
      className={isBibleVariant ? `verse-ai-root verse-ai-root--${expanded ? "expanded" : collapsed ? "collapsed" : "compact"}${editingVerseKey ? " verse-ai-root--editing" : ""}` : undefined}
    >
      <style>{`\n        @keyframes lm-pulse{0%{opacity:1;transform:scale(1)}50%{opacity:.5;transform:scale(1.6)}100%{opacity:1;transform:scale(1)}}
        .lm-candidate-card {
          border: 1px solid var(--dock-border, var(--border));
          background: var(--dock-surface, var(--surface));
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
          transition: background 140ms ease, border-color 140ms ease, box-shadow 140ms ease, transform 140ms ease;
        }
        .lm-candidate-card:hover {
          border-color: rgba(56, 189, 248, 0.6);
          background: var(--dock-surface-hover, var(--surface-hover));
          box-shadow: 0 4px 16px rgba(14, 165, 233, 0.16);
          transform: translateY(-1px);
        }
        .lm-candidate-card:focus-visible {
          outline: 2px solid #38BDF8;
          outline-offset: 1px;
        }
        .lm-candidate-card--suggestion {
          border-color: var(--dock-border, var(--border));
          background: var(--dock-surface, var(--surface));
        }
        .lm-candidate-card--suggestion:hover {
          border-color: rgba(56, 189, 248, 0.6);
          background: var(--dock-surface-hover, var(--surface-hover));
          box-shadow: 0 4px 16px rgba(14, 165, 233, 0.16);
        }
        .lm-candidate-card--pinned {
          box-shadow: inset 3px 0 0 rgba(56, 189, 248, 0.9);
        }
        .lm-candidate-card--active,
        .lm-candidate-card--active:hover {
          border-color: rgba(56, 189, 248, 0.85);
          background: var(--dock-surface-alt, var(--surface-raised));
          box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.3), 0 4px 16px rgba(14, 165, 233, 0.25);
        }
        .lm-tab--compact:hover {
          border-color: rgba(96,165,250,0.58) !important;
          background: rgba(59,130,246,0.12) !important;
          color: var(--dock-text, var(--text-primary)) !important;
          box-shadow: 0 4px 12px rgba(15,23,42,0.24);
          transform: translateY(-1px);
        }
        .lm-tab--compact:focus-visible {
          outline: 2px solid #60A5FA;
          outline-offset: 1px;
        }
        .lm-tab--compact:active {
          transform: translateY(1px) scale(0.98);
        }
        .lm-pin-button {
          border: 1px solid var(--dock-border, var(--border));
          background: var(--dock-surface-alt, var(--surface-raised));
          color: var(--dock-text-dim, var(--text-muted));
          cursor: pointer;
          transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 140ms ease;
        }
        .lm-pin-button:hover {
          border-color: rgba(96,165,250,0.6);
          background: rgba(96,165,250,0.18);
          color: var(--accent-blue);
        }
        .lm-pin-button:active {
          transform: scale(0.94);
        }
        .lm-pin-button--active {
          border-color: rgba(96,165,250,0.7);
          background: rgba(96,165,250,0.2);
          color: var(--accent-blue);
        }
        .lm-suggestions-resizer {
          border-top: 1px solid var(--dock-border, var(--border));
          background: rgba(255,255,255,0.015);
          cursor: row-resize;
          transition: background-color 140ms ease, border-color 140ms ease;
        }
        .lm-suggestions-resizer:hover,
        .lm-suggestions-resizer:focus-visible,
        .lm-suggestions-resizer--active {
          border-top-color: rgba(96,165,250,0.72);
          background: rgba(59,130,246,0.1);
          outline: none;
        }
        .lm-suggestions-resizer__grip {
          width: 38px;
          height: 3px;
          border-radius: 999px;
          background: var(--dock-text-dim, var(--text-muted));
          transition: background-color 140ms ease, width 140ms ease;
        }
        .lm-suggestions-resizer:hover .lm-suggestions-resizer__grip,
        .lm-suggestions-resizer:focus-visible .lm-suggestions-resizer__grip,
        .lm-suggestions-resizer--active .lm-suggestions-resizer__grip {
          width: 48px;
          background: #60A5FA;
        }\n      `}</style>
      {isTestEnv && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 10px",
            background: "rgba(127, 29, 29, 0.92)",
            borderBottom: "1px solid rgba(245, 158, 11, 0.65)",
            color: "#fff7ed",
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 42,
              padding: "2px 6px",
              borderRadius: 999,
              background: "#f59e0b",
              color: "#7f1d1d",
            }}
          >
            {tr("ui.test")}
          </span>
          <span>{t("dock.ui.testingEnvironmentOnlyStartVerseAiFrom", "Testing environment only. Start Verse AI from the test desktop app on this machine.")}</span>
        </div>
      )}
      <div className="verse-ai-header">
        <div className="verse-ai-header__title">
          <span className="verse-ai-header__name">{t("dock.ui.verseAi", "Verse AI")}</span>
          <span className={`verse-ai-header__status verse-ai-header__status--${lmStatus === "listening" ? "on" : isListening ? "starting" : appConnected ? "off" : "offline"}`}>
            <span className="verse-ai-header__dot" aria-hidden="true" />
            {lmStatus === "listening"
              ? `${t("dock.ui.listening", "Listening")}${lmSessionStartedAt ? ` · ${formatVerseAiElapsed(now - lmSessionStartedAt)}` : ""}`
              : isListening
                ? t("dock.ui.starting", "Starting…")
                : appConnected
                  ? t("dock.ui.off", "Off")
                  : t("lm.offline")}
          </span>
        </div>
        {creditLabel && (
          <span className="verse-ai-header__chip" style={proUnlocked ? { color: "var(--success)" } : undefined}>{creditLabel}</span>
        )}
        {!bibleCompact && (
        <>
        <button
          type="button"
          className="verse-ai-header__icon"
          onClick={() => setShowHelp(true)}
          title={t("lm.interactionHelp", "Interaction help")}
          aria-label={t("lm.interactionHelp", "Interaction help")}
          aria-expanded={showHelp}
          data-testid="lm-interaction-help"
        >
          <Icon name="help_outline" size={14} />
        </button>
        <button
          type="button"
          className="verse-ai-header__icon"
          onClick={() => setShowSettings(!showSettings)}
          title={t("lm.settings")}
          aria-label={t("lm.settings")}
        >
          <Icon name="settings" size={14} />
        </button>
        </>
        )}
        {/* Verse AI is started and stopped in the MakeChurchEazy app. Only the
            presentation page, which listens with its own microphone, has a switch. */}
        {allowLocalMicControls && (
        <button
          type="button"
          role="switch"
          aria-checked={isListening}
          aria-label={t("dock.ui.verseAiListening", "Verse AI listening")}
          className={`verse-ai-switch${isListening ? " verse-ai-switch--on" : ""}`}
          onClick={handleListeningSwitch}
          title={isListening ? t("dock.ui.stopListening", "Stop listening") : appConnected || allowLocalMicControls ? t("dock.ui.startListening", "Start listening") : openAppToStartText}
          data-testid="verse-ai-switch"
        >
          <span className="verse-ai-switch__knob" />
        </button>
        )}
        {isBibleVariant && !expanded && heardVerseCount > 0 && (
          <span className="verse-ai-header__count" data-testid="verse-ai-heard-count">{heardVerseCount} {tr("ui.heard2")}</span>
        )}
        {isBibleVariant && !expanded && (
          <>
            <button
              type="button"
              className="verse-ai-header__icon"
              onClick={onToggleExpanded}
              title={t("dock.ui.enlargeVerseAi", "Enlarge Verse AI")}
              aria-label={t("dock.ui.enlargeVerseAi", "Enlarge Verse AI")}
              data-testid="verse-ai-enlarge"
            >
              <Icon name="open_in_full" size={13} />
            </button>
            <button
              type="button"
              className="verse-ai-header__icon"
              onClick={onToggleCollapsed}
              title={collapsed ? t("dock.ui.showVerseAi", "Show Verse AI") : t("dock.ui.hideVerseAiOpenItAgainWith", "Hide Verse AI (open it again with the Verse AI button)")}
              aria-label={collapsed ? t("dock.ui.showVerseAi", "Show Verse AI") : t("dock.ui.hideVerseAi", "Hide Verse AI")}
              aria-expanded={!collapsed}
              data-testid="verse-ai-collapse"
            >
              <Icon name={collapsed ? "expand_more" : "expand_less"} size={14} />
            </button>
          </>
        )}
        {isBibleVariant && expanded && (
          <button
            type="button"
            className="verse-ai-header__close"
            onClick={onToggleExpanded}
            title={t("dock.ui.closeVerseAiAndGoBackTo", "Close Verse AI and go back to the Bible")}
            aria-label={t("dock.ui.closeVerseAiAndGoBackTo", "Close Verse AI and go back to the Bible")}
            data-testid="verse-ai-close"
          >
            <Icon name="close" size={14} />
            <span>{t("dock.ui.close", "Close")}</span>
          </button>
        )}
      </div>

      {bibleCompact && !collapsed && (
        <div className="verse-ai-top__body" data-testid="verse-ai-top">
          {latestTranscriptText && (
            <div className="verse-ai-top__transcript" title={t("dock.ui.whatVerseAiIsHearing", "What Verse AI is hearing")}>
              <Icon name="subtitles" size={13} />
              <p>{latestTranscriptText}</p>
            </div>
          )}
          {heardVerseCount === 0 ? (
            <p className="verse-ai-top__empty">
              {isListening
                ? t("lm.waitingForDetection")
                : appConnected
                  ? <>{t("dock.ui.toFindVersesAsThePreacherSpeaks", "To find verses as the preacher speaks, start")}{" "}<strong>{t("dock.ui.verseAi", "Verse AI")}</strong>{" "}{t("dock.ui.inTheMakechurcheazyAppHeardVersesAnd", "in the MakeChurchEazy app. Heard verses and the live transcript will show here.")}</>
                  : <>{t("dock.ui.openTheMakechurcheazyAppThenStart", "Open the MakeChurchEazy app, then start")}{" "}<strong>{t("dock.ui.verseAi", "Verse AI")}</strong>{" "}{t("dock.ui.thereHeardVersesAndTheLiveTranscript", "there. Heard verses and the live transcript will show here.")}</>}
            </p>
          ) : (
            <div className="verse-ai-top__list">
              {compactHeardVerses.shown.map(({ c, source }, i) => renderHeardVerse(c, source, i))}
              {compactHeardVerses.more > 0 && (
                <button
                  type="button"
                  className="verse-ai-top__more"
                  onClick={onToggleExpanded}
                  data-testid="verse-ai-see-all"
                >
                  +{compactHeardVerses.more}{" "}{t("dock.ui.moreSeeAll", "more · See all")}
                </button>
              )}
            </div>
          )}
          {heardVerseCount > 0 && (
            <p className="verse-ai-top__hint">{t("dock.ui.startOrStopVerseAiInThe", "Start or stop Verse AI in the MakeChurchEazy app.")}</p>
          )}
        </div>
      )}

      {!bibleCompact && (
      <div style={isCompactHeight ? S.mainAreaCompact : S.mainArea} data-compact-height={isCompactHeight}>
      <div
        style={{ ...S.tabBar, ...(isCompactHeight ? S.tabBarCompact : undefined) }}
        className={isCompactHeight ? "lm-tab-bar lm-tab-bar--compact" : "lm-tab-bar"}
        ref={tabBarRef}
        role="tablist"
        aria-orientation={isCompactHeight ? "vertical" : "horizontal"}
        aria-label={t("lm.tabs", "Speech assistant views")}
      >
        {(["up-next", "transcript", "history"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className={`lm-tab${isCompactHeight ? " lm-tab--compact" : ""}`}
            style={{
              ...S.tab,
              ...(isCompactHeight ? S.tabCompact : undefined),
              ...(activeTab === tab ? S.tabActive : undefined),
              ...(isCompactHeight && activeTab === tab ? S.tabActiveCompact : undefined),
            }}
            onClick={() => setActiveTab(tab)}
            title={tab === "up-next" ? t("lm.tabUpNext") : tab === "transcript" ? t("lm.tabTranscript") : t("lm.tabHistory")}
            aria-label={tab === "up-next" ? t("lm.tabUpNext") : tab === "transcript" ? t("lm.tabTranscript") : t("lm.tabHistory")}
            data-testid={`lm-tab-${tab}`}
          >
            <Icon
              name={tab === "up-next" ? "queue" : tab === "transcript" ? "subtitles" : "history"}
              size={12}
            />
            {!isCompactHeight && tabBarWidth >= 200 && (
              <span>{tab === "up-next" ? t("lm.tabUpNext") : tab === "transcript" ? t("lm.tabTranscript") : t("lm.tabHistory")}</span>
            )}
          </button>
        ))}
      </div>

      {activeTab === "up-next" && (
        <div style={S.tabContent}>
          {/* ── QUEUE ── */}
          <div style={S.queueSectionFull}>
            <div style={S.sectionHeader}>
              <span style={S.sectionLabel}>{t("lm.queue")}</span>
              {visibleQueueVerses.length > 0 && (
                <span style={S.sectionCount}>{visibleQueueVerses.length}</span>
              )}
            </div>
            {pinnedVerses.length > 0 && (
              <div style={S.pinnedRow}>
                {pinnedVerses.map((c, i) => {
                  const key = getLmCandidateKey(c);
                  return (
                    <div
                      key={`pin-${key}-${i}`}
                      style={S.pinnedChip}
                      onClick={() => void handlePushVerse(c, "queue")}
                      title={presentationLinkMode ? t("dock.ui.clickToShowOnThePresentationScreen", "Click to show on the presentation screen") : t("dock.ui.clickToPushToObs", "Click to push to OBS")}
                    >
                      <Icon name="push_pin" size={14} /> {c.label}
                      <button
                        style={S.pinnedChipClose}
                        onClick={(e) => { e.stopPropagation(); handleUnpinVerse(key); }}
                        title={t("dock.ui.unpin", "Unpin")}
                      >
                        <Icon name="close" size={9} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            <div style={S.queueScroll}>
              {visibleQueueVerses.length === 0 && pinnedVerses.length === 0 && (
                isListening ? (
                  <div style={S.sectionEmpty}>
                    <Icon name="mic" size={32} style={{ opacity: 0.15 }} />
                    <span style={S.sectionEmptyText}>{t("lm.waitingForDetection")}</span>
                  </div>
                ) : (
                  <div className="verse-ai-intro">
                    <span className="verse-ai-intro__icon" aria-hidden="true"><Icon name="mic" size={22} /></span>
                    <h2 className="verse-ai-intro__title">{t("dock.ui.findVersesAsThePreacherSpeaks", "Find verses as the preacher speaks")}</h2>
                    <p className="verse-ai-intro__text">
                      {t("dock.ui.verseAiListensToTheSermonAnd", "Verse AI listens to the sermon and lists each verse it hears. Show one with a click. The Bible tab keeps working as normal.")}
                    </p>
                    {allowLocalMicControls ? (
                      <button type="button" className="verse-ai-btn verse-ai-btn--primary verse-ai-intro__start" onClick={handleListeningSwitch}>
                        <Icon name="mic" size={15} />
                        <span>{t("dock.ui.startListening", "Start listening")}</span>
                      </button>
                    ) : (
                      <p className="verse-ai-intro__hint">
                        {appConnected ? t("dock.ui.startOrStopVerseAiInThe", "Start or stop Verse AI in the MakeChurchEazy app.") : openAppToStartText}
                      </p>
                    )}
                  </div>
                )
              )}
              {visibleQueueVerses.map((c, i) => renderHeardVerse(c, "queue", i))}
            </div>
          </div>

          {visibleSuggestions.length > 0 && (
            <div style={{ ...S.suggestionsSection, height: `${suggestionsHeightPercent}%` }}>
              <div
                className={`lm-suggestions-resizer${isResizingSuggestions ? " lm-suggestions-resizer--active" : ""}`}
                style={S.suggestionsResizeHandle}
                role="separator"
                tabIndex={0}
                aria-orientation="horizontal"
                aria-label={t("lm.resizeSuggestions", "Resize suggestions panel")}
                aria-valuemin={MIN_SUGGESTIONS_HEIGHT_PERCENT}
                aria-valuemax={MAX_SUGGESTIONS_HEIGHT_PERCENT}
                aria-valuenow={Math.round(suggestionsHeightPercent)}
                aria-valuetext={i18n.t("ui.suggestionsPanelHeight", { value: Math.round(suggestionsHeightPercent) })}
                title={t("lm.resizeSuggestionsHint", "Drag to resize Queue and Suggestions")}
                onPointerDown={startSuggestionsResize}
                onKeyDown={handleSuggestionsResizeKeyDown}
              >
                <span className="lm-suggestions-resizer__grip" style={S.suggestionsResizeGrip} aria-hidden="true" />
              </div>
              <div style={S.sectionHeader}>
                <span style={S.sectionLabel}>{t("lm.suggestions", "Suggestions")}</span>
                <span style={S.sectionCount}>{visibleSuggestions.length}</span>
              </div>
              <div style={S.suggestionsScroll}>
                {visibleSuggestions.map((c, i) => renderHeardVerse(c, "suggestion", i))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "transcript" && (
        <div style={S.tabContent}>
          <div style={S.transcriptSectionFull}>
            <div style={S.transcriptHint}>
              {t(
                "lm.transcriptHint",
                "Click a line to copy it. Double-click to select lines, then copy, edit, save in Notes or show on screen. Right-click a line for the same options.",
              )}
            </div>
            <div style={S.transcriptFeed} ref={transcriptRef}>
              {recentEntries.length === 0 && (
                <div style={S.sectionEmpty}>
                  <span style={S.sectionEmptyText}>
                    {isListening ? t("lm.waitingForSpeech") : t("lm.noTranscript")}
                  </span>
                </div>
              )}
              {recentEntries.map((entry, index) => {
                const isSelected = selectedEntryIds.has(entry.id);
                const showActionBar = isSelectionMode && entry.id === lastSelectedEntryId;
                const isLive = index === liveEntryIndex;

                return (
                  <div
                    key={entry.id}
                    style={{
                      ...S.transcriptItem,
                      ...(isSelected ? S.transcriptItemSelected : {}),
                      ...(isSelectionMode ? { paddingLeft: 2 } : {}),
                      ...(showActionBar ? { paddingBottom: 0 } : {}),
                      ...(isLive ? S.transcriptItemLive : {}),
                    }}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('[data-action-bar]')) return;
                      if ((e.target as HTMLElement).tagName.toLowerCase() === "input") return;
                      handleLineClick(entry.id);
                    }}
                    onContextMenu={(e) => handleContextMenu(e, entry.id)}
                  >
                    <div style={S.transcriptLine}>
                      <div style={{
                        ...S.checkboxContainer,
                        ...(isSelectionMode ? S.checkboxContainerVisible : {}),
                      }}>
                        <input
                          type="checkbox"
                          style={S.checkbox}
                          checked={isSelected}
                          onChange={(e) => {
                            setSelectedEntryIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(entry.id);
                              else next.delete(entry.id);
                              return next;
                            });
                          }}
                        />
                      </div>
                      {isLive && <span style={S.liveDot} />}
                      <span style={{
                        ...S.transcriptTextBase,
                        ...(isSelected ? S.transcriptTextSelected : {}),
                        ...(!entry.finalized ? S.transcriptTextActive : S.transcriptTextDim),
                        ...(isLive ? S.transcriptTextLive : {}),
                      }}>
                        {renderText(entry.text, isLive)}
                      </span>

                    </div>

                    {showActionBar && (
                      <div data-action-bar style={S.actionBar}>
                        <div style={S.actionBarLeft}>
                          <span style={S.selectionCount}>{selectedEntries.length} {tr("ui.selected2")}</span>
                        </div>
                        <div style={S.actionBarRight} ref={selectionActionsRef}>
                          <button
                            type="button"
                            style={S.btnCloseSelection}
                            onClick={(e) => { e.stopPropagation(); handleCancelSelection(); }}
                            aria-label={t("dock.ui.closeSelection", "Close selection")}
                            title={t("dock.ui.closeSelection", "Close selection")}
                          >
                            <X size={14} strokeWidth={2.4} />
                          </button>
                          <button
                            type="button"
                            style={S.btnAction}
                            onClick={(e) => { e.stopPropagation(); handleCopyAll(); }}
                            title={t("dock.ui.copySelectedTranscriptLines", "Copy selected transcript lines")}
                            aria-label={t("dock.ui.copySelectedTranscriptLines", "Copy selected transcript lines")}
                          >
                            <Copy size={12} />
                          </button>
                          <button
                            type="button"
                            style={S.btnIcon}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectionActionsOpen((open) => !open);
                            }}
                            aria-label={t("dock.ui.moreSelectionActions", "More selection actions")}
                            title={t("dock.ui.moreSelectionActions", "More selection actions")}
                            aria-haspopup="menu"
                            aria-expanded={selectionActionsOpen}
                          >
                            <MoreHorizontal size={15} />
                          </button>
                          {selectionActionsOpen && (
                            <div style={S.selectionOverflowMenu} role="menu">
                              <button
                                type="button"
                                style={{ ...S.contextMenuItem, ...(isFreePlan ? S.contextMenuItemDisabled : {}) }}
                                role="menuitem"
                                onClick={(e) => { e.stopPropagation(); handleEditAll(); }}
                                disabled={isFreePlan}
                                title={isFreePlan ? t("dock.ui.editRequiresAPaidPlan", "Edit requires a paid plan") : t("dock.ui.editSelectedTranscriptLines", "Edit selected transcript lines")}
                              >
                                <Edit2 size={13} />
                                {t("dock.ui.edit", "Edit")}
                              </button>
                              <button
                                type="button"
                                style={{ ...S.contextMenuItem, ...(isFreePlan ? S.contextMenuItemDisabled : {}) }}
                                role="menuitem"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const text = selectedEntries.map((selected) => selected.text).filter(Boolean).join("\n");
                                  void handlePushToNotes(text);
                                  handleCancelSelection();
                                }}
                                disabled={isFreePlan}
                                title={isFreePlan ? t("dock.ui.saveInNotesRequiresAPaidPlan", "Save in Notes requires a paid plan") : t("dock.ui.saveSelectedTranscriptLinesInNotes", "Save selected transcript lines in Notes")}
                              >
                                <StickyNote size={13} />
                                {t("dock.ui.saveInNotes", "Save in Notes")}
                              </button>
                              <button
                                type="button"
                                style={S.contextMenuItem}
                                role="menuitem"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const text = selectedEntries.map((selected) => selected.text).filter(Boolean).join("\n");
                                  void handleSaveAndShowTranscript(text);
                                  handleCancelSelection();
                                }}
                                disabled={pushing}
                              >
                                <MonitorUp size={13} />
                                {transcriptPushShortLabel}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeTab === "history" && (
        <div style={S.tabContent}>
          <div style={S.historySectionFull}>
            {history.length === 0 && (
              <div style={S.sectionEmpty}>
                <span style={S.sectionEmptyText}>{t("lm.historyEmpty")}</span>
              </div>
            )}
            {history.map((ref, i) => {
              const parsed = parseScriptureReference(ref);
              const clickable = parsed && parsed.book && parsed.chapter && parsed.verse;
              return (
                <div
                  key={`hist-${i}`}
                  style={clickable ? S.historyItemClickable : S.historyItem}
                  onClick={() => {
                    if (!clickable || !parsed.book || !parsed.chapter || !parsed.verse) return;
                    onNavigateToBible?.();
                    navigateBibleDock({
                      book: parsed.book,
                      chapter: parsed.chapter,
                      verse: parsed.verse!,
                    }, true);
                  }}
                  title={clickable ? t("lm.historyClickHint") : undefined}
                >
                  {clickable && <Icon name="menu_book" size={12} style={{ flexShrink: 0, opacity: 0.5 }} />}
                  <span>{ref}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      </div>
      )}

      {pushSuccess && (
        <div style={S.toast}>
          <Icon name="check_circle" size={14} />
          <span>{pushSuccess}</span>
        </div>
      )}
      {pushError && (
        <div style={S.toastError}>
          <Icon name="error" size={14} />
          <span>{pushError}</span>
        </div>
      )}

      {toastMessage && (
        <div style={S.transcriptToast}>
          <Check size={14} />
          <span>{toastMessage}</span>
        </div>
      )}

      {matching && (
        <div style={S.matchingBar}>
          <span style={S.matchingText}>{t("lm.searchingScriptures")}</span>
        </div>
      )}

      {verseMenu && menuVerse && (
        <HeardVerseMenu
          x={verseMenu.x}
          y={verseMenu.y}
          pinned={pinnedVerseKeys.has(verseMenu.key)}
          showDisabled={showVerseDisabled}
          onClose={() => setVerseMenu(null)}
          onShow={() => handleShowHeardVerse(verseMenu.key, menuVerse, queuedVerseKeys.has(verseMenu.key) ? "queue" : "suggestion")}
          onOpenInBible={() => handleOpenHeardVerseInBible(menuVerse)}
          onTogglePin={() => handleTogglePinHeardVerse(verseMenu.key, menuVerse)}
          onEdit={() => {
            setSelectedVerseKey(verseMenu.key);
            setEditingVerseKey(verseMenu.key);
          }}
          onCopyVerse={() => void handleCopyHeardVerse(menuVerse)}
          onCopyReference={() => void handleCopyHeardVerse(menuVerse, true)}
          onRemove={() => handleRemoveHeardVerse(verseMenu.key)}
        />
      )}

      {showStopConfirm && (
        <ModalDialog
          tone="danger"
          icon={<MicOff size={26} />}
          title={t("lm.stopListening")}
          actions={[
            { label: t("common.cancel"), variant: "ghost", onClick: () => setShowStopConfirm(false) },
            { label: t("lm.stopListening"), variant: "danger", icon: <StopCircle size={14} />, onClick: confirmStop },
          ]}
          onClose={() => setShowStopConfirm(false)}
          zIndex={10002}
        >
          <p>{t("lm.stopListeningConfirm")}</p>
        </ModalDialog>
      )}

      {inactivityNotice && (
        <div
          style={{
            position: "fixed",
            bottom: 16,
            right: 16,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 14px",
            background: "var(--surface)",
            color: "var(--dock-text, var(--text-primary))",
            border: "1px solid var(--border)",
            borderRadius: 6,
            boxShadow: "0 6px 18px rgba(0,0,0,0.4)",
            fontSize: 12,
            fontWeight: 500,
          }}
        >
          <span>{inactivityNotice}</span>
          <button
            onClick={() => {
              setInactivityNotice(null);
              void loadLmDockService().then((s) => s.clearInactivityNotice());
            }}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              marginLeft: 4,
            }}
          >
            ✕
          </button>
        </div>
      )}

      {showHelp && (
        <ModalDialog
          tone="info"
          icon={<HelpCircle size={26} />}
          title={t("lm.interactionHelpTitle", "LM transcript help")}
          extra={
            <ModalPanel>
              <ul data-testid="lm-interaction-help-modal">
                <li>{t("lm.interactionHelpCopy", "Click a transcript line to copy it.")}</li>
                <li>{t("lm.interactionHelpSelect", "Double-click a line to select it for actions.")}</li>
                <li>{t("lm.interactionHelpActions", "Use the action buttons to save in Notes or send to OBS.")}</li>
              </ul>
            </ModalPanel>
          }
          actions={[{ label: t("common.done", "Done"), variant: "primary", autoFocus: true, onClick: () => setShowHelp(false) }]}
          onClose={() => setShowHelp(false)}
          zIndex={10002}
        />
      )}

      {error && (
        <div style={S.errorBanner}>
          <Icon name="warning" size={12} style={{ color: "#EF4444" }} />
          <span style={{ color: "#FCA5A5", fontSize: 11 }}>{error}</span>
        </div>
      )}

      {contextMenu.visible && (
        <div
          ref={(el) => fitPopover(el)}
          style={{ ...S.contextMenu, top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            style={S.contextMenuItem}
            onClick={() => {
              if (contextMenu.entryId !== null) {
                setIsSelectionMode(true);
                setSelectedEntryIds(new Set([contextMenu.entryId]));
              }
              setContextMenu(prev => ({ ...prev, visible: false }));
            }}
          >
            {t("dock.ui.select", "Select")}
          </button>
          <button
            style={S.contextMenuItem}
            onClick={() => {
              if (contextEntry?.text) {
                const text = contextEntry.text;
                if (text) {
                  navigator.clipboard.writeText(text).catch(() => { });
                  showToast(t("dock.ui.copiedToClipboard", "Copied to clipboard!"));
                }
              }
              setContextMenu(prev => ({ ...prev, visible: false }));
            }}
          >
            {t("dock.ui.copy", "Copy")}
          </button>
          <button
            style={{ ...S.contextMenuItem, ...(isFreePlan ? S.contextMenuItemDisabled : {}) }}
            onClick={() => {
              if (contextEntry) {
                setEditModal({ visible: true, text: contextEntry.text });
              }
              setContextMenu(prev => ({ ...prev, visible: false }));
            }}
            disabled={isFreePlan}
            title={isFreePlan ? t("dock.ui.editRequiresAPaidPlan", "Edit requires a paid plan") : t("dock.ui.editSelectedTranscriptLine", "Edit selected transcript line")}
          >
            {t("dock.ui.edit", "Edit")}
          </button>
          <button
            style={S.contextMenuItem}
            onClick={() => {
              if (contextEntry?.text) {
                const text = contextEntry.text;
                if (text) void handleSaveAndShowTranscript(text);
              }
              setContextMenu(prev => ({ ...prev, visible: false }));
            }}
            disabled={pushing}
          >
            {transcriptPushLabel}
          </button>
          <button
            style={{ ...S.contextMenuItem, ...(isFreePlan ? S.contextMenuItemDisabled : {}) }}
            onClick={() => {
              if (contextEntry) {
                void handlePushToNotes(contextEntry.text);
              }
              setContextMenu(prev => ({ ...prev, visible: false }));
            }}
            disabled={isFreePlan}
            title={isFreePlan ? t("dock.ui.saveInNotesRequiresAPaidPlan", "Save in Notes requires a paid plan") : t("dock.ui.saveSelectedTranscriptLineInNotes", "Save selected transcript line in Notes")}
          >
            {t("dock.ui.saveInNotes", "Save in Notes")}
          </button>
        </div>
      )}

      {editModal.visible && (
        <div style={S.editModalOverlay} onClick={() => setEditModal({ visible: false, text: "" })}>
          <div style={S.editModalContent} onClick={(e) => e.stopPropagation()}>
            <div style={S.editModalHeader}>
              <h2 style={S.editModalTitle}>
                <Edit2 size={16} />{" "}{t("dock.ui.editSelection", "Edit Selection")}
              </h2>
              <button style={S.editModalClose} onClick={() => setEditModal({ visible: false, text: "" })}>
                ✕
              </button>
            </div>
            <div style={S.editModalBody}>
              <DockNotesTextTools
                className="dock-notes-text-tools dock-notes-text-tools--editor"
                buttonClassName="dock-notes-text-tools__btn"
                onAction={applyEditTextTool}
              />
              <label style={S.editModalLabel}>{t("dock.ui.contentToEdit", "Content to edit")}</label>
              <textarea
                style={S.editModalTextarea}
                rows={6}
                value={editModal.text}
                onChange={(e) => setEditModal(prev => ({ ...prev, text: e.target.value }))}
              />
            </div>
            <div style={S.editModalFooter}>
              <button style={S.modalBtnGhost} onClick={() => { setEditModal({ visible: false, text: "" }); handleCancelSelection(); }}>{t("dock.ui.cancel", "Cancel")}</button>
              <button
                style={{ ...S.btnSecondary, ...(isFreePlan ? S.modalButtonDisabled : {}) }}
                onClick={() => { void handlePushToNotes(editModal.text); setEditModal({ visible: false, text: "" }); handleCancelSelection(); }}
                disabled={isFreePlan}
                title={isFreePlan ? t("dock.ui.saveInNotesRequiresAPaidPlan", "Save in Notes requires a paid plan") : t("dock.ui.saveInNotes", "Save in Notes")}
              >
                <StickyNote size={14} />{" "}{t("dock.ui.saveInNotes", "Save in Notes")}
              </button>
              <button
                style={S.btnPrimary}
                onClick={() => { handleEditPushToOBS(); handleCancelSelection(); }}
                disabled={pushing}
              >
                {transcriptPushLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <>
          <div style={S.settingsOverlay} onClick={() => setShowSettings(false)} />
          <div style={S.settingsPanel}>
            <div style={S.settingsHeader}>
              <span style={S.settingsTitle}>{t("lm.settings")}</span>
              <button style={S.settingsClose} onClick={() => setShowSettings(false)}>
                <Icon name="close" size={14} />
              </button>
            </div>

            <div style={S.settingsBody}>
              {!presentationLinkMode && (
                <div style={S.settingsGroup}>
                  <div style={S.settingsGroupLabel}>{t("lm.overlayMode")}</div>
                  {renderOverlayModeSwitch()}
                  <span style={S.settingHint}>{t("lm.overlayModeHintBible", "Bible projects exactly like the Bible tab (its Full/LT mode, theme, text size and reference style). Full or LT forces that mode for scriptures and transcript notes.")}</span>
                </div>
              )}

              {allowLocalMicControls && (
                <div style={S.settingsGroup}>
                  <div style={S.settingsGroupLabel}>{t("dock.ui.microphone", "MICROPHONE")}</div>
                  <div style={S.settingRow}>
                    <span style={S.settingLabel}>{t("dock.ui.defaultMic", "Default mic")}</span>
                    <button
                      type="button"
                      style={S.settingGhostButton}
                      onClick={() => void refreshPresentationMics()}
                      disabled={micLoading || isListening}
                    >
                      {micLoading ? t("dock.ui.loading", "Loading...") : t("dock.ui.refresh", "Refresh")}
                    </button>
                  </div>
                  <select
                    style={{ ...S.settingSelect, ...S.settingSelectFull }}
                    value={selectedMic}
                    onChange={(e) => selectPresentationMic(e.target.value)}
                    disabled={micLoading || isListening}
                    aria-label={t("dock.ui.defaultMicrophone", "Default microphone")}
                  >
                    {mics.length === 0 ? (
                      <option value="">{micLoading ? t("dock.ui.loadingMicrophones", "Loading microphones...") : t("dock.ui.defaultMicrophone", "Default microphone")}</option>
                    ) : (
                      mics.map((mic) => (
                        <option key={mic.id || mic.label} value={mic.id}>{mic.label}</option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    style={{
                      ...S.presentationMicButton,
                      ...(isListening ? S.presentationMicButtonActive : null),
                    }}
                    onClick={() => void handlePresentationListeningToggle()}
                  >
                    <Icon name={isListening ? "stop" : "mic"} size={13} />
                    <span>
                      {lmStatus === "requesting-mic" || lmStatus === "connecting"
                        ? t("dock.ui.cancelStart", "Cancel start")
                        : isListening
                          ? t("dock.ui.stopListening", "Stop listening")
                          : t("dock.ui.startListening", "Start listening")}
                    </span>
                  </button>
                  <span style={S.settingHint}>{t("dock.ui.startScriptureAssistantFromThisPresentationPage", "Start Scripture Assistant from this presentation page without opening Verse AI.")}</span>
                  {micError && <span style={S.settingError}>{micError}</span>}
                </div>
              )}

              <div style={S.settingsGroup}>
                <div style={S.settingsGroupLabel}>{t("dock.ui.autoPush", "AUTO-PUSH")}</div>
                <label style={S.settingRow}>
                  <span style={S.settingLabel}>{t("lm.autoPushQueue")}</span>
                  <input
                    type="checkbox"
                    checked={settings.autoPushQueue}
                    onChange={(e) => updateSetting("autoPushQueue", e.target.checked)}
                    style={S.settingCheckbox}
                  />
                </label>
                <span style={S.settingHint}>{t("lm.autoPushQueueHint")}</span>

                <label style={S.settingRow}>
                  <span style={S.settingLabel}>{t("lm.autoPushSuggestions")}</span>
                  <input
                    type="checkbox"
                    checked={settings.autoPushSuggestions}
                    onChange={(e) => updateSetting("autoPushSuggestions", e.target.checked)}
                    style={S.settingCheckbox}
                  />
                </label>
                <span style={S.settingHint}>{t("lm.autoPushSuggestionsHint")}</span>

                {(settings.autoPushQueue || settings.autoPushSuggestions) && (
                  <>
                    <div style={S.settingRow}>
                      <span style={S.settingLabel}>{t("lm.dedupWindow")}</span>
                      <input
                        type="number"
                        min={0}
                        max={300}
                        value={settings.autoPushDedupWindow}
                        onChange={(e) => updateSetting("autoPushDedupWindow", Math.max(0, Number(e.target.value) || 0))}
                        style={S.settingNumber}
                      />
                      <span style={S.settingUnit}>{tr("ui.sec")}</span>
                    </div>
                    <span style={S.settingHint}>{t("lm.dedupHint")}</span>
                  </>
                )}
              </div>

              <div style={S.settingsGroup}>
                <div style={S.settingsGroupLabel}>{t("dock.ui.navigation", "NAVIGATION")}</div>
                <label style={S.settingRow}>
                  <span style={S.settingLabel}>{t("lm.autoNavigate")}</span>
                  <input
                    type="checkbox"
                    checked={settings.autoNavigate}
                    onChange={(e) => updateSetting("autoNavigate", e.target.checked)}
                    style={S.settingCheckbox}
                  />
                </label>
                <span style={S.settingHint}>{t("lm.autoNavigateHint")}</span>
              </div>

              {!presentationLinkMode && (
                <div style={S.settingsGroup}>
                  <div style={S.settingsGroupLabel}>{t("dock.ui.pushTarget", "PUSH TARGET")}</div>
                  <div style={S.settingRow}>
                    <span style={S.settingLabel}>{t("lm.pushTarget")}</span>
                    <select
                      style={S.settingSelect}
                      value={settings.pushScene}
                      onChange={(e) => updateSetting("pushScene", e.target.value as "ai" | "main")}
                    >
                      <option value="ai">{t("lm.pushTargetAi")}</option>
                      <option value="main">{t("lm.pushTargetMain")}</option>
                    </select>
                  </div>
                </div>
              )}

              <div style={S.settingsGroup}>
                <div style={S.settingsGroupLabel}>{t("dock.ui.suggestionLifetime", "SUGGESTION LIFETIME")}</div>
                <div style={S.settingRow}>
                  <span style={S.settingLabel}>{t("lm.expireAfter")}</span>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={settings.suggestionLifetime}
                    onChange={(e) => updateSetting("suggestionLifetime", Math.max(5, Number(e.target.value) || 20))}
                    style={S.settingNumber}
                  />
                  <span style={S.settingUnit}>{tr("ui.sec")}</span>
                </div>
                <span style={S.settingHint}>{t("lm.expireAfterHint")}</span>
              </div>

              <div style={S.settingsGroup}>
                <div style={S.settingsGroupLabel}>{t("dock.ui.translation", "TRANSLATION")}</div>
                <div style={S.settingRow}>
                  <span style={S.settingLabel}>{t("lm.translation")}</span>
                  <select
                    style={S.settingSelect}
                    value={settings.translation}
                    onChange={(e) => updateSetting("translation", e.target.value)}
                  >
                    {(installedTranslations.some((o) => o.value === settings.translation)
                      ? installedTranslations
                      : [...installedTranslations, { value: settings.translation, label: settings.translation }]
                    ).map((option) => (
                      <option key={option.value} value={option.value}>{option.value}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={S.settingsGroup}>
                <div style={S.settingsGroupLabel}>{t("dock.ui.display", "DISPLAY")}</div>
                <label style={S.settingRow}>
                  <span style={S.settingLabel}>{t("lm.autoScrollTranscript")}</span>
                  <input
                    type="checkbox"
                    checked={settings.autoScroll}
                    onChange={(e) => updateSetting("autoScroll", e.target.checked)}
                    style={S.settingCheckbox}
                  />
                </label>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const S: Record<string, React.CSSProperties> = {
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    minHeight: 0,
    minWidth: 0,
    overflow: "hidden",
    background: "var(--dock-bg, var(--bg))",
    color: "var(--dock-text, var(--text-primary))",
    fontSize: 12,
    fontFamily: "system-ui, -apple-system, sans-serif",
  },

  statusBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "2px 12px",
    borderBottom: "1px solid var(--dock-border, var(--border))",
    flexShrink: 0,
    minHeight: 12,
    background: "var(--dock-bg, var(--bg))",
  },
  statusBarLeft: {
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: "50%",
    flexShrink: 0,
  },
  statusText: {
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    opacity: 0.8,
  },
  statusBarRight: {
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  statusChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: 3,
    fontSize: 10,
    padding: "2px 6px",
    borderRadius: 4,
    background: "rgba(255,255,255,0.06)",
    color: "var(--dock-text-dim, var(--text-muted))",
  },
  gearBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    borderRadius: 6,
    border: "none",
    background: "rgba(255,255,255,0.06)",
    color: "var(--dock-text-dim, var(--text-muted))",
    cursor: "pointer",
    transition: "all 0.15s",
  },
  mainArea: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  mainAreaCompact: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    display: "flex",
    flexDirection: "row",
    overflow: "hidden",
  },
  helpBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    borderRadius: 6,
    border: "none",
    background: "transparent",
    color: "var(--dock-text-dim, var(--text-muted))",
    cursor: "pointer",
    transition: "all 0.15s",
  },
  modeSwitchBar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "7px 10px",
    borderBottom: "1px solid var(--dock-border, var(--border))",
    background: "rgba(255,255,255,0.025)",
    flexShrink: 0,
  },
  modeSwitchPanel: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    marginBottom: 6,
  },
  modeSwitchLabel: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    minWidth: 74,
    color: "var(--dock-text, var(--text-primary))",
    fontSize: 10,
    fontWeight: 700,
    whiteSpace: "nowrap",
  },
  modeSwitchLabelWide: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    color: "var(--dock-text, var(--text-primary))",
    fontSize: 11,
    fontWeight: 700,
  },
  modeSegmented: {
    flex: 1,
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    minHeight: 30,
    padding: 2,
    borderRadius: 7,
    border: "1px solid rgba(255,255,255,0.09)",
    background: "rgba(0,0,0,0.16)",
    gap: 2,
  },
  modeSegmentedWide: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    minHeight: 34,
    padding: 2,
    borderRadius: 7,
    border: "1px solid rgba(255,255,255,0.09)",
    background: "rgba(0,0,0,0.16)",
    gap: 2,
  },
  modeSegmentButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minWidth: 0,
    minHeight: 26,
    padding: "4px 6px",
    border: "none",
    borderRadius: 5,
    background: "transparent",
    color: "var(--dock-text-dim, var(--text-muted))",
    fontSize: 10,
    fontWeight: 700,
    fontFamily: "inherit",
    cursor: "pointer",
    whiteSpace: "nowrap",
    transition: "background 0.15s, color 0.15s",
  },
  modeSegmentButtonWide: {
    minHeight: 30,
    fontSize: 11,
  },
  modeSegmentButtonActive: {
    background: "#9F442B",
    color: "#FFFFFF",
  },

  tabBar: {
    display: "flex",
    gap: 0,
    borderBottom: "1px solid var(--dock-border, var(--border))",
    flexShrink: 0,
    background: "var(--dock-bg, var(--bg))",
  },
  tabBarCompact: {
    flexDirection: "column",
    flex: "0 0 54px",
    width: 54,
    height: "100%",
    boxSizing: "border-box",
    minHeight: 0,
    alignSelf: "stretch",
    borderBottom: "none",
    borderRight: "1px solid var(--dock-border, var(--border))",
    overflow: "hidden",
    padding: "7px 5px",
    gap: 6,
  },
  tab: {
    flex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    padding: "8px 0",
    border: "none",
    borderBottom: "2px solid transparent",
    background: "transparent",
    color: "var(--dock-text-dim, var(--text-muted))",
    fontSize: 11,
    fontWeight: 600,
    cursor: "pointer",
    transition: "all 0.15s",
    fontFamily: "inherit",
  },
  tabCompact: {
    flex: "1 1 0",
    width: 42,
    height: "auto",
    minHeight: 48,
    margin: "0 auto",
    padding: 0,
    boxSizing: "border-box",
    border: "1px solid var(--dock-border, var(--border))",
    borderBottom: "1px solid var(--dock-border, var(--border))",
    borderRadius: 0,
    background: "color-mix(in srgb, var(--dock-surface-alt, var(--surface-raised)) 78%, var(--dock-surface, var(--surface)))",
  },
  tabActive: {
    color: "#3B82F6",
    borderBottom: "2px solid #3B82F6",
    background: "rgba(59,130,246,0.06)",
  },
  tabActiveCompact: {
    color: "var(--dock-text, var(--text-primary))",
    borderBottom: "1px solid rgba(96,165,250,0.76)",
    borderColor: "rgba(96,165,250,0.76)",
    background: "color-mix(in srgb, var(--dock-accent, var(--primary)) 26%, var(--dock-surface, var(--surface)))",
    boxShadow: "inset 3px 0 0 var(--dock-accent-hover, #2563EB), 0 4px 12px rgba(15,23,42,0.24)",
  },
  tabContent: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    minHeight: 0,
  },

  // ── Current / Live verse ──
  currentSection: {
    flexShrink: 0,
    padding: "6px 12px 4px",
  },
  currentCard: {
    padding: "8px 10px",
    borderRadius: 6,
    border: "1px solid rgba(59,130,246,0.25)",
    background: "rgba(59,130,246,0.04)",
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  currentCardHeader: {
    display: "flex",
    alignItems: "center",
    gap: 5,
  },
  currentDot: {
    width: 5,
    height: 5,
    borderRadius: "50%",
    background: "#60A5FA",
    animation: "lm-pulse 1.2s ease-in-out infinite",
    flexShrink: 0,
  },
  currentBadge: {
    fontSize: 9,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "var(--accent-blue)",
  },
  currentRef: {
    fontSize: 13,
    fontWeight: 700,
    color: "var(--dock-text, var(--text-primary))",
  },
  currentText: {
    fontSize: 11,
    lineHeight: "1.5",
    color: "var(--dock-text-dim, var(--text-muted))",
    fontStyle: "italic",
  },
  currentBottom: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  currentTime: {
    fontSize: 10,
    color: "var(--dock-text-dim, var(--text-muted))",
  },
  pinBtn: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 22,
    height: 22,
    borderRadius: 3,
    border: "1px solid var(--dock-border, var(--border))",
    background: "rgba(255,255,255,0.04)",
    color: "var(--dock-text-dim, var(--text-muted))",
    cursor: "pointer",
  },
  pinBtnSmall: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 24,
    height: 24,
    borderRadius: 3,
  },
  // ── Pinned chips ──
  pinnedRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 6,
  },
  pinnedChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: 3,
    padding: "1px 8px 1px 6px",
    borderRadius: 3,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid var(--dock-border, var(--border))",
    fontSize: 10,
    fontWeight: 500,
    color: "var(--dock-text-dim, var(--text-muted))",
    cursor: "pointer",
    transition: "background 0.15s",
  },
  pinnedChipClose: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 12,
    height: 12,
    borderRadius: 2,
    border: "none",
    background: "transparent",
    color: "rgba(255,255,255,0.2)",
    cursor: "pointer",
    padding: 0,
  },
  // ── Queue list ──
  queueSectionFull: {
    flex: "1 1 0",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    minHeight: 0,
  },
  sectionHeader: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 12px 4px",
    flexShrink: 0,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "var(--dock-text-dim, var(--text-muted))",
  },
  sectionCount: {
    fontSize: 9,
    fontWeight: 600,
    padding: "1px 5px",
    borderRadius: 4,
    background: "rgba(255,255,255,0.08)",
    color: "var(--dock-text-dim, var(--text-muted))",
  },
  queueScroll: {
    flex: 1,
    overflowY: "auto",
    padding: "4px 12px 8px",
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  suggestionsSection: {
    flex: "0 0 auto",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    minHeight: 0,
  },
  suggestionsResizeHandle: {
    flex: "0 0 10px",
    height: 10,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 0,
  },
  suggestionsResizeGrip: {
    display: "block",
  },
  suggestionsScroll: {
    overflowY: "auto",
    padding: "4px 12px 8px",
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  sectionEmpty: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
  },
  transcriptHint: {
    flexShrink: 0,
    position: "sticky",
    top: 0,
    zIndex: 2,
    background: "var(--dock-bg, var(--surface))",
    padding: "6px 12px",
    fontSize: 11,
    lineHeight: 1.4,
    color: "var(--dock-text-dim, var(--text-muted))",
    borderBottom: "1px solid var(--border-subtle)",
  },
  sectionEmptyText: {
    fontSize: 11,
    color: "var(--dock-text-dim, var(--text-muted))",
    textAlign: "center",
  },

  queueCard: {
    padding: "10px 12px",
    borderRadius: 10,
    display: "flex",
    flexDirection: "column",
    gap: 7,
    cursor: "pointer",
  },
  suggestionCard: {
    padding: "10px 12px",
    borderRadius: 10,
    display: "flex",
    flexDirection: "column",
    gap: 7,
    cursor: "pointer",
  },
  queueCardHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  queueCardTop: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  queueRef: {
    fontSize: 13,
    fontWeight: 700,
    color: "var(--dock-text, var(--text-primary))",
  },
  queueCardBottom: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  suggestionHint: {
    fontSize: 10,
    color: "var(--dock-text-dim, var(--text-muted))",
  },

  verseText: {
    fontSize: 13.5,
    lineHeight: "1.55",
    color: "var(--dock-text, var(--text-primary))",
    fontWeight: 500,
    fontStyle: "normal",
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 3,
    overflow: "hidden",
    textOverflow: "ellipsis",
    letterSpacing: "0.01em",
  },
  verseRefBadge: {
    fontSize: 14.5,
    fontWeight: 800,
    color: "var(--dock-text, var(--text-primary))",
    background: "var(--dock-surface-alt, var(--surface-raised))",
    border: "1px solid var(--dock-border, var(--border))",
    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.3)",
    borderRadius: 6,
    padding: "3px 10px",
    display: "inline-flex",
    alignItems: "center",
    letterSpacing: "0.02em",
  },
  verseRefBadgeLarge: {
    fontSize: 15.5,
    fontWeight: 800,
    color: "var(--dock-text, var(--text-primary))",
    background: "var(--dock-surface-alt, var(--surface-raised))",
    border: "1px solid var(--dock-border, var(--border))",
    boxShadow: "0 2px 6px rgba(0, 0, 0, 0.35)",
    borderRadius: 7,
    padding: "4px 12px",
    display: "inline-flex",
    alignItems: "center",
    letterSpacing: "0.02em",
  },

  pushBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    padding: "4px 11px",
    fontSize: 10.5,
    fontWeight: 600,
    borderRadius: 6,
    border: "1px solid rgba(59, 130, 246, 0.4)",
    background: "var(--dock-surface-alt, var(--surface-raised))",
    color: "var(--accent-blue)",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },

  // ── Transcript ──
  transcriptSectionFull: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    minHeight: 0,
  },
  transcriptFeed: {
    flex: 1,
    overflowY: "auto",
    padding: "4px 8px 8px",
    maxHeight: "70%",
  },
  transcriptItem: {
    padding: "4px 6px",
    borderRadius: 4,
    cursor: "pointer",
    transition: "background-color 0.15s",
    position: "relative",
    display: "flex",
    flexDirection: "column",
  },
  transcriptItemSelected: {
    background: "rgba(59,130,246,0.1)",
  },
  transcriptLine: {
    display: "flex",
    alignItems: "flex-start",
    gap: 8,
    width: "100%",
  },
  transcriptTextBase: {
    flex: 1,
    fontSize: 12,
    lineHeight: "1.5",
    userSelect: "none",
    transition: "color 0.15s",
  },
  transcriptTextDim: {
    color: "var(--dock-text-dim, var(--text-muted))",
  },
  transcriptTextActive: {
    color: "var(--dock-text, var(--text-primary))",
  },
  transcriptTextSelected: {
    color: "var(--accent-blue)",
  },

  checkboxContainer: {
    width: 0,
    opacity: 0,
    overflow: "hidden",
    transition: "width 0.2s, opacity 0.2s",
    flexShrink: 0,
    paddingTop: 2,
  },
  checkboxContainerVisible: {
    width: 18,
    opacity: 1,
    marginRight: 4,
  },
  checkbox: {
    width: 14,
    height: 14,
    accentColor: "#3B82F6",
    cursor: "pointer",
    flexShrink: 0,
  },

  actionBar: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    marginLeft: 28,
    padding: 6,
    gap: 8,
    border: "1px solid rgba(59,130,246,0.22)",
    borderRadius: 8,
    background: "var(--dock-surface, var(--surface))",
  },
  actionBarLeft: {
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  selectionCount: {
    fontSize: 10,
    fontWeight: 600,
    color: "var(--dock-text, var(--text-primary))",
  },
  actionBarRight: {
    display: "flex",
    flexWrap: "wrap",
    gap: 4,
    alignItems: "center",
    position: "relative" as const,
  },
  btnCloseSelection: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 26,
    height: 26,
    padding: 0,
    background: "rgba(127,29,29,0.28)",
    color: "#F87171",
    border: "1px solid rgba(248,113,113,0.38)",
    borderRadius: 6,
    cursor: "pointer",
  },
  btnIcon: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 26,
    height: 26,
    padding: 0,
    background: "var(--dock-surface-alt, var(--surface-raised))",
    color: "var(--dock-text, var(--text-primary))",
    border: "1px solid var(--dock-border, var(--border))",
    borderRadius: 6,
    cursor: "pointer",
  },
  selectionOverflowMenu: {
    position: "absolute" as const,
    top: "calc(100% + 4px)",
    right: 0,
    minWidth: 154,
    display: "flex",
    flexDirection: "column" as const,
    padding: "4px 0",
    background: "var(--surface)",
    border: "1px solid var(--dock-border, var(--border))",
    borderRadius: 8,
    boxShadow: "0 10px 15px -3px rgba(0,0,0,0.5)",
    zIndex: 110,
  },
  btnAction: {
    display: "flex",
    alignItems: "center",
    gap: 4,
    background: "var(--dock-surface-alt, var(--surface-raised))",
    color: "var(--dock-text, var(--text-primary))",
    border: "1px solid var(--dock-border, var(--border))",
    padding: "5px 8px",
    borderRadius: 6,
    fontSize: 11,
    fontWeight: 500,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  btnPrimary: {
    display: "flex",
    alignItems: "center",
    gap: 4,
    background: "var(--dock-accent, var(--primary))",
    color: "#fff",
    border: "none",
    padding: "5px 9px",
    borderRadius: 6,
    fontSize: 11,
    fontWeight: 500,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  // ── Context menu ──
  contextMenu: {
    position: "fixed" as const,
    background: "var(--surface)",
    border: "1px solid var(--dock-border, var(--border))",
    borderRadius: 8,
    padding: "4px 0",
    boxShadow: "0 10px 15px -3px rgba(0,0,0,0.5)",
    zIndex: 100,
    minWidth: 140,
    display: "flex",
    flexDirection: "column" as const,
  },
  contextMenuItem: {
    padding: "6px 12px",
    fontSize: 12,
    color: "var(--dock-text-secondary, var(--text-secondary))",
    background: "none",
    border: "none",
    textAlign: "left" as const,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  contextMenuItemDisabled: {
    opacity: 0.45,
    cursor: "not-allowed",
  },

  // ── Edit modal ──
  modalButtonDisabled: {
    opacity: 0.45,
    cursor: "not-allowed",
  },
  editModalOverlay: {
    position: "fixed" as const,
    inset: 0,
    background: "rgba(0,0,0,0.6)",
    zIndex: 200,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  editModalContent: {
    background: "var(--surface)",
    border: "1px solid var(--dock-border, var(--border))",
    borderRadius: 12,
    width: "90%",
    maxWidth: 500,
    boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)",
    margin: "0 12px",
    overflow: "hidden",
  },
  editModalHeader: {
    padding: "14px 16px",
    borderBottom: "1px solid var(--dock-border, var(--border))",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  editModalTitle: {
    color: "var(--dock-text, var(--text-primary))",
    fontSize: 14,
    fontWeight: 600,
    display: "flex",
    alignItems: "center",
    gap: 6,
    margin: 0,
  },
  editModalClose: {
    background: "none",
    border: "none",
    color: "var(--dock-text-muted, var(--text-muted))",
    fontSize: 18,
    cursor: "pointer",
    padding: "2px 6px",
    borderRadius: 4,
  },
  editModalBody: {
    padding: "14px 16px",
  },
  editModalLabel: {
    display: "block",
    fontSize: 11,
    fontWeight: 500,
    color: "var(--dock-text-muted, var(--text-muted))",
    marginBottom: 6,
  },
  editModalTextarea: {
    width: "100%",
    background: "var(--dock-input-bg, var(--input-bg))",
    border: "1px solid var(--dock-border, var(--border))",
    borderRadius: 8,
    color: "var(--dock-text-secondary, var(--text-secondary))",
    padding: "10px 12px",
    fontFamily: "inherit",
    fontSize: 13,
    lineHeight: "1.5",
    resize: "vertical" as const,
    outline: "none",
    boxSizing: "border-box" as const,
  },
  editModalFooter: {
    padding: "12px 16px",
    borderTop: "1px solid var(--dock-border, var(--border))",
    background: "var(--dock-surface-alt, var(--surface-raised))",
    display: "flex",
    justifyContent: "flex-end",
    gap: 8,
  },
  btnSecondary: {
    background: "transparent",
    border: "1px solid var(--border-strong)",
    color: "var(--dock-text-secondary, var(--text-secondary))",
    padding: "6px 12px",
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 500,
    cursor: "pointer",
  },

  // ── Transcript toast ──
  transcriptToast: {
    position: "fixed" as const,
    top: 60,
    left: "50%",
    transform: "translateX(-50%)",
    background: "var(--dock-surface-alt, var(--surface-raised))",
    border: "1px solid var(--border-strong)",
    color: "var(--dock-text, var(--text-primary))",
    padding: "6px 14px",
    borderRadius: 9999,
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: 12,
    fontWeight: 500,
    boxShadow: "0 10px 15px -3px rgba(0,0,0,0.5)",
    zIndex: 50,
    pointerEvents: "none" as const,
  },

  // ── History ──
  historySectionFull: {
    flex: 1,
    overflowY: "auto",
    padding: "4px 12px 8px",
    display: "flex",
    flexDirection: "column",
    gap: 2,
  },
  historyItem: {
    fontSize: 11,
    padding: "6px 8px",
    color: "var(--dock-text-dim, var(--text-muted))",
    borderRadius: 6,
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  historyItemClickable: {
    fontSize: 11,
    padding: "6px 8px",
    color: "var(--dock-text, var(--text-primary))",
    borderRadius: 6,
    display: "flex",
    alignItems: "center",
    gap: 6,
    cursor: "pointer",
    background: "rgba(59,130,246,0.06)",
    border: "1px solid rgba(59,130,246,0.15)",
    transition: "all 0.15s",
  },

  // ── Toasts ──
  toast: {
    position: "fixed" as const,
    bottom: 60,
    left: "50%",
    transform: "translateX(-50%)",
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "6px 14px",
    borderRadius: 8,
    background: "#166534",
    color: "#BBF7D0",
    fontSize: 12,
    fontWeight: 600,
    zIndex: 1000,
    pointerEvents: "none" as const,
  },
  toastError: {
    position: "fixed" as const,
    bottom: 60,
    left: "50%",
    transform: "translateX(-50%)",
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "6px 14px",
    borderRadius: 8,
    background: "#991B1B",
    color: "#FCA5A5",
    fontSize: 12,
    fontWeight: 600,
    zIndex: 1000,
    pointerEvents: "none" as const,
  },

  // ── Matching indicator ──
  matchingBar: {
    padding: "4px 12px",
    borderTop: "1px solid var(--dock-border, var(--border))",
    background: "rgba(59,130,246,0.06)",
  },
  matchingText: {
    fontSize: 10,
    color: "var(--accent-blue)",
    fontWeight: 600,
  },

  // ── Edit modal ghost button ──
  modalBtnGhost: {
    padding: "5px 12px",
    fontSize: 12,
    fontWeight: 600,
    borderRadius: 6,
    border: "1px solid var(--dock-border, var(--border))",
    background: "transparent",
    color: "var(--dock-text-dim, var(--text-muted))",
    cursor: "pointer",
  },

  // ── Settings side panel ──
  settingsOverlay: {
    position: "fixed" as const,
    inset: 0,
    background: "rgba(0,0,0,0.4)",
    zIndex: 900,
  },
  settingsPanel: {
    position: "fixed" as const,
    top: 0,
    right: 0,
    bottom: 0,
    width: "85%",
    maxWidth: 300,
    background: "var(--dock-bg, var(--bg))",
    borderLeft: "1px solid var(--dock-border, var(--border))",
    display: "flex",
    flexDirection: "column",
    zIndex: 901,
    overflow: "hidden",
  },
  settingsHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 14px",
    borderBottom: "1px solid var(--dock-border, var(--border))",
    flexShrink: 0,
  },
  settingsTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: "var(--dock-text, var(--text-primary))",
  },
  settingsClose: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 26,
    height: 26,
    borderRadius: 6,
    border: "none",
    background: "var(--dock-surface-alt, var(--surface-raised))",
    color: "var(--dock-text-dim, var(--text-muted))",
    cursor: "pointer",
  },
  settingsBody: {
    flex: 1,
    overflowY: "auto",
    padding: "8px 14px 20px",
  },
  settingsGroup: {
    marginBottom: 16,
  },
  settingsGroupLabel: {
    fontSize: 9,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "var(--dock-text-dim, var(--text-muted))",
    marginBottom: 6,
  },
  settingRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "4px 0",
  },
  settingLabel: {
    fontSize: 11,
    color: "var(--dock-text, var(--text-primary))",
  },
  settingHint: {
    fontSize: 10,
    color: "var(--dock-text-dim, var(--text-muted))",
    marginTop: 6,
    marginBottom: 6,
    display: "block",
    lineHeight: 1.35,
  },
  settingError: {
    display: "block",
    marginTop: 6,
    color: "#EF4444",
    fontSize: 10,
    lineHeight: 1.35,
  },
  settingCheckbox: {
    width: 14,
    height: 14,
    accentColor: "#3B82F6",
  },
  settingSelect: {
    fontSize: 11,
    padding: "3px 6px",
    borderRadius: 5,
    border: "1px solid var(--dock-border, var(--border))",
    background: "var(--dock-surface-alt, var(--surface-raised))",
    color: "var(--dock-text, var(--text-primary))",
    outline: "none",
  },
  settingSelectFull: {
    width: "100%",
    minHeight: 30,
    marginBottom: 8,
  },
  settingGhostButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 24,
    padding: "0 8px",
    borderRadius: 5,
    border: "1px solid rgba(148,163,184,0.24)",
    background: "rgba(15,23,42,0.35)",
    color: "var(--dock-text-dim, var(--text-muted))",
    fontSize: 10,
    fontWeight: 700,
    cursor: "pointer",
  },
  presentationMicButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    width: "100%",
    minHeight: 32,
    marginBottom: 8,
    borderRadius: 6,
    border: "1px solid rgba(29,78,216,0.55)",
    background: "#1D4ED8",
    color: "#F8FAFC",
    fontSize: 11,
    fontWeight: 800,
    cursor: "pointer",
  },
  presentationMicButtonActive: {
    borderColor: "rgba(239,68,68,0.7)",
    background: "#991B1B",
  },
  settingNumber: {
    width: 50,
    fontSize: 11,
    padding: "3px 6px",
    borderRadius: 5,
    border: "1px solid var(--dock-border, var(--border))",
    background: "var(--dock-surface-alt, var(--surface-raised))",
    color: "var(--dock-text, var(--text-primary))",
    outline: "none",
    textAlign: "center",
  },
  settingUnit: {
    fontSize: 10,
    color: "var(--dock-text-dim, var(--text-muted))",
    marginLeft: 4,
  },
  startBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    padding: "6px 14px",
    fontSize: 12,
    fontWeight: 600,
    borderRadius: 8,
    border: "none",
    background: "#166534",
    color: "#BBF7D0",
    cursor: "pointer",
    marginTop: 8,
  },
  stopBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    borderRadius: 6,
    border: "none",
    background: "rgba(239,68,68,0.15)",
    color: "#EF4444",
    cursor: "pointer",
  },
  errorBanner: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "6px 12px",
    background: "rgba(239,68,68,0.08)",
    borderTop: "1px solid rgba(239,68,68,0.15)",
  },

  // ── Live word indicator ──
  transcriptItemLive: {
    borderLeft: "3px solid #3B82F6",
    paddingLeft: 4,
    background: "rgba(59,130,246,0.04)",
    borderRadius: "0 4px 4px 0",
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: "50%",
    background: "#3B82F6",
    flexShrink: 0,
    marginTop: 5,
    animation: "lm-pulse 1.2s ease-in-out infinite",
    boxShadow: "0 0 6px rgba(59,130,246,0.6)",
  },
  transcriptTextLive: {
    color: "var(--dock-text, var(--text-primary))",
    fontWeight: 600,
  },
  liveWord: {
    color: "var(--accent-blue)",
    fontWeight: 700,
    fontSize: 13,
    textShadow: "0 0 12px rgba(59,130,246,0.35)",
  },

  hintBar: {
    flexShrink: 0,
    padding: "4px 12px",
    borderTop: "1px solid var(--dock-border, var(--border))",
    background: "rgba(255,255,255,0.02)",
    textAlign: "center",
  },
  hintText: {
    fontSize: 9,
    color: "var(--dock-text-dim, var(--text-muted))",
    letterSpacing: "0.02em",
  },
};
