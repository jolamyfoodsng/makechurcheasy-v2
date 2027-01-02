/**
 * SpeechToScripturePage.tsx — Verse AI: listen to the message, find the verse, put it on screen.
 *
 * Left: setup and live transcript. Middle: detected verses. Right: preview, with Project and Clear.
 * Listening, billing and saving the transcript all live in lmDockService, so they work the same
 * whether a session is run from here or from the Dock.
 */
import i18n from "../i18n";
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle, CheckCircle, ChevronDown, Clock, FileText, HelpCircle, Info, Lock, Mic, StopCircle, WifiOff, X,
} from "../components/icons/NativeIcons";
import CreditsDisplay from "../components/CreditsDisplay";
import MacSelect from "../components/MacSelect";
import VerseAiOutputCard from "../components/VerseAiOutputCard";
import WatchTutorialButton from "../components/WatchTutorialButton";
import DetectedVerses from "../components/verseAi/DetectedVerses";
import LiveTranscript from "../components/verseAi/LiveTranscript";
import VerseActions from "../components/verseAi/VerseActions";
import {
  AccessDialog, DownloadDialog, OutputGuideDialog, StartProblemDialog, StopDialog, type AccessDenial,
} from "../components/verseAi/VerseAiDialogs";
import VerseAiDiagnostics from "../components/verseAi/VerseAiDiagnostics";
import VersePreview from "../components/verseAi/VersePreview";
import { useVerseAiOutput } from "../components/verseAi/useVerseAiOutput";
import { canSendAutomatically, useVerseSelection, verseKey } from "../components/verseAi/verseSelection";
import { useAuth } from "../contexts/AuthContext";
import { getAdminSpeechLanguage, getSpeechLanguage, setSpeechLanguage, type SpeechLanguage } from "../services/speechLanguage";
import { getSettings as getMvSettings, updateSettings as updateMvSettings } from "../multiview/mvStore";
import { track } from "../services/analytics";
import { isConfirmedAppClose } from "../services/appCloseGuard";
import {
  APP_VERSION,
  clearDeviceSecretForRecovery,
  getDeviceId,
  getDeviceSecret,
  refreshAccountBootstrapFromServer,
} from "../services/authService";
import { getCreditsBalance, onCreditChange, syncCreditsWithBackend } from "../services/credits";
import { getDesktopConfig } from "../services/desktopConfig";
import { checkEntitlementSync } from "../services/entitlementClient";
import { getEffectivePlan } from "../services/licenseService";
import { lmDockService, vaiDiag, type LmDockSnapshot } from "../services/lmDockService";
import { loadLmSettings } from "../services/lmSettings";
import { readNativeDockSetting, writeNativeDockSetting } from "../services/localDockSettings";
import { obsService } from "../services/obsService";
import { useDockBaseUrl } from "../services/overlayUrl";
import { resolveScriptureProjection } from "../services/scriptureProjection";
import { openExternalUrl } from "../services/subscriptionNavigation";
import { trackVoiceSessionCompleted, trackVoiceSessionStarted } from "../services/tracking";
import { transcriptionMeter } from "../services/transcriptionMeter";
import { getUserScopedKey } from "../services/userScopedStorage";
import type { VoiceBibleCandidate } from "../services/voiceBibleTypes";
import "./SpeechToScripturePage.css";

const API_BASE =
  import.meta.env.VITE_AUTH_API_URL ||
  "https://api.makechurcheazy.com";
const PREFERRED_MIC_STORAGE_KEY = "ocs-speech-to-scripture-mic-id";
const FREE_SPEECH_TO_SCRIPTURE_MINUTES = 15;
const FREE_SPEECH_TO_SCRIPTURE_SUNDAY_MINUTES = 20;

// ── Connectivity hook ──
function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}

// ── Helpers ──
function formatTimer(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function secondsSince(startedAt: number | undefined): number {
  return startedAt ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0;
}

/** Ticks on its own, so the page is not redrawn every second of a service. */
const SessionTimer = memo(function SessionTimer({ startedAt }: { startedAt?: number }) {
  const [seconds, setSeconds] = useState(() => secondsSince(startedAt));
  useEffect(() => {
    if (!startedAt) return;
    const tick = () => setSeconds(secondsSince(startedAt));
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [startedAt]);
  return <span className="vai-timer">{formatTimer(startedAt ? seconds : 0)}</span>;
});

/** Follows the level on its own, for the same reason. */
const MicLevelMeter = memo(function MicLevelMeter({ active }: { active: boolean }) {
  const [level, setLevel] = useState(0);
  useEffect(() => (active ? lmDockService.subscribeLevel(setLevel) : undefined), [active]);
  const percent = active ? Math.min(100, Math.round(level * 100)) : 0;
  const tone = percent > 80 ? "var(--error)" : percent > 50 ? "var(--warning)" : "var(--success)";
  return <div className="vai-meter" aria-hidden="true"><i style={{ transform: `scaleX(${percent / 100})`, background: tone }} /></div>;
});

function srtTime(seconds: number): string {
  const ms = Math.floor((seconds % 1) * 1000);
  const total = Math.floor(seconds);
  const parts = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60].map((part) => String(part).padStart(2, "0"));
  return `${parts.join(":")},${String(ms).padStart(3, "0")}`;
}

function buildSrt(lines: Array<{ text: string; time: number }>): string {
  return lines.map((line, index) => {
    const natural = line.time + Math.max(line.text.split(/\s+/).length * 0.4, 1.5);
    const next = lines[index + 1]?.time;
    const end = next !== undefined && next > line.time ? Math.min(natural, next) : natural;
    return `${index + 1}\n${srtTime(line.time)} --> ${srtTime(end)}\n${line.text}\n`;
  }).join("\n");
}

function loadPreferredMicId(): string {
  const nativeMic = readNativeDockSetting<string>(PREFERRED_MIC_STORAGE_KEY);
  if (nativeMic?.trim()) return nativeMic.trim();
  if (typeof localStorage === "undefined") return "";
  try {
    return localStorage.getItem(getUserScopedKey(PREFERRED_MIC_STORAGE_KEY))?.trim() ?? "";
  } catch {
    return "";
  }
}

function savePreferredMicId(micId: string): void {
  writeNativeDockSetting(PREFERRED_MIC_STORAGE_KEY, micId.trim());
  if (typeof localStorage === "undefined") return;
  try {
    const key = getUserScopedKey(PREFERRED_MIC_STORAGE_KEY);
    const trimmed = micId.trim();
    if (trimmed) localStorage.setItem(key, trimmed);
    else localStorage.removeItem(key);
  } catch {
    // Ignore storage failures in restricted browser contexts.
  }
}

export async function copyToClipboardRobust(text: string): Promise<boolean> {
  if (!text) return false;

  // 1. Native Tauri clipboard command (runs pbcopy on macOS, clip on Windows)
  try {
    const isTauri =
      typeof window !== "undefined" &&
      ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);
    if (isTauri) {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("copy_to_clipboard", { text });
      return true;
    }
  } catch (err) {
    console.warn("[Clipboard] Tauri native copy failed:", err);
  }

  // 2. Modern Clipboard API
  try {
    if (typeof navigator !== "undefined" && navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) {
    console.warn("[Clipboard] navigator.clipboard.writeText failed:", err);
  }

  // 3. Fallback textarea execCommand (in-viewport positioning and selectable for WebKit)
  try {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.top = "0";
    textArea.style.left = "0";
    textArea.style.width = "2em";
    textArea.style.height = "2em";
    textArea.style.padding = "0";
    textArea.style.border = "none";
    textArea.style.outline = "none";
    textArea.style.boxShadow = "none";
    textArea.style.background = "transparent";
    textArea.style.opacity = "0.01";
    textArea.setAttribute("aria-hidden", "true");
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    textArea.setSelectionRange(0, text.length);
    const successful = document.execCommand("copy");
    document.body.removeChild(textArea);
    if (successful) return true;
  } catch (err) {
    console.warn("[Clipboard] execCommand fallback failed:", err);
  }

  return false;
}

/** An embed link (youtube.com/embed/ID) does not play in a browser; open the normal watch page instead. */
function toYouTubeWatchUrl(url: string): string {
  const match = /youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{6,20})/.exec(url);
  return match ? `https://www.youtube.com/watch?v=${match[1]}` : url;
}

export default function SpeechToScripturePage() {
  const { t: tr } = useTranslation();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, logout, isAdmin } = useAuth();
  const effectivePlan = getEffectivePlan(user);

  // The root app keeps the speech service demand-loaded. Initialize it here
  // when this route is explicitly opened so direct page controls and Dock
  // commands share the same managed service instance.
  useEffect(() => {
    lmDockService.init();
  }, []);

  // ── Access: plan and credits ──
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [sessionLimitSeconds, setSessionLimitSeconds] = useState<number | null>(null);
  const [accessDenied, setAccessDenied] = useState<AccessDenial | null>(null);

  // Local development runs Verse AI without the plan gate, the credit check or
  // any charge, so a developer can work on it without buying credits. Only the
  // dev build: a release build must gate and charge every church.
  const isLocalDevBuild = Boolean((import.meta as any).env?.DEV);
  const entitlement = checkEntitlementSync("speechToScripture", effectivePlan);
  const planLocked = !isAdmin && !isLocalDevBuild && !entitlement.allowed;
  const requiredPlan = entitlement.requiredPlan;
  const showPlanLock = useCallback(
    () => setAccessDenied({ reason: "feature_not_available", requiredPlan }),
    [requiredPlan],
  );
  useEffect(() => {
    if (planLocked) showPlanLock();
  }, [planLocked, showPlanLock]);

  const [creditBalance, setCreditBalance] = useState(() => getCreditsBalance());
  const [isUnlimited, setIsUnlimited] = useState(false);
  const hasUnlimitedPlan = effectivePlan === "ambassador" || effectivePlan === "unlimited";
  useEffect(() => {
    if (hasUnlimitedPlan || isLocalDevBuild) return;
    void syncCreditsWithBackend().then((bal) => {
      setIsUnlimited(bal === -1);
      if (bal !== null && bal >= 0) setCreditBalance(bal);
    });
    return onCreditChange((bal) => setCreditBalance(bal));
  }, [isLocalDevBuild, hasUnlimitedPlan]);
  const hasCredits = isAdmin || hasUnlimitedPlan || isUnlimited || isLocalDevBuild || creditBalance > 0;

  // ── The listening session ──
  const [snapshot, setSnapshot] = useState<LmDockSnapshot>(lmDockService.getSnapshot());
  useEffect(() => lmDockService.subscribe(setSnapshot), []);
  const reconnecting = Boolean(snapshot.reconnecting);
  const isListening = snapshot.status === "listening";
  const isConnecting = !reconnecting && (snapshot.status === "requesting-mic" || snapshot.status === "connecting");
  const inSession = isListening || reconnecting;
  const startProblem = snapshot.status === "error" && !reconnecting;

  const [obsConnected, setObsConnected] = useState(obsService.status === "connected");
  useEffect(() => obsService.onStatusChange((status) => setObsConnected(status === "connected")), []);
  const isOnline = useOnlineStatus();

  // ── Microphones ──
  const [mics, setMics] = useState<Array<{ id: string; label: string }>>([]);
  const [micsLoaded, setMicsLoaded] = useState(false);
  const [micLoading, setMicLoading] = useState(false);
  const [selectedMic, setSelectedMic] = useState(() => loadPreferredMicId());
  const micRowRef = useRef<HTMLDivElement>(null);

  const selectMic = useCallback((micId: string) => {
    setSelectedMic(micId);
    savePreferredMicId(micId);
  }, []);

  const enumerateMics = useCallback(async () => {
    setMicLoading(true);
    try {
      const devices = await lmDockService.getMics();
      setMics(devices);
      if (devices.length > 0 && !devices.some((device) => device.id === selectedMic)) {
        const saved = loadPreferredMicId();
        selectMic(devices.some((device) => device.id === saved) ? saved : devices[0].id);
      }
    } catch (err) {
      console.warn("[SpeechToScripture] Failed to enumerate mics:", err);
    } finally {
      setMicsLoaded(true);
      setMicLoading(false);
    }
  }, [selectMic, selectedMic]);

  useEffect(() => {
    void enumerateMics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const noMic = micsLoaded && !micLoading && mics.length === 0;
  useEffect(() => {
    if (!noMic) return;
    // Back from plugging one in, or from allowing it in the system settings.
    const again = () => void enumerateMics();
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
  }, [enumerateMics, noMic]);

  const [inputGain, setInputGain] = useState(() => Number(getMvSettings().inputGain ?? 100));
  const handleGainChange = useCallback((newGain: number) => {
    const clamped = Math.max(50, Math.min(400, newGain));
    setInputGain(clamped);
    updateMvSettings({ inputGain: clamped });
    void lmDockService.setInputGain(clamped);
  }, []);

  const [chosenLanguage, setSpeechLanguageState] = useState<SpeechLanguage>(getSpeechLanguage);
  /** Set for every church by the admin: nothing to choose here. */
  const adminLanguage = getAdminSpeechLanguage();
  const speechLanguage = adminLanguage ?? chosenLanguage;
  const handleLanguageChange = useCallback((language: SpeechLanguage) => {
    setSpeechLanguageState(language);
    setSpeechLanguage(language);
    track("sts_language_changed", { language });
  }, []);

  // ── Start / Stop ──
  const [showStopConfirm, setShowStopConfirm] = useState(false);

  const handleStart = useCallback(async () => {
    // Disable button and show checking state
    setCheckingAccess(true);
    setAccessDenied(null);
    setSessionLimitSeconds(null);

    try {
      if (isLocalDevBuild) {
        console.log("[SpeechToScripture] 🚀 Dev build — starting lmDockService directly");
        setSessionLimitSeconds(null);
        track("sts_listening_started", { mic: selectedMic || "default" });
        trackVoiceSessionStarted();
        await lmDockService.startListening(selectedMic || undefined);
        return;
      }

      const deviceId = getDeviceId();
      console.log("[SpeechToScripture] 🎤 handleStart called, deviceId:", deviceId);
      const requestAccess = async () => {
        const res = await fetch(
          `${API_BASE}/api/device/speech-to-scripture/check-access?deviceId=${encodeURIComponent(deviceId || "")}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-App-Version": APP_VERSION,
              "X-Device-Secret": getDeviceSecret() || "",
            },
          }
        );
        const data = await res.json().catch(() => ({ allowed: false, reason: "server_error" }));
        return { res, data };
      };

      let { data } = await requestAccess();
      console.log("[SpeechToScripture] 📋 Access check response:", JSON.stringify(data));

      // If device not found, try refreshing bootstrap (may re-register device) and retry once
      if (!data.allowed && data.reason === "device_not_found") {
        console.warn("[SpeechToScripture] Device not found, refreshing bootstrap...");
        const refreshResult = await refreshAccountBootstrapFromServer();
        if (refreshResult.status === "ok") {
          ({ data } = await requestAccess());
        } else {
          console.warn("[SpeechToScripture] Bootstrap refresh failed:", refreshResult.status);
        }
      }

      // If still not found, retry without device secret (legacy recovery path:
      // the API allows devices without a stored secret through)
      if (!data.allowed && data.reason === "device_not_found") {
        console.warn("[SpeechToScripture] Still not found, retrying without device secret...");
        await clearDeviceSecretForRecovery();
        ({ data } = await requestAccess());
      }

      if (!data.allowed) {
        console.warn("[SpeechToScripture] ❌ Access DENIED:", data.reason, "requiredPlan:", data.requiredPlan);
        setAccessDenied({
          reason: data.reason,
          requiredPlan: data.requiredPlan,
          message: typeof data.message === "string" ? data.message : undefined,
          paidDailyLimitMinutes:
            data.reason === "daily_speech_limit" && data.weeklyLimitMinutes == null && typeof data.dailyLimitMinutes === "number"
              ? data.dailyLimitMinutes
              : undefined,
        });
        return;
      }

      // Backend approved — start listening
      console.log("[SpeechToScripture] ✅ Access ALLOWED — calling lmDockService.startListening()");
      setSessionLimitSeconds(typeof data.dailyRemainingSeconds === "number" ? data.dailyRemainingSeconds : null);
      track("sts_listening_started", { mic: selectedMic || "default" });
      trackVoiceSessionStarted();
      await lmDockService.startListening(selectedMic || undefined);
    } catch (err) {
      console.warn("[SpeechToScripture] ❌ Access check FAILED (network/error):", err);
      const isNetworkError = err instanceof TypeError && /fetch|network/i.test(err.message);
      setAccessDenied({ reason: isNetworkError ? "internet_verification_required" : "server_error" });
    } finally {
      setCheckingAccess(false);
    }
  }, [isLocalDevBuild, selectedMic]);


  // Charging and saving the transcript are lmDockService's: they run inside
  // stopListening, so they happen for a session stopped from anywhere.
  const stopSession = useCallback(() => {
    const seconds = secondsSince(lmDockService.getSnapshot().startedAt);
    track("sts_listening_stopped", { durationSec: seconds });
    trackVoiceSessionCompleted(seconds);
    lmDockService.stopListening();
    setShowStopConfirm(false);
  }, []);

  const startOrExplain = useCallback(() => {
    if (planLocked) showPlanLock();
    else void handleStart();
  }, [handleStart, planLocked, showPlanLock]);

  useEffect(() => {
    if (!inSession) setShowStopConfirm(false);
  }, [inSession]);

  // ── Guard: warn before closing app while transcribing ──
  useEffect(() => {
    if (!inSession) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (isConfirmedAppClose()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [inSession]);

  // ── Daily allowance ──
  const startedAt = snapshot.startedAt;
  useEffect(() => {
    if (!inSession || !startedAt || !sessionLimitSeconds || sessionLimitSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      vaiDiag("page stop: session limit reached", { sessionLimitSeconds });
      setAccessDenied({ reason: "daily_speech_limit" });
      stopSession();
    }, Math.max(0, startedAt + sessionLimitSeconds * 1000 - Date.now()));
    return () => window.clearTimeout(timer);
  }, [inSession, sessionLimitSeconds, startedAt, stopSession]);

  // This page only reacts when the meter reports the church has run out.
  useEffect(() => transcriptionMeter.onExhausted(() => {
    vaiDiag("page notice: credits exhausted");
    setAccessDenied({ reason: "insufficient_credits" });
  }), []);

  // ── Which verse is showing ──
  const output = useVerseAiOutput();
  const selection = useVerseSelection(snapshot);
  const { shown, pick, waiting, choose, release, markSent, latestKey } = selection;
  const outputRunning = output.status.running;
  const canProject = output.supported && outputRunning && !planLocked;
  const { project } = output;

  const handleProject = useCallback(async (verse: VoiceBibleCandidate) => {
    if (canProject && await project(verse)) markSent();
  }, [canProject, markSent, project]);

  // Automatic sending: only what is newly heard while it is on, never what was already listed.
  const auto = output.screen.auto;
  const lastAutoKey = useRef(latestKey);
  useEffect(() => {
    if (latestKey === lastAutoKey.current) return;
    lastAutoKey.current = latestKey;
    const latest = snapshot.latestMatch;
    if (auto && canProject && latest && canSendAutomatically(latest, snapshot.queue)) void project(latest);
  }, [auto, canProject, latestKey, project, snapshot.latestMatch, snapshot.queue]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey) || event.repeat || !shown) return;
      if (document.querySelector('.mce-modal-backdrop[aria-modal="true"]')) return;
      event.preventDefault();
      void handleProject(shown);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleProject, shown]);

  const removeVerse = useCallback((verse: VoiceBibleCandidate) => {
    if (pick && verseKey(pick.verse) === verseKey(verse)) release();
    lmDockService.dismissCandidate(verse);
  }, [pick, release]);

  const [copiedVerse, setCopiedVerse] = useState<"verse" | "reference" | null>(null);
  const flashCopied = (what: "verse" | "reference") => {
    setCopiedVerse(what);
    window.setTimeout(() => setCopiedVerse(null), 2000);
  };
  const copyVerse = async () => {
    if (!shown) return;
    const full = await resolveScriptureProjection(shown).catch(() => shown);
    if (await copyToClipboardRobust(`${full.label} (${full.translation || "KJV"})\n${full.snippet}`.trim())) flashCopied("verse");
  };
  const copyReference = async () => {
    if (shown && await copyToClipboardRobust(shown.label)) flashCopied("reference");
  };

  // ── Setup: open until the service starts, then out of the way ──
  const [setupOpen, setSetupOpen] = useState(!inSession);
  useEffect(() => { setSetupOpen(!inSession); }, [inSession]);
  const openSetup = (focus: () => HTMLElement | null | undefined) => {
    setSetupOpen(true);
    window.setTimeout(() => {
      const target = focus();
      target?.scrollIntoView({ block: "center" });
      target?.focus();
    }, 0);
  };

  // ── Guide ──
  const [showGuide, setShowGuide] = useState(false);
  const [tutorialVideoUrl, setTutorialVideoUrl] = useState("");
  const [copiedDockLink, setCopiedDockLink] = useState(false);
  const dockUrl = `${useDockBaseUrl()}/lm-dock`;
  useEffect(() => {
    getDesktopConfig().then((cfg) => setTutorialVideoUrl(cfg.obs?.tutorialVideoUrl ?? "")).catch(() => undefined);
  }, []);

  // ── Copy / download the transcript ──
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.isError ? 8000 : 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const copyTranscript = useCallback(
    () => copyToClipboardRobust(lmDockService.getSessionLines().map((line) => line.text).join("\n")),
    [],
  );

  const downloadTranscript = async (format: "txt" | "srt") => {
    const lines = lmDockService.getSessionLines();
    if (lines.length === 0) return;
    setDownloading(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    try {
      const content = format === "srt" ? buildSrt(lines) : lines.map((line) => line.text).join("\n");
      const url = URL.createObjectURL(new Blob([content], { type: format === "srt" ? "application/x-subrip" : "text/plain" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `transcript-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.${format}`;
      link.click();
      URL.revokeObjectURL(url);
      setDownloadOpen(false);
      setToast({ message: t("verseAi.transcriptDownloaded", { ext: format.toUpperCase() }), isError: false });
    } catch {
      setToast({ message: t("verseAi.downloadFailed"), isError: true });
    } finally {
      setDownloading(false);
    }
  };

  // ── Notices that go away by themselves ──
  const { inactivityNotice, savedTranscript, translationNotice } = snapshot;
  useEffect(() => {
    if (!inactivityNotice) return;
    const timer = window.setTimeout(() => lmDockService.clearInactivityNotice(), 12_000);
    return () => window.clearTimeout(timer);
  }, [inactivityNotice]);
  useEffect(() => {
    if (!savedTranscript) return;
    const timer = window.setTimeout(() => lmDockService.clearSavedTranscript(), 12_000);
    return () => window.clearTimeout(timer);
  }, [savedTranscript]);

  // ── What to say out loud to a screen reader ──
  const listeningText = reconnecting
    ? i18n.t("ui.reconnectingYourVersesAreKept")
    : isListening ? t("verseAi.listening") : isConnecting ? t("verseAi.connecting") : i18n.t("ui.notListening");
  const latestLabel = snapshot.latestMatch?.label;

  const outputText = outputRunning ? i18n.t("ui.outputOn") : obsConnected ? i18n.t("ui.obsConnectedThroughTheDock") : i18n.t("ui.outputNotConnected");
  const micLabel = mics.find((mic) => mic.id === selectedMic)?.label ?? t("verseAi.noMicrophone");
  const startBlocked = !planLocked && !hasCredits ? t("verseAi.noCredits") : noMic ? i18n.t("ui.connectAMicrophoneFirst") : "";
  const verseOnOutput = outputRunning ? verseKey(output.screen.verse) : "";
  const freeAllowance = i18n.t("ui.freeAccountsCanUseVerseAiFor", { FREE_SPEECH_TO_SCRIPTURE_MINUTES, FREE_SPEECH_TO_SCRIPTURE_SUNDAY_MINUTES });

  const startButton = (
    <button type="button" className="app-btn app-btn--primary vai-start" onClick={startOrExplain} disabled={checkingAccess || Boolean(startBlocked)} title={startBlocked || undefined}>
      {checkingAccess ? <span className="vai-spinner" /> : startBlocked === t("verseAi.noCredits") ? <Lock size={16} /> : <Mic size={16} />}
      {checkingAccess ? t("verseAi.checkingAccess") : startBlocked === t("verseAi.noCredits") ? startBlocked : t("verseAi.startListening")}
    </button>
  );

  return (
    <div className="vai-root">
      <header className="vai-header">
        <div className="vai-header__title">
          <h1>{tr("ui.verseAi")}</h1>
          <p>{t("verseAi.headerDesc", "Finds the verse as it is spoken, for OBS and vMix")}</p>
        </div>
        <div className="vai-header__actions">
          <WatchTutorialButton page="verse-ai" size="compact" />
          <button type="button" className="app-btn" onClick={() => setShowGuide(true)}><HelpCircle size={14} /> <span>{tr("ui.showOnScreen")}</span></button>
          <button type="button" className="app-btn" onClick={() => navigate("/transcripts")}><FileText size={14} /> <span>{tr("ui.transcripts")}</span></button>
          <CreditsDisplay userId={user?.id} />
          {inSession ? (
            <button type="button" className="app-btn vai-stop" onClick={() => setShowStopConfirm(true)}><StopCircle size={16} /> {t("verseAi.stopListening")}</button>
          ) : isConnecting ? (
            <button type="button" className="app-btn" onClick={() => lmDockService.stopListening()}><span className="vai-spinner" /> {t("verseAi.cancel")}</button>
          ) : startButton}
        </div>
      </header>

      <div className="vai-status">
        <span className={`vai-pill${isListening ? " is-on" : reconnecting ? " is-warn" : ""}`}>
          {reconnecting || isConnecting ? <span className="vai-spinner" /> : <i className="vai-dot" aria-hidden="true" />}
          {listeningText}
          {inSession && <SessionTimer startedAt={startedAt} />}
        </span>
        <span className={`vai-pill${outputRunning || obsConnected ? " is-on" : ""}`}><i className="vai-dot" aria-hidden="true" />{outputText}</span>
        {auto && <span className="vai-pill is-auto">{tr("ui.sendingAutomatically")}</span>}
        {effectivePlan === "free" && <span className="vai-status__note">{tr("ui.freePlan4")} {FREE_SPEECH_TO_SCRIPTURE_MINUTES} {tr("ui.minutesADay")} {FREE_SPEECH_TO_SCRIPTURE_SUNDAY_MINUTES} {tr("ui.onSundays")}</span>}
      </div>
      <div className="vai-sr" role="status" aria-live="polite">{listeningText}</div>
      <div className="vai-sr" role="status" aria-live="polite">{latestLabel ? tr("ui.heard", { latestLabel }) : ""}</div>
      <div className="vai-sr" role="status" aria-live="polite">{verseOnOutput ? tr("ui.isOnTheOutput", { label: output.screen.verse?.label }) : ""}</div>

      {!isOnline && (
        <div className="app-banner app-banner--warning vai-banner" role="alert">
          <div className="app-banner__content">
            <WifiOff size={16} />
            <span>{inSession ? tr("ui.noInternetVerseAiWillCarryOn") : t("verseAi.offlineDesc")}</span>
          </div>
        </div>
      )}

      <VerseAiDiagnostics obsConnected={obsConnected} />

      <div className={`vai-main${inSession ? " is-listening" : ""}`}>
        <div className="vai-scroll">
          <div className="vai-left">
            <section className="vai-panel vai-setup" aria-label={tr("ui.setup")}>
              <button type="button" className="vai-setup__head" aria-expanded={setupOpen} onClick={() => setSetupOpen((open) => !open)}>
                <Mic size={16} aria-hidden="true" />
                <span className="vai-setup__summary">{setupOpen ? tr("ui.setup") : micLabel}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
              <MicLevelMeter active={isListening} />
              {setupOpen && (
                <div className="vai-setup__body">
                  <div ref={micRowRef}>
                    <MacSelect
                      options={mics.map((mic) => ({ value: mic.id, label: mic.label }))}
                      value={selectedMic}
                      onChange={(micId) => {
                        track("sts_mic_changed", { mic: micId });
                        selectMic(micId);
                      }}
                      onReload={() => void enumerateMics()}
                      ariaLabel={t("verseAi.selectMicrophone")}
                      quickStartLabel={t("verseAi.quickStart")}
                      allDevicesLabel={t("verseAi.allDevices")}
                      reloadLabel={t("verseAi.reloadDevices")}
                      loadingLabel={t("verseAi.loadingMics")}
                      placeholder={t("verseAi.noMicrophone")}
                      emptyLabel={t("verseAi.noMicrophonesFound")}
                      loading={micLoading}
                      disabled={inSession || isConnecting}
                    />
                  </div>
                  {noMic && (
                    <div className="vai-held">
                      <span>{tr("ui.noMicrophoneFoundConnectOneThenCheck")}</span>
                      <button type="button" className="app-btn" onClick={() => void enumerateMics()}>{tr("ui.checkAgain")}</button>
                    </div>
                  )}
                  <label className="vai-gain">
                    <span>{t("verseAi.micSensitivity", "Mic sensitivity")}</span>
                    <input
                      type="range"
                      min="50"
                      max="400"
                      step="25"
                      value={inputGain}
                      onChange={(e) => handleGainChange(Number(e.target.value))}
                      style={{ "--vai-fill": `${((inputGain - 50) / 350) * 100}%` } as CSSProperties}
                    />
                    <output>{inputGain}%</output>
                  </label>
                  {!adminLanguage && <label className="vai-language">
                    <span>{t("verseAi.spokenLanguage", "Spoken language")}</span>
                    <select
                      value={speechLanguage}
                      onChange={(e) => handleLanguageChange(e.target.value as SpeechLanguage)}
                      disabled={inSession || isConnecting}
                      aria-describedby={speechLanguage === "auto" ? "vai-language-hint" : undefined}
                    >
                      <option value="en">{t("verseAi.languageEnglish", "English")}</option>
                      <option value="auto">{t("verseAi.languageEnglishFrench", "English and French")}</option>
                    </select>
                  </label>}
                  {speechLanguage === "auto" && (
                    <p className="vai-language__hint" id="vai-language-hint">
                      {t("verseAi.languageHint", "Say “Jean 3:16” or “John 3:16”. In French, say the reference: verses quoted in French are not found yet.")}
                    </p>
                  )}
                  <VerseAiOutputCard output={output} onShowGuide={() => setShowGuide(true)} />
                </div>
              )}
            </section>
            <LiveTranscript
              entries={snapshot.entries}
              listening={isListening}
              onCopyText={copyToClipboardRobust}
              onCopyAll={copyTranscript}
              onDownload={() => setDownloadOpen(true)}
            />
          </div>

          <DetectedVerses
            verses={selection.list}
            latestKey={latestKey}
            shownKey={verseKey(shown)}
            onScreenKey={verseOnOutput}
            title={t("verseAi.detectedScriptures", "Detected verses")}
            latestLabel={i18n.t("ui.latest")}
            onPick={choose}
            onRemove={removeVerse}
            empty={(
              <>
                <Mic size={26} aria-hidden="true" />
                <h3>{inSession ? tr("ui.listeningForVerses") : tr("ui.readyWhenTheMessageStarts")}</h3>
                <p>{inSession
                  ? tr("ui.sayAReferenceSuchAsJohn3")
                  : noMic ? tr("ui.connectAMicrophoneThenStartListening") : tr("ui.chooseYourMicrophoneThenStartListeningVerses")}
                </p>
              </>
            )}
          />

          <VersePreview
            verse={shown}
            held={Boolean(pick?.held)}
            manual={Boolean(pick?.manual)}
            waiting={waiting}
            defaultTranslation={loadLmSettings().translation}
            onChoose={choose}
            onShowWaiting={release}
            onRelease={release}
          />
        </div>

        <VerseActions
          verse={shown}
          output={output}
          locked={planLocked}
          copied={copiedVerse}
          onProject={(verse) => void handleProject(verse)}
          onCopyVerse={() => void copyVerse()}
          onCopyReference={() => void copyReference()}
          onSetUp={() => openSetup(() => document.getElementById("vao-connect"))}
          onShowGuide={() => setShowGuide(true)}
        />
      </div>

      <div className="vai-notices">
        {savedTranscript && (
          <Notice icon={<CheckCircle size={16} />} onDismiss={() => lmDockService.clearSavedTranscript()}>
            {savedTranscript.synced ? t("verseAi.transcriptSaved") : t("verseAi.savedLocallyCloudFailed")}
            <button type="button" className="app-btn" onClick={() => navigate(`/transcripts/${savedTranscript.id}`)}>{tr("ui.view")}</button>
          </Notice>
        )}
        {translationNotice && (
          <Notice icon={<Info size={16} />} testId="sts-translation-notice" onDismiss={() => lmDockService.clearTranslationNotice()}>{translationNotice}</Notice>
        )}
        {inactivityNotice && (
          <Notice icon={<Clock size={16} />} onDismiss={() => lmDockService.clearInactivityNotice()}>{inactivityNotice}</Notice>
        )}
        {toast && (
          <Notice icon={toast.isError ? <AlertTriangle size={16} /> : <CheckCircle size={16} />} onDismiss={() => setToast(null)}>{toast.message}</Notice>
        )}
      </div>

      {downloadOpen && (
        <DownloadDialog lineCount={lmDockService.getSessionLines().length} busy={downloading} onCancel={() => setDownloadOpen(false)} onDownload={(format) => void downloadTranscript(format)} />
      )}
      {showStopConfirm && <StopDialog onCancel={() => setShowStopConfirm(false)} onStop={stopSession} />}
      {accessDenied && (
        <AccessDialog
          denial={accessDenied}
          freeAllowance={freeAllowance}
          onClose={() => setAccessDenied(null)}
          onRetry={() => { setAccessDenied(null); void handleStart(); }}
          onSignOut={() => { setAccessDenied(null); logout(); }}
        />
      )}
      {startProblem && !accessDenied && (
        <StartProblemDialog
          message={snapshot.error}
          onClose={() => lmDockService.stopListening()}
          onChooseMic={() => {
            lmDockService.stopListening();
            openSetup(() => micRowRef.current?.querySelector("button"));
          }}
          onRetry={() => void handleStart()}
        />
      )}
      {showGuide && (
        <OutputGuideDialog
          dockUrl={dockUrl}
          tutorialUrl={tutorialVideoUrl}
          showNdi={output.supported}
          copied={copiedDockLink}
          onCopy={() => void copyToClipboardRobust(dockUrl).then((ok) => {
            if (!ok) return;
            setCopiedDockLink(true);
            window.setTimeout(() => setCopiedDockLink(false), 2000);
          })}
          onClose={() => setShowGuide(false)}
          onOpenVideo={() => void openExternalUrl(toYouTubeWatchUrl(tutorialVideoUrl))}
        />
      )}
    </div>
  );
}

function Notice({ icon, testId, onDismiss, children }: { icon: ReactNode; testId?: string; onDismiss: () => void; children: ReactNode }) {
  const { t: tr } = useTranslation();
  return (
    <div className="vai-notice" role="status" data-testid={testId}>
      {icon}
      <div>{children}</div>
      <button type="button" className="vai-icon-btn" onClick={onDismiss} aria-label={tr("ui.dismiss")}><X size={14} /></button>
    </div>
  );
}
