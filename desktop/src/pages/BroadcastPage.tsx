import { useState, useEffect, useCallback, useRef } from "react";
import {
  PLATFORM_INFO,
  PLATFORM_KEY_GUIDES,
  type BroadcastChannel,
  type BroadcastPersonProfile,
  type BroadcastPlatform,
  type BroadcastStoreState,
  addChannelToProfile,
  addPersonProfile,
  deleteChannel,
  deletePersonProfile,
  getActiveProfile,
  getMultistreamPlanAllocation,
  type MultistreamPlanAllocation,
  loadBroadcastStore,
  setActiveProfileId,
  subscribeBroadcastStore,
  syncBroadcastStoreFromNative,
  initBroadcastCrossProcessSync,
  toggleChannelEnabled,
  moveChannel,
  updateChannel,
  updatePersonProfile,
  BROADCAST_STORAGE_KEY,
} from "../services/broadcastSettingsService";
import {
  ensureObsConnected,
  syncChannelToObs,
  syncProfileToObs,
} from "../services/broadcastObsSyncService";
import { getDashboardUrl } from "../services/subscriptionNavigation";
import {
  fetchServerMultistreamQuota,
  getLastServerMultistreamQuota,
  getMultistreamUsageInfo,
  reportMultistreamError,
  subscribeMultistreamUsage,
  MULTISTREAM_EXHAUSTED_EVENT,
  type MultistreamUsageInfo,
} from "../services/broadcastUsageService";
import { meterMultistream } from "../services/multistreamMeter";
import { getStreamReadiness, type ObsServiceSnapshot } from "../services/streamReadiness";
import { MultistreamStatusPanel, useMultistreamTarget } from "../components/MultistreamStatusPanel";
import { MultistreamUsagePanel } from "../components/MultistreamUsagePanel";
import { dockObsClient } from "../dock/dockObsClient";
import { getStoredUser } from "../services/authService";
import { getEffectivePlan } from "../services/licenseService";
import { useAuth } from "../contexts/AuthContext";
import UpgradeModal from "../components/UpgradeModal";
import PlanLimitModal from "../components/PlanLimitModal";
import { BroadcastHowItWorksModal } from "../components/BroadcastHowItWorksModal";
import ModalDialog, { ModalNotice } from "../components/ModalDialog";
import ActionMenu from "../components/ActionMenu";
import {
  Plus,
  ChevronDown,
  Trash2,
  Eye,
  EyeOff,
  Check,
  Radio,
  RefreshCw,
  Loader2,
  Settings,
  MoreVertical,
  Pencil,
  Key,
  Square,
  AlertTriangle,
  ExternalLink,
  Info,
  HelpCircle,
  Link2,
  Users,
  ArrowUp,
  ArrowDown,
} from "../components/icons/NativeIcons";
import "./BroadcastPage.css";

const handleOpenExternalLink = async (url: string) => {
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
};

function PlatformBadgeIcon({ platform, size = 20 }: { platform: BroadcastPlatform; size?: number }) {
  switch (platform) {
    case "youtube":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
          <rect width="24" height="24" rx="6" fill="#EF4444" />
          <path d="M10 8.5L16 12L10 15.5V8.5Z" fill="#FFFFFF" />
        </svg>
      );
    case "facebook":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
          <circle cx="12" cy="12" r="12" fill="#1877F2" />
          <path
            d="M15.5 12.5H13V19H10.5V12.5H9V10.2H10.5V8.8C10.5 7.1 11.5 6 13.5 6C14.3 6 15 6.1 15 6.1V8.2H14.1C13.2 8.2 13 8.7 13 9.4V10.2H15.4L15.5 12.5Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "instagram":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
          <rect width="24" height="24" rx="6" fill="#E1306C" />
          <rect x="6.5" y="6.5" width="11" height="11" rx="3.5" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="2.5" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="15.2" cy="8.8" r="0.8" fill="#FFFFFF" />
        </svg>
      );
    case "tiktok":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
          <rect width="24" height="24" rx="6" fill="#0F172A" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
          <path
            d="M14.5 7C14.8 8.1 15.6 9 16.7 9.3V11.2C15.8 11.2 15 10.9 14.3 10.4V14.3C14.3 16.3 12.7 18 10.7 18C8.7 18 7 16.3 7 14.3C7 12.3 8.6 10.7 10.6 10.7C10.8 10.7 11.1 10.7 11.3 10.8V12.7C11.1 12.6 10.9 12.5 10.7 12.5C9.7 12.5 8.9 13.3 8.9 14.3C8.9 15.3 9.7 16.1 10.7 16.1C11.7 16.1 12.5 15.3 12.5 14.3V6H14.5V7Z"
            fill="#00F2FE"
          />
        </svg>
      );
    case "kick":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
          <rect width="24" height="24" rx="6" fill="#53FC18" />
          <path
            d="M8 7V17M8 12H11L14.5 7M11 12L15 17"
            stroke="#000000"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "twitch":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
          <rect width="24" height="24" rx="6" fill="#9146FF" />
          <path
            d="M7 6H17V13L14 16H11L9.5 17.5V16H7V6Z"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinejoin="round"
            fill="none"
          />
          <rect x="10.5" y="9" width="1.5" height="3" fill="#FFFFFF" />
          <rect x="13.5" y="9" width="1.5" height="3" fill="#FFFFFF" />
        </svg>
      );
    case "custom":
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
          <rect width="24" height="24" rx="6" fill="#1E293B" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <path
            d="M12 7C9.2 7 7 9.2 7 12M12 9C10.3 9 9 10.3 9 12M12 11A1 1 0 1 1 11.99 11M12 12V17M15 12C15 10.3 13.7 9 12 9M17 12C17 9.2 14.8 7 12 7"
            stroke="#38BDF8"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

function getProfileInitials(nickname: string): string {
  if (!nickname) return "CH";
  const parts = nickname.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return nickname.slice(0, 2).toUpperCase();
}

function useCurrentPlanAllocation(): { effectivePlan: string; allocation: MultistreamPlanAllocation } {
  let user = null;
  try {
    const auth = useAuth();
    user = auth?.user ?? null;
  } catch {
    user = getStoredUser();
  }
  const effectivePlan = getEffectivePlan(user);
  return {
    effectivePlan,
    allocation: getMultistreamPlanAllocation(effectivePlan),
  };
}

const BADGE_COLORS = [
  { value: "#EF4444", name: "Red" },
  { value: "#10B981", name: "Green" },
  { value: "#F59E0B", name: "Amber" },
  { value: "#6366F1", name: "Indigo" },
  { value: "#8B5CF6", name: "Purple" },
  { value: "#EC4899", name: "Pink" },
  { value: "#3B82F6", name: "Blue" },
];

const EXAMPLE_SERVER = "rtmp://custom.server.com/live";
const LIVE_EDIT_BLOCKED = "You are live. Stop the stream in OBS before you change this.";

const defaultChannelName = (nickname: string | undefined, platform: BroadcastPlatform) => {
  const label = PLATFORM_INFO[platform]?.label || platform;
  return nickname ? `${nickname} (${label})` : label;
};

/** What to tell the person when OBS refuses the connection. */
function describeObsFailure(err: unknown): string {
  const raw = (err as { message?: string })?.message || "";
  if (/auth|password/i.test(raw)) return "OBS did not accept the password. Copy it again from Tools → WebSocket Server Settings in OBS.";
  if (/invalid url|not a valid url|protocol/i.test(raw)) return "That address does not look right. It is usually ws://localhost:4455.";
  return "Could not reach OBS. Check that OBS is open, the WebSocket server is turned on, and the address matches.";
}

const readObsSetting = (key: string, fallback: string) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};

export default function BroadcastPage() {
  const [store, setStore] = useState<BroadcastStoreState>(loadBroadcastStore);
  const [obsConnected, setObsConnected] = useState(dockObsClient.isConnected);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamTimecode, setStreamTimecode] = useState("00:00:00");
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isConnectingObs, setIsConnectingObs] = useState(false);
  // First-visit connection check: fields stay disabled until OBS answers.
  const [obsChecking, setObsChecking] = useState(true);
  const [obsService, setObsService] = useState<ObsServiceSnapshot | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showHowItWorksModal, setShowHowItWorksModal] = useState(false);
  const [showObsSettingsModal, setShowObsSettingsModal] = useState(false);

  // View mode and Dropdown states
  const multistreamTarget = useMultistreamTarget();
  // OBS Settings inputs
  const [obsWsUrlInput, setObsWsUrlInput] = useState("ws://localhost:4455");
  const [obsWsPasswordInput, setObsWsPasswordInput] = useState("");
  const [obsSettingsError, setObsSettingsError] = useState("");
  const [showObsPassword, setShowObsPassword] = useState(false);
  const [obsTestingConnection, setObsTestingConnection] = useState(false);

  const { allocation } = useCurrentPlanAllocation();
  // Free plan: one profile and one channel, streamed straight from OBS (no cloud multistream).
  const multistreamLocked = !allocation.allowed;
  const [planLimit, setPlanLimit] = useState<{ title: string; message: string; reason: string } | null>(null);
  const showMultistreamLimit = useCallback((what: "profile" | "channel" | "enable") => {
    setPlanLimit({
      title: what === "profile" ? "One profile on the Free plan" : "Multistream is a paid feature",
      message: what === "profile"
        ? "The Free plan includes one streaming profile with one channel. Upgrade to save more profiles and stream to several platforms at once."
        : "The Free plan streams to one channel straight from OBS. Upgrade to Basic to go live on YouTube, Facebook, Instagram, TikTok and more at the same time (10 hours a month).",
      reason: what === "profile" ? "multistream_profile_limit" : "multistream_channel_limit",
    });
  }, []);
  const [usageInfo, setUsageInfo] = useState<MultistreamUsageInfo>(() =>
    getMultistreamUsageInfo(allocation.hours),
  );

  // Subscribe to multistream usage changes
  useEffect(() => {
    const unsub = subscribeMultistreamUsage((info) => {
      setUsageInfo(info);
    }, allocation.hours);
    return unsub;
  }, [allocation.hours]);

  const addingHoursRef = useRef(false);
  const handleAddHours = useCallback(() => {
    addingHoursRef.current = true;
    void handleOpenExternalLink(getDashboardUrl("/multistream-hours"));
  }, []);

  // Hours bought on the dashboard show up when the operator comes back to the app.
  useEffect(() => {
    const onFocus = () => void fetchServerMultistreamQuota(addingHoursRef.current).catch(() => null);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  // Modals state
  const [showPersonModal, setShowPersonModal] = useState(false);
  const [editingPerson, setEditingPerson] = useState<BroadcastPersonProfile | null>(null);
  const [personNameInput, setPersonNameInput] = useState("");
  const [personColorInput, setPersonColorInput] = useState("#EF4444");

  const [showChannelModal, setShowChannelModal] = useState(false);
  const [editingChannel, setEditingChannel] = useState<{ personId: string; channel: BroadcastChannel | null } | null>(null);
  const [channelPlatformInput, setChannelPlatformInput] = useState<BroadcastPlatform>("youtube");
  const [channelNameInput, setChannelNameInput] = useState("");
  const [channelKeyInput, setChannelKeyInput] = useState("");
  const [channelServerInput, setChannelServerInput] = useState("");
  const [showKeyInModal, setShowKeyInModal] = useState(false);

  // Profile / channel waiting for the person to confirm removal.
  const [pendingRemoval, setPendingRemoval] = useState<
    | { kind: "profile"; profile: BroadcastPersonProfile }
    | { kind: "channel"; personId: string; channel: BroadcastChannel }
    | null
  >(null);

  const [focusStreamKey, setFocusStreamKey] = useState(false);

  /** Problem to show inside the open form: toasts sit behind the dialog. */
  const [formError, setFormError] = useState<{ field: "name" | "key" | "server" | "form"; text: string } | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  /** Name of a removed profile / channel OBS is still set to stream to. */
  const [staleInObs, setStaleInObs] = useState<string | null>(null);

  // Sync store & instant cross-process updates
  useEffect(() => {
    initBroadcastCrossProcessSync();
    syncBroadcastStoreFromNative().then((latest) => {
      setStore(latest);
    });

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === BROADCAST_STORAGE_KEY) {
        setStore(loadBroadcastStore());
      }
    };

    const handleFocus = () => {
      syncBroadcastStoreFromNative().then((latest) => {
        setStore(latest);
      });
    };

    const handleCustomSync = (e: Event) => {
      const customEvent = e as CustomEvent<BroadcastStoreState>;
      if (customEvent.detail) {
        setStore(customEvent.detail);
      } else {
        setStore(loadBroadcastStore());
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("storage", handleStorageChange);
      window.addEventListener("focus", handleFocus);
      document.addEventListener("visibilitychange", handleFocus);
      window.addEventListener("mce-broadcast-store-updated", handleCustomSync);
    }

    const unsub = subscribeBroadcastStore((next) => {
      setStore(next);
    });

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", handleStorageChange);
        window.removeEventListener("focus", handleFocus);
        document.removeEventListener("visibilitychange", handleFocus);
        window.removeEventListener("mce-broadcast-store-updated", handleCustomSync);
      }
      unsub();
    };
  }, []);

  const connectObsOnVisit = useCallback(async () => {
    setObsChecking(true);
    try {
      const res = await ensureObsConnected();
      setObsConnected(res.connected);
    } catch {
      setObsConnected(false);
    } finally {
      setObsChecking(false);
    }
  }, []);

  useEffect(() => {
    void connectObsOnVisit();
  }, [connectObsOnVisit]);

  // Ask OBS what it is pointed at: on connect, after every send (from here or the Dock), and when
  // the window gets focus again, in case it was changed inside OBS.
  const lastSendAt = multistreamTarget?.syncedAt ?? 0;
  useEffect(() => {
    if (!obsConnected) {
      setObsService(null);
      return;
    }
    if (isSyncing) return;
    let current = true;
    const read = async () => {
      const readAt = Date.now();
      try {
        const settings = (await dockObsClient.getStreamServiceSettings())?.streamServiceSettings;
        if (!current) return;
        const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
        setObsService({ key: text(settings?.key), server: text(settings?.server), readAt });
      } catch {
        if (current) setObsService(null);
      }
    };
    void read();
    const onFocus = () => void read();
    window.addEventListener("focus", onFocus);
    return () => {
      current = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [obsConnected, isSyncing, lastSendAt]);

  // Poll OBS stream status periodically
  useEffect(() => {
    let mounted = true;
    const checkStatus = async () => {
      setObsConnected(dockObsClient.isConnected);
      if (!dockObsClient.isConnected) {
        setIsStreaming(false);
        return;
      }
      try {
        const status = await dockObsClient.getStreamStatus();
        const streaming = Boolean(status?.outputActive);
        if (mounted) {
          setIsStreaming(streaming);
          setStreamTimecode(status?.outputTimecode || "00:00:00");

          // Reconcile with latest native store if updated in another tab/dock
          const curStore = loadBroadcastStore();
          setStore((prev) => {
            if (curStore.updatedAt && curStore.updatedAt !== prev.updatedAt) {
              return curStore;
            }
            if (JSON.stringify(curStore.profiles) !== JSON.stringify(prev.profiles)) {
              return curStore;
            }
            return prev;
          });

          // Counts only while OBS is really going through the multi-stream engine.
          const updated = meterMultistream(streaming, allocation.hours, allocation.allowed);
          if (updated) setUsageInfo(updated);
        }
      } catch {
        if (mounted) setIsStreaming(false);
      }
    };

    checkStatus();
    const interval = setInterval(checkStatus, 2000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [allocation.allowed, allocation.hours]);

  const activeProfile = getActiveProfile(store);
  const deliveryCount = activeProfile?.channels.filter(ch => ch.enabled && ch.streamKey.trim()).length ?? 0;
  const readiness = activeProfile ? getStreamReadiness({
    profile: activeProfile,
    target: multistreamTarget,
    obs: obsConnected,
    service: obsService,
    checking: obsChecking,
    streaming: isStreaming,
    multi: allocation.allowed,
  }) : null;

  const toastTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);
  const showToast = useCallback((text: string, type: "success" | "error" | "info" = "success") => {
    setStatusMessage({ text, type });
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setStatusMessage(null), 5000);
  }, []);

  // Hours ran out mid-service: tell the operator. The current broadcast is not cut off.
  useEffect(() => {
    const onExhausted = () =>
      showToast("This month's multi-stream hours are used up. This broadcast keeps going; next time OBS will stream to one destination.", "error");
    window.addEventListener(MULTISTREAM_EXHAUSTED_EVENT, onExhausted);
    return () => window.removeEventListener(MULTISTREAM_EXHAUSTED_EVENT, onExhausted);
  }, [showToast]);

  const handleSelectPerson = useCallback(
    async (profileId: string) => {
      const updated = setActiveProfileId(profileId);
      setStore(updated);
      const profile = updated.profiles.find((p) => p.id === profileId);
      if (!profile) return;

      if (profile.channels.length > 0) {
        setIsSyncing(true);
        try {
          const res = await syncProfileToObs(profile, dockObsClient, updated);
          if (res.success) {
            setObsConnected(true);
            showToast(res.warning ? res.message : `Selected "${profile.nickname}" and sent it to OBS.`, res.warning ? "info" : "success");
          } else {
            setObsConnected(dockObsClient.isConnected);
            showToast(
              `Selected "${profile.nickname}". ${res.message}`,
              "error",
            );
          }
        } catch (err: unknown) {
          setObsConnected(dockObsClient.isConnected);
          const msg = (err as { message?: string })?.message || "Connection refused";
          showToast(`Could not connect to OBS: ${msg}`, "error");
        } finally {
          setIsSyncing(false);
        }
      } else {
        showToast(`Selected profile: ${profile.nickname}`, "info");
      }
    },
    [showToast],
  );

  const handleConnectObsDirectly = useCallback(async () => {
    if (obsConnected) {
      showToast("OBS Studio is already connected and ready.", "info");
      return;
    }
    setIsConnectingObs(true);
    showToast("Connecting to OBS Studio...", "info");
    try {
      const res = await ensureObsConnected();
      if (res.connected) {
        setObsConnected(true);
        showToast("Connected to OBS Studio!", "success");
      } else {
        showToast(
          "Could not connect to OBS. Make sure OBS is open with WebSocket enabled (in OBS: Tools → WebSocket Server Settings).",
          "error",
        );
      }
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || "Connection refused";
      showToast(`OBS Connection error: ${msg}`, "error");
    } finally {
      setIsConnectingObs(false);
    }
  }, [obsConnected, showToast]);

  const openObsSettings = () => {
    setObsWsUrlInput(readObsSetting("mce_broadcast_obs_url", "ws://localhost:4455"));
    setObsWsPasswordInput(readObsSetting("mce_broadcast_obs_password", ""));
    setShowObsPassword(false);
    setObsSettingsError("");
    setShowObsSettingsModal(true);
  };

  const handleTestObsConnection = async () => {
    if (obsTestingConnection) return;
    const url = obsWsUrlInput.trim();
    const password = obsWsPasswordInput.trim();
    setObsSettingsError("");
    setObsTestingConnection(true);
    try {
      await dockObsClient.connect(url || undefined, password || undefined);
      // Only details that worked are kept.
      try {
        localStorage.setItem("mce_broadcast_obs_url", url);
        if (password) localStorage.setItem("mce_broadcast_obs_password", password);
        else localStorage.removeItem("mce_broadcast_obs_password");
      } catch {
        // Connected anyway; the details just aren't prefilled next time.
      }
      setObsConnected(true);
      showToast("Connected to OBS.", "success");
      setShowObsSettingsModal(false);
    } catch (err: unknown) {
      console.warn("[BroadcastPage] OBS connection test failed:", err);
      setObsSettingsError(describeObsFailure(err));
      // Go back to the connection that worked before the test.
      const previous = await ensureObsConnected();
      setObsConnected(previous.connected);
    } finally {
      setObsTestingConnection(false);
    }
  };

  const handleApplyActivePersonToObs = useCallback(async () => {
    if (!activeProfile) {
      showToast("Please create or select a profile first.", "error");
      return;
    }
    if (activeProfile.channels.length === 0) {
      showToast("Please add at least one channel to this profile first.", "error");
      return;
    }

    setIsSyncing(true);
    try {
      if (!dockObsClient.isConnected) {
        showToast("Connecting to OBS Studio...", "info");
      }
      const res = await syncProfileToObs(activeProfile, dockObsClient, store);
      if (res.success) {
        setObsConnected(true);
        showToast(res.message, res.warning ? "info" : "success");
      } else {
        showToast(res.message, "error");
      }
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || "Unknown error";
      showToast(`Could not send this profile to OBS: ${msg}`, "error");
    } finally {
      setIsSyncing(false);
    }
  }, [activeProfile, showToast, store]);

  const handleApplyChannelToObs = useCallback(
    async (channel: BroadcastChannel, nickname?: string) => {
      if (!channel.streamKey.trim()) {
        showToast(
          `Stream key for "${channel.name}" is empty. Please enter your stream key first.`,
          "error",
        );
        return;
      }
      setIsSyncing(true);
      try {
        if (!dockObsClient.isConnected) {
          showToast("Connecting to OBS Studio...", "info");
        }
        const res = await syncChannelToObs(
          channel,
          nickname,
          dockObsClient,
          activeProfile?.id,
        );
        if (res.success) {
          setObsConnected(true);
          showToast(res.message, "success");
        } else {
          showToast(res.message, "error");
        }
      } catch (err: unknown) {
        const msg = (err as { message?: string })?.message || "Unknown error";
        showToast(`Could not send this channel to OBS: ${msg}`, "error");
      } finally {
        setIsSyncing(false);
      }
    },
    [activeProfile?.id, showToast],
  );

  const handleToggleStream = useCallback(async () => {
    if (!dockObsClient.isConnected) {
      showToast("Connecting to OBS Studio...", "info");
      const conn = await ensureObsConnected();
      if (!conn.connected) {
        showToast(
          "Could not connect to OBS. Please ensure OBS Studio is open on this computer with WebSocket enabled.",
          "error",
        );
        return;
      }
      setObsConnected(true);
    }
    try {
      if (isStreaming) {
        await dockObsClient.stopStream();
        setIsStreaming(false);
        showToast("Stopped live stream.", "info");
      } else {
        if (activeProfile) {
          const syncRes = await syncProfileToObs(activeProfile, dockObsClient, store);
          if (!syncRes.success) {
            showToast(syncRes.message, "error");
            return;
          }
          if (syncRes.warning) {
            await dockObsClient.startStream();
            setIsStreaming(true);
            showToast(`Live. ${syncRes.message}`, "info");
            return;
          }
        }
        await dockObsClient.startStream();
        setIsStreaming(true);
        showToast("Live stream started in OBS!", "success");
      }
    } catch (err: unknown) {
      console.error("[BroadcastPage] Stream toggle error:", err);
      const channels = activeProfile?.channels.filter((channel) => channel.enabled && channel.streamKey.trim()) || [];
      if (channels.length > 1) {
        void reportMultistreamError({
          stage: "obs_stream",
          code: "OBS_STREAM_TOGGLE_FAILED",
          message: "OBS could not start or stop the multi-stream session.",
          profileName: activeProfile?.nickname || activeProfile?.name || "",
          channels: channels.map((channel) => ({ name: channel.name, platform: channel.platform })),
        });
      }
      showToast("Failed to start/stop stream in OBS. Please check OBS settings.", "error");
    }
  }, [activeProfile, isStreaming, showToast, store]);

  const resetForm = () => {
    setFormError(null);
    setFormDirty(false);
    setConfirmDiscard(false);
  };

  const closeForms = () => {
    setShowPersonModal(false);
    setShowChannelModal(false);
    resetForm();
  };

  /** Esc and the corner X: ask before typed work is lost. */
  const requestCloseForm = () => {
    if (formDirty) setConfirmDiscard(true);
    else closeForms();
  };

  // Profile modal
  const openNewPersonModal = () => {
    if (multistreamLocked && store.profiles.length >= 1) {
      showMultistreamLimit("profile");
      return;
    }
    setEditingPerson(null);
    setPersonNameInput("");
    resetForm();
    setPersonColorInput("#EF4444");
    setShowPersonModal(true);
  };

  const openEditPersonModal = (p: BroadcastPersonProfile) => {
    setEditingPerson(p);
    setPersonNameInput(p.nickname || p.name);
    resetForm();
    setPersonColorInput(p.color);
    setShowPersonModal(true);
  };

  const handleSavePerson = () => {
    const name = personNameInput.trim();
    if (!name) {
      setFormError({ field: "name", text: "Enter a profile name." });
      return;
    }
    if (isStreaming) {
      setFormError({ field: "form", text: LIVE_EDIT_BLOCKED });
      return;
    }
    if (editingPerson) {
      updatePersonProfile(editingPerson.id, { name, nickname: name, color: personColorInput });
      showToast(`Saved profile: ${name}`, "success");
    } else {
      addPersonProfile(name, name, personColorInput);
      showToast(`Created profile: ${name}`, "success");
    }
    closeForms();
  };

  const handleDeletePerson = (p: BroadcastPersonProfile) => {
    setPendingRemoval({ kind: "profile", profile: p });
  };

  /** OBS (or the last send, when OBS can't be asked) still points at one of these channels. */
  const isInObs = (profileId: string, channels: BroadcastChannel[]) => {
    const keys = channels.map((ch) => ch.streamKey.trim()).filter(Boolean);
    if (obsService?.key && keys.includes(obsService.key)) return true;
    if (!multistreamTarget || multistreamTarget.profileId !== profileId) return false;
    if (obsService?.key && multistreamTarget.mode === "direct") return false;
    return channels.some((ch) => multistreamTarget.channelIds.includes(ch.id));
  };

  const confirmDeletePerson = (p: BroadcastPersonProfile) => {
    const wasInObs = isInObs(p.id, p.channels);
    setStore(deletePersonProfile(p.id));
    showToast(`Deleted profile: ${p.nickname}`, "info");
    if (wasInObs) setStaleInObs(p.nickname);
  };

  // Channel modal
  /** YouTube starts on Auto; TikTok gives every account its own address, so that box starts empty. */
  const startingServer = (platform: BroadcastPlatform) =>
    platform === "youtube" ? "auto" : platform === "tiktok" ? "" : PLATFORM_INFO[platform]?.defaultServer || "";

  const handleChannelPlatformChange = (platform: BroadcastPlatform) => {
    const saved = editingChannel?.channel;
    const nickname = store.profiles.find((p) => p.id === editingChannel?.personId)?.nickname;
    if (channelNameInput.trim() === defaultChannelName(nickname, channelPlatformInput)) {
      setChannelNameInput(defaultChannelName(nickname, platform));
    }
    // A key only works on the platform it came from.
    setChannelKeyInput(saved?.platform === platform ? saved.streamKey : "");
    setChannelServerInput(saved?.platform === platform ? saved.serverUrl : startingServer(platform));
    setChannelPlatformInput(platform);
    setFormError(null);
    setFormDirty(true);
  };

  const openNewChannelModalWithPlatform = (personId: string, platform: BroadcastPlatform = "youtube") => {
    const owner = store.profiles.find((p) => p.id === personId);
    if (multistreamLocked && owner && owner.channels.length >= 1) {
      showMultistreamLimit("channel");
      return;
    }
    setEditingChannel({ personId, channel: null });
    setChannelPlatformInput(platform);
    setChannelNameInput(defaultChannelName(owner?.nickname, platform));
    resetForm();
    setChannelKeyInput("");
    setChannelServerInput(startingServer(platform));
    setShowKeyInModal(false);
    setFocusStreamKey(true);
    setShowChannelModal(true);
  };

  const openEditChannelModal = (personId: string, ch: BroadcastChannel, focusKey = false) => {
    setEditingChannel({ personId, channel: ch });
    setChannelPlatformInput(ch.platform);
    setChannelNameInput(ch.name);
    setChannelKeyInput(ch.streamKey);
    setChannelServerInput(ch.serverUrl === EXAMPLE_SERVER ? "" : ch.serverUrl);
    resetForm();
    setShowKeyInModal(focusKey);
    setShowChannelModal(true);
    setFocusStreamKey(focusKey);
  };

  const handleSaveChannel = async () => {
    if (!editingChannel) return;
    const name = channelNameInput.trim();
    const server = channelServerInput.trim();
    if (!name) {
      setFormError({ field: "name", text: "Enter a channel name." });
      return;
    }
    const typedServer = channelPlatformInput === "custom" || (channelPlatformInput === "tiktok" && server);
    if (typedServer && (!/^rtmps?:\/\/[^\s/]+/i.test(server) || server === EXAMPLE_SERVER)) {
      setFormError({ field: "server", text: "Paste the server address you were given. It starts with rtmp:// or rtmps://." });
      return;
    }
    if (isStreaming) {
      setFormError({ field: "form", text: LIVE_EDIT_BLOCKED });
      return;
    }
    const isEditing = !!editingChannel.channel;
    const targetPersonId = editingChannel.personId;
    let updatedStore: BroadcastStoreState;

    if (isEditing && editingChannel.channel) {
      updatedStore = updateChannel(targetPersonId, editingChannel.channel.id, {
        name,
        platform: channelPlatformInput,
        streamKey: channelKeyInput.trim(),
        serverUrl: server || PLATFORM_INFO[channelPlatformInput].defaultServer,
      });
    } else {
      addChannelToProfile(targetPersonId, {
        name,
        platform: channelPlatformInput,
        streamKey: channelKeyInput.trim(),
        serverUrl: server || PLATFORM_INFO[channelPlatformInput].defaultServer,
        enabled: true,
      });
      updatedStore = loadBroadcastStore();
    }
    setStore(updatedStore);
    closeForms();

    // Auto-connect and sync immediately with OBS Studio!
    const targetProfile = updatedStore.profiles.find((p) => p.id === targetPersonId);
    if (!targetProfile) return;
    const hasKey = Boolean(channelKeyInput.trim());
    const switchedOn = editingChannel.channel?.enabled ?? true;

    setIsSyncing(true);
    try {
      const res = await syncProfileToObs(targetProfile, dockObsClient, updatedStore);
      if (res.success || res.errorCode === "NO_STREAM_KEY" || res.errorCode === "NO_ACTIVE_CHANNELS") {
        if (res.success) setObsConnected(true);
        // A channel without a key, or switched off, is saved but never sent.
        if (!hasKey) {
          showToast(`Saved "${name}". Add a stream key before this channel can go live.`, "info");
          return;
        }
        if (!switchedOn) {
          showToast(`Saved "${name}". Turn it on to include it in your stream.`, "info");
          return;
        }
        showToast(
          res.warning
            ? res.message
            : isEditing
            ? `Updated "${name}" and sent it to OBS.`
            : `Added "${name}" and sent it to OBS.`,
          res.warning ? "info" : "success",
        );
      } else {
        setObsConnected(dockObsClient.isConnected);
        showToast(
          `Channel saved. ${res.message}`,
          "error",
        );
      }
    } catch (err: unknown) {
      setObsConnected(dockObsClient.isConnected);
      const msg = (err as { message?: string })?.message || "Connection refused";
      showToast(
        `Channel saved, but failed to connect to OBS: ${msg}. Make sure OBS is open with WebSocket enabled.`,
        "error",
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleToggleChannelEnabled = async (profileId: string, channelId: string) => {
    if (isStreaming) return;
    if (multistreamLocked) {
      // Free: only one channel can be on. Turning a second one on asks to upgrade.
      const owner = store.profiles.find((p) => p.id === profileId);
      const target = owner?.channels.find((c) => c.id === channelId);
      if (owner && target && !target.enabled && owner.channels.some((c) => c.enabled && c.id !== channelId)) {
        showMultistreamLimit("enable");
        return;
      }
    }
    const updatedStore = toggleChannelEnabled(profileId, channelId);
    setStore(updatedStore);

    const targetProfile = updatedStore.profiles.find((p) => p.id === profileId);
    if (!targetProfile) return;

    const toggledChannel = targetProfile.channels.find((c) => c.id === channelId);
    const actionLabel = toggledChannel?.enabled ? "enabled" : "disabled";

    setIsSyncing(true);
    try {
      const res = await syncProfileToObs(targetProfile, dockObsClient, updatedStore);
      if (res.success) {
        setObsConnected(true);
        showToast(res.warning ? res.message : `Channel ${actionLabel} and OBS updated.`, res.warning ? "info" : "success");
      } else {
        setObsConnected(dockObsClient.isConnected);
        showToast(`Channel ${actionLabel}. ${res.message}`, "error");
      }
    } catch (err: unknown) {
      setObsConnected(dockObsClient.isConnected);
      const msg = (err as { message?: string })?.message || "Connection refused";
      showToast(`Could not connect to OBS: ${msg}`, "error");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteChannel = (personId: string, ch: BroadcastChannel) => {
    setPendingRemoval({ kind: "channel", personId, channel: ch });
  };

  const confirmDeleteChannel = async (personId: string, ch: BroadcastChannel) => {
    const wasInObs = isInObs(personId, [ch]);
    let replaced = false;
    const updatedStore = deleteChannel(personId, ch.id);
    setStore(updatedStore);
    showToast(`Removed channel: ${ch.name}`, "info");

    const prof = updatedStore.profiles.find((p) => p.id === personId);
    if (prof && prof.channels.length > 0) {
      try {
        const res = await syncProfileToObs(prof, dockObsClient, updatedStore);
        replaced = res.success;
        if (res.success) {
          setObsConnected(true);
        } else {
          setObsConnected(dockObsClient.isConnected);
          showToast(res.message, "error");
        }
      } catch (err: unknown) {
        setObsConnected(dockObsClient.isConnected);
        const msg = (err as { message?: string })?.message || "Connection refused";
        showToast(`Could not connect to OBS: ${msg}`, "error");
      }
    }
    if (wasInObs && !replaced) setStaleInObs(ch.name);
  };

  const profileMenuItems = (p: BroadcastPersonProfile) => [
    { label: "Edit profile", icon: <Pencil size={14} />, onSelect: () => openEditPersonModal(p) },
    ...(store.profiles.length > 1
      ? [{ label: "Delete profile", icon: <Trash2 size={14} />, danger: true, divider: true, onSelect: () => handleDeletePerson(p) }]
      : []),
  ];

  const fieldError = (field: "name" | "server", id: string) => formError?.field === field
    ? <span id={id} className="broadcast-form-error" role="alert"><AlertTriangle size={14} />{formError.text}</span>
    : null;
  const formNotice = formError?.field === "form"
    ? <ModalNotice tone="danger" icon={<AlertTriangle size={16} />}>{formError.text}</ModalNotice>
    : null;

  const removalChannels = pendingRemoval?.kind === "profile" ? pendingRemoval.profile.channels.length : 0;
  const removalInObs = pendingRemoval
    ? pendingRemoval.kind === "profile"
      ? isInObs(pendingRemoval.profile.id, pendingRemoval.profile.channels)
      : isInObs(pendingRemoval.personId, [pendingRemoval.channel])
    : false;

  return (
    <div className="broadcast-page">
      {/* Toast Feedback */}
      {statusMessage && (
        <div className={`broadcast-toast broadcast-toast--${statusMessage.type}`} role={statusMessage.type === "error" ? "alert" : "status"}>
          {statusMessage.type === "success" ? (
            <Check size={18} />
          ) : statusMessage.type === "error" ? (
            <AlertTriangle size={18} />
          ) : (
            <Radio size={18} />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <div className="app-page__inner app-page__inner--wide broadcast-page__inner">
      {/* Live Stream Status Bar (when actively live) */}
      {isStreaming && (
        <div className="broadcast-live-banner">
          <div className="broadcast-live-banner__info">
            <span className="broadcast-pulse-dot broadcast-pulse-dot--live" />
            <span className="broadcast-live-badge">LIVE ON AIR</span>
            <span className="broadcast-live-timecode">{streamTimecode}</span>
            <span className="broadcast-live-lock-note">
              Profiles and channels are locked while you're live. Stop the stream to change them.
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleStream}
            className="broadcast-stop-stream-btn"
            title="Stop stream in OBS"
          >
            <Square size={13} fill="#FFFFFF" />
            <span>STOP STREAM</span>
          </button>
        </div>
      )}

      <div className="broadcast-hero-banner">
        <h1 className="app-page__title">Multi-Stream</h1>
        <button
          type="button"
          onClick={() => setShowHowItWorksModal(true)}
          className="broadcast-hero-how-it-works-btn"
          title="Learn how Multi-Platform Streaming works"
        >
          <HelpCircle size={13} />
          <span>How it works</span>
        </button>
      </div>

      {multistreamLocked && (
        <div className="broadcast-free-notice" role="status">
          <span className="broadcast-free-notice__tag">Free plan</span>
          <span className="broadcast-free-notice__text">
            You can stream to <strong>one channel</strong> straight from OBS. Multistream to several platforms at once is on Basic and up.
          </span>
          <button type="button" className="broadcast-free-notice__cta" onClick={() => showMultistreamLimit("channel")}>
            Unlock multistream
          </button>
        </div>
      )}

      {!obsChecking && !obsConnected && (
        <div className="app-banner app-banner--warning broadcast-obs-banner" role="alert">
          <div className="app-banner__content">
            <AlertTriangle size={16} />
            <span>
              Couldn't reach OBS. Open OBS Studio and turn on the WebSocket server (Tools → WebSocket Server Settings), then try again.
            </span>
          </div>
          <button type="button" className="app-btn" onClick={() => void connectObsOnVisit()}>Try again</button>
        </div>
      )}
      {/* ── Main Layout: Sidebar on Left, Content on Right (Stacked in Small Width) ── */}
      <div
        className={`broadcast-main-container${obsChecking ? " broadcast-main-container--obs-wait" : ""}`}
        aria-busy={obsChecking}
      >
        {/* ── Left Column / Top in Small Mode: Profiles Card ── */}
        <aside className="broadcast-profiles-panel">
          <div className="broadcast-panel-header">
            <h2 className="broadcast-panel-title">Profiles</h2>
            <button
              type="button"
              onClick={openNewPersonModal}
              disabled={isStreaming}
              className="broadcast-add-profile-btn"
              title={isStreaming ? "Cannot add profile while streaming live" : "Create new streaming profile"}
            >
              <Plus size={15} />
              <span className="broadcast-add-profile-btn__label-full">Add Profile</span>
              <span className="broadcast-add-profile-btn__label-short">Add</span>
            </button>
          </div>

          <div className="broadcast-profiles-list">
            {store.profiles.map((p) => {
              const isSelected = activeProfile?.id === p.id;
              const initials = getProfileInitials(p.nickname);

              return (
                <div
                  key={p.id}
                  className={`broadcast-profile-card ${
                    isSelected ? "broadcast-profile-card--selected" : ""
                  }`}
                >
                  <button type="button" className="broadcast-profile-select" disabled={isStreaming}
                    onClick={() => handleSelectPerson(p.id)} aria-pressed={isSelected}>
                  <div
                    className="broadcast-profile-avatar"
                    style={{ backgroundColor: p.color || "#EF4444" }}
                  >
                    {initials}
                  </div>

                  <div className="broadcast-profile-info">
                    <div className="broadcast-profile-name">{p.nickname}</div>
                    <div className="broadcast-profile-count">
                      {p.channels.length} {p.channels.length === 1 ? "channel" : "channels"}
                    </div>
                  </div>

                  </button>
                  <ActionMenu
                    className="broadcast-icon-btn-dots"
                    ariaLabel={`Options for ${p.nickname}`}
                    title={isStreaming ? "You can't change profiles while live" : undefined}
                    disabled={isStreaming}
                    items={profileMenuItems(p)}
                  >
                    <MoreVertical size={16} />
                  </ActionMenu>
                </div>
              );
            })}
          </div>
        </aside>

        {/* ── Right Column / Workspace ── */}
        <main className="broadcast-main-workspace">
          {activeProfile && (
            <>
              {/* 1. Active Profile Header Bar */}
              <div className="broadcast-active-profile-card">
                <div className="broadcast-active-profile-card__left">
                  <div
                    className="broadcast-active-avatar"
                    style={{ backgroundColor: activeProfile.color || "#3B82F6" }}
                  >
                    {getProfileInitials(activeProfile.nickname)}
                  </div>
                  <div className="broadcast-active-profile-meta">
                    <div className="broadcast-active-profile-title-row">
                      <h2 className="broadcast-active-profile-name">{activeProfile.nickname}</h2>
                      <button
                        type="button"
                        onClick={() => !isStreaming && openEditPersonModal(activeProfile)}
                        disabled={isStreaming}
                        className="broadcast-edit-pencil-btn"
                        aria-label="Edit profile"
                        title={isStreaming ? "You can't change profiles while live" : "Edit profile"}
                      >
                        <Pencil size={15} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="broadcast-active-profile-card__right">
                  {/* OBS connection: a plain status when connected, a button only when there is something to do. */}
                  {obsConnected && !obsChecking ? (
                    <span className="broadcast-obs-status-btn broadcast-obs-status-btn--static">
                      <span className="broadcast-obs-status-dot broadcast-obs-status-dot--connected" />
                      <span className="broadcast-obs-status-text">Connected to OBS</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleConnectObsDirectly}
                      disabled={obsChecking || isSyncing || isConnectingObs}
                      className="broadcast-obs-status-btn"
                    >
                      <span className="broadcast-obs-status-dot" />
                      <span className="broadcast-obs-status-text">
                        {obsChecking || isConnectingObs ? "Connecting to OBS…" : "Connect to OBS"}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="broadcast-obs-settings-btn"
                    aria-label="OBS connection settings"
                    title={isStreaming ? "You can't change the OBS connection while live" : "OBS connection settings"}
                    disabled={isStreaming}
                    onClick={openObsSettings}
                  >
                    <Settings size={16} />
                  </button>

                  <ActionMenu
                    className="broadcast-manage-profile-btn"
                    title={isStreaming ? "You can't change profiles while live" : undefined}
                    disabled={isStreaming}
                    items={profileMenuItems(activeProfile)}
                  >
                    <span>Profile Settings</span>
                    <ChevronDown size={14} />
                  </ActionMenu>
                </div>
              </div>

              <div className="broadcast-channels-card">
                {readiness && <MultistreamStatusPanel
                  readiness={readiness}
                  deliveryCount={deliveryCount}
                  allowed={allocation.allowed}
                  usage={usageInfo}
                  applying={isSyncing}
                  onApply={handleApplyActivePersonToObs}
                  onAddHours={getLastServerMultistreamQuota()?.unlimited ? undefined : handleAddHours}
                />}
                {activeProfile.channels.length === 0 ? (
                  <div className="broadcast-empty-channels-box">
                    <Radio size={32} aria-hidden="true" />
                    <h4 className="broadcast-empty-title">Add your first channel</h4>
                    <p className="broadcast-empty-subtitle">Add the platform you stream to. You pick YouTube, Facebook and others in the next step.</p>
                    <button
                      type="button"
                      className="app-btn app-btn--primary broadcast-empty-add-btn"
                      onClick={() => !isStreaming && openNewChannelModalWithPlatform(activeProfile.id, "youtube")}
                      disabled={isStreaming}
                      data-testid="broadcast-add-first-channel"
                    >
                      <Plus size={16} aria-hidden="true" />
                      <span>Add channel</span>
                    </button>
                  </div>
                ) : (
                  <div className="broadcast-destination-list">
                    {activeProfile.channels.map((ch, index) => {
                      const hasKey = Boolean(ch.streamKey.trim());
                      const status = readiness?.rows[ch.id];
                      return (
                        <div key={ch.id} className={`broadcast-destination-row${status?.inObs ? " broadcast-destination-row--in-obs" : ""}`}>
                          <div className="broadcast-destination-identity">
                            <span className="broadcast-destination-logo"><PlatformBadgeIcon platform={ch.platform} size={42} /></span>
                            <div className="broadcast-destination-meta">
                              <div className="broadcast-destination-name">
                                <span title={ch.name}>{ch.name}</span>
                                <button type="button" className="broadcast-edit-pencil-btn" disabled={isStreaming || isSyncing}
                                  aria-label={`Edit ${ch.name}`} onClick={() => openEditChannelModal(activeProfile.id, ch)}><Pencil size={15} /></button>
                              </div>
                              <span className={`broadcast-destination-status broadcast-destination-status--${status?.tone ?? "muted"}`}><i aria-hidden="true" />{status?.text}</span>
                            </div>
                          </div>
                          <div className="broadcast-destination-actions">
                            {!hasKey && <button type="button" className="app-btn" disabled={isStreaming || isSyncing}
                              onClick={() => openEditChannelModal(activeProfile.id, ch, true)}>Add key</button>}
                            <button type="button" role="switch" aria-checked={ch.enabled} aria-label={`Enable ${ch.name}`}
                              className={`broadcast-channel-toggle ${ch.enabled ? "broadcast-channel-toggle--checked" : ""}`}
                              disabled={isStreaming || isSyncing} onClick={() => handleToggleChannelEnabled(activeProfile.id, ch.id)}>
                              <span className="broadcast-channel-toggle-thumb" />
                            </button>
                            <ActionMenu
                              className="broadcast-destination-menu"
                              ariaLabel={`Options for ${ch.name}`}
                              disabled={isStreaming || isSyncing}
                              items={[
                                { label: "Edit channel", icon: <Pencil size={14} />, onSelect: () => openEditChannelModal(activeProfile.id, ch) },
                                { label: "Replace stream key", icon: <Key size={14} />, onSelect: () => openEditChannelModal(activeProfile.id, ch, true) },
                                { label: "Send this channel to OBS", icon: <RefreshCw size={14} />, disabled: !hasKey, onSelect: () => void handleApplyChannelToObs(ch, activeProfile.nickname) },
                                { label: "Move up", icon: <ArrowUp size={14} />, divider: true, disabled: index === 0, onSelect: () => { moveChannel(activeProfile.id, ch.id, "up"); } },
                                { label: "Move down", icon: <ArrowDown size={14} />, disabled: index === activeProfile.channels.length - 1, onSelect: () => { moveChannel(activeProfile.id, ch.id, "down"); } },
                                { label: "Remove channel", icon: <Trash2 size={14} />, divider: true, danger: true, onSelect: () => handleDeleteChannel(activeProfile.id, ch) },
                              ]}
                            >
                              <MoreVertical size={20} />
                            </ActionMenu>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Bottom Quick-Add Pill Strip (Always present to easily add more platforms) */}
                {activeProfile.channels.length > 0 && <div className="broadcast-add-another-strip">
                  <span className="broadcast-add-another-label">Add another channel</span>
                  <div className="broadcast-add-another-buttons">
                    <button
                      type="button"
                      onClick={() => !isStreaming && openNewChannelModalWithPlatform(activeProfile.id, "youtube")}
                      disabled={isStreaming}
                      className="broadcast-pill-btn broadcast-pill-btn--youtube"
                      title="Add YouTube Channel"
                    >
                      <Plus size={16} className="broadcast-pill-btn__plus" aria-hidden="true" />
                      <PlatformBadgeIcon platform="youtube" size={16} />
                      <span>YouTube</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => !isStreaming && openNewChannelModalWithPlatform(activeProfile.id, "facebook")}
                      disabled={isStreaming}
                      className="broadcast-pill-btn broadcast-pill-btn--facebook"
                      title="Add Facebook Channel"
                    >
                      <Plus size={16} className="broadcast-pill-btn__plus" aria-hidden="true" />
                      <PlatformBadgeIcon platform="facebook" size={16} />
                      <span>Facebook</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => !isStreaming && openNewChannelModalWithPlatform(activeProfile.id, "instagram")}
                      disabled={isStreaming}
                      className="broadcast-pill-btn broadcast-pill-btn--instagram"
                      title="Add Instagram Channel"
                    >
                      <Plus size={16} className="broadcast-pill-btn__plus" aria-hidden="true" />
                      <PlatformBadgeIcon platform="instagram" size={16} />
                      <span>Instagram</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => !isStreaming && openNewChannelModalWithPlatform(activeProfile.id, "tiktok")}
                      disabled={isStreaming}
                      className="broadcast-pill-btn broadcast-pill-btn--tiktok"
                      title="Add TikTok Channel"
                    >
                      <Plus size={16} className="broadcast-pill-btn__plus" aria-hidden="true" />
                      <PlatformBadgeIcon platform="tiktok" size={16} />
                      <span>TikTok</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => !isStreaming && openNewChannelModalWithPlatform(activeProfile.id, "twitch")}
                      disabled={isStreaming}
                      className="broadcast-pill-btn broadcast-pill-btn--twitch"
                      title="Add Twitch Channel"
                    >
                      <Plus size={16} className="broadcast-pill-btn__plus" aria-hidden="true" />
                      <PlatformBadgeIcon platform="twitch" size={16} />
                      <span>Twitch</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => !isStreaming && openNewChannelModalWithPlatform(activeProfile.id, "custom")}
                      disabled={isStreaming}
                      className="broadcast-pill-btn broadcast-pill-btn--rtmp"
                      title="Add Custom RTMP Channel"
                    >
                      <Plus size={16} className="broadcast-pill-btn__plus" aria-hidden="true" />
                      <Link2 size={14} />
                      <span>RTMP</span>
                    </button>
                  </div>
                </div>}
              </div>

            </>
          )}
        </main>
      </div>
      {allocation.allowed && (
        <MultistreamUsagePanel
          usage={usageInfo}
          unlimited={Boolean(getLastServerMultistreamQuota()?.unlimited)}
          onAddHours={handleAddHours}
          renderPlatformIcon={(platform) => <PlatformBadgeIcon platform={platform as BroadcastPlatform} size={24} />}
        />
      )}
      </div>

      {/* ── MODAL: ADD / EDIT PROFILE ── */}
      {showPersonModal && (
        <ModalDialog
          icon={<Users size={26} />}
          title={editingPerson ? "Edit profile" : "Create profile"}
          onClose={requestCloseForm}
          closeOnBackdrop={false}
          onSubmit={handleSavePerson}
          extra={
            <div className="broadcast-modal-form">
              <div className="broadcast-form-group">
                <label className="broadcast-form-label" htmlFor="broadcast-profile-name">Profile name</label>
                <input
                  id="broadcast-profile-name"
                  type="text"
                  placeholder="e.g. Sunday Service or Youth Ministry"
                  value={personNameInput}
                  onChange={(e) => { setPersonNameInput(e.target.value); setFormDirty(true); setFormError(null); }}
                  className="broadcast-form-input"
                  aria-invalid={formError?.field === "name"}
                  aria-describedby={formError?.field === "name" ? "broadcast-profile-name-error" : undefined}
                  autoFocus
                />
                {fieldError("name", "broadcast-profile-name-error")}
              </div>

              <div className="broadcast-form-group">
                <span className="broadcast-form-label" id="broadcast-badge-color">Badge color</span>
                <div className="broadcast-color-picker" role="group" aria-labelledby="broadcast-badge-color">
                  {BADGE_COLORS.map(({ value: c, name }) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => { setPersonColorInput(c); setFormDirty(true); }}
                      className={`broadcast-color-swatch ${personColorInput === c ? "broadcast-color-swatch--active" : ""}`}
                      style={{ background: c }}
                      aria-label={name}
                      title={name}
                      aria-pressed={personColorInput === c}
                    />
                  ))}
                </div>
              </div>
              {formNotice}
            </div>
          }
          actions={[
            { label: "Cancel", onClick: closeForms, variant: "ghost" },
            { label: "Save profile", onClick: handleSavePerson, variant: "primary" },
          ]}
        />
      )}

      {/* ── MODAL: ADD / EDIT CHANNEL ── */}
      {showChannelModal && (
        <ModalDialog
          icon={<Radio size={26} />}
          title={editingChannel?.channel ? "Edit channel" : "Add channel"}
          onClose={requestCloseForm}
          closeOnBackdrop={false}
          onSubmit={() => void handleSaveChannel()}
          width={520}
          extra={
            <div className="broadcast-modal-form">
              <div className="broadcast-form-group">
                <label className="broadcast-form-label" htmlFor="broadcast-channel-platform">Platform</label>
                <div className="broadcast-form-select-wrap">
                  <select
                    id="broadcast-channel-platform"
                    value={channelPlatformInput}
                    onChange={(e) => handleChannelPlatformChange(e.target.value as BroadcastPlatform)}
                    className="broadcast-form-select"
                  >
                    <option value="youtube">YouTube</option>
                    <option value="facebook">Facebook</option>
                    <option value="instagram">Instagram</option>
                    <option value="tiktok">TikTok</option>
                    <option value="kick">Kick</option>
                    <option value="twitch">Twitch</option>
                    <option value="custom">Custom RTMP Server</option>
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </div>
              </div>

              <div className="broadcast-form-group">
                <label className="broadcast-form-label" htmlFor="broadcast-channel-name">Channel name</label>
                <input
                  id="broadcast-channel-name"
                  autoFocus={!focusStreamKey}
                  type="text"
                  placeholder="e.g. Church Main YouTube"
                  value={channelNameInput}
                  onChange={(e) => { setChannelNameInput(e.target.value); setFormDirty(true); setFormError(null); }}
                  className="broadcast-form-input"
                  aria-invalid={formError?.field === "name"}
                  aria-describedby={formError?.field === "name" ? "broadcast-channel-name-error" : undefined}
                />
                {fieldError("name", "broadcast-channel-name-error")}
              </div>

              <div className="broadcast-form-group">
                <div className="broadcast-form-label-row">
                  <label className="broadcast-form-label" htmlFor="broadcast-channel-key">Stream key</label>
                  <button
                    type="button"
                    onClick={() => setShowKeyInModal((v) => !v)}
                    className="broadcast-form-toggle-link"
                    aria-label={showKeyInModal ? "Hide stream key" : "Show stream key"}
                  >
                    {showKeyInModal ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{showKeyInModal ? "Hide" : "Show"}</span>
                  </button>
                </div>
                <input
                  id="broadcast-channel-key"
                  autoFocus={focusStreamKey}
                  autoComplete="off"
                  spellCheck={false}
                  type={showKeyInModal ? "text" : "password"}
                  placeholder="Paste your stream key"
                  value={channelKeyInput}
                  onChange={(e) => { setChannelKeyInput(e.target.value); setFormDirty(true); }}
                  className="broadcast-form-input font-mono"
                />

                {PLATFORM_KEY_GUIDES[channelPlatformInput] && (
                  <div className="broadcast-key-guide">
                    <div className="broadcast-key-guide__text">
                      <strong className="broadcast-key-guide__label">How to get this key:</strong>{" "}
                      <span>{PLATFORM_KEY_GUIDES[channelPlatformInput].instructions}</span>
                    </div>
                    {PLATFORM_KEY_GUIDES[channelPlatformInput].url && (
                      <button
                        type="button"
                        onClick={() => handleOpenExternalLink(PLATFORM_KEY_GUIDES[channelPlatformInput].url!)}
                        className="broadcast-key-guide__link"
                      >
                        <span>{PLATFORM_KEY_GUIDES[channelPlatformInput].actionLabel}</span>
                        <ExternalLink size={12} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {channelPlatformInput === "youtube" && (
                <div className="broadcast-form-group">
                  <label className="broadcast-form-label" htmlFor="broadcast-channel-server">YouTube server</label>
                  <div className="broadcast-form-select-wrap">
                    <select
                      id="broadcast-channel-server"
                      value={channelServerInput || "auto"}
                      onChange={(e) => { setChannelServerInput(e.target.value); setFormDirty(true); }}
                      className="broadcast-form-select"
                      aria-describedby="broadcast-channel-server-hint"
                    >
                      <option value="auto">Auto (recommended)</option>
                      <option value="Primary YouTube ingest server">Primary YouTube ingest server</option>
                      <option value="Backup YouTube ingest server">Backup YouTube ingest server</option>
                      <optgroup label="Older connection type (RTMP)">
                        <option value="Primary YouTube ingest server (legacy RTMP)">Primary YouTube ingest server (RTMP)</option>
                        <option value="Backup YouTube ingest server (legacy RTMP)">Backup YouTube ingest server (RTMP)</option>
                      </optgroup>
                    </select>
                    <ChevronDown size={14} aria-hidden="true" />
                  </div>
                  <span id="broadcast-channel-server-hint" className="broadcast-form-hint">
                    Leave this on Auto unless your stream will not connect.
                  </span>
                </div>
              )}

              {(channelPlatformInput === "custom" || channelPlatformInput === "tiktok") && (
                <div className="broadcast-form-group">
                  <label className="broadcast-form-label" htmlFor="broadcast-channel-address">Server address</label>
                  <input
                    id="broadcast-channel-address"
                    type="text"
                    placeholder={channelPlatformInput === "tiktok" ? "Paste the Server URL from TikTok" : `e.g. ${EXAMPLE_SERVER}`}
                    value={channelServerInput}
                    onChange={(e) => { setChannelServerInput(e.target.value); setFormDirty(true); setFormError(null); }}
                    className="broadcast-form-input font-mono"
                    spellCheck={false}
                    aria-invalid={formError?.field === "server"}
                    aria-describedby={formError?.field === "server" ? "broadcast-channel-address-error" : undefined}
                  />
                  {fieldError("server", "broadcast-channel-address-error")}
                  {channelPlatformInput === "tiktok" && (
                    <span className="broadcast-form-hint">If you leave this empty, TikTok&rsquo;s usual address is used.</span>
                  )}
                </div>
              )}
              {formNotice}
            </div>
          }
          actions={[
            { label: "Cancel", onClick: closeForms, variant: "ghost" },
            { label: "Save channel", onClick: () => void handleSaveChannel(), variant: "primary" },
          ]}
        />
      )}

      {/* ── MODAL: OBS WEBSOCKET SETTINGS ── */}
      {showObsSettingsModal && (
        <ModalDialog
          icon={<Settings size={26} />}
          iconBusy={obsTestingConnection}
          title="OBS connection"
          closeOnBackdrop={false}
          onSubmit={() => void handleTestObsConnection()}
          onClose={() => setShowObsSettingsModal(false)}
          extra={
            <div className="broadcast-modal-form">
              <div className="broadcast-form-group">
                <label className="broadcast-form-label" htmlFor="broadcast-obs-url">OBS address</label>
                <input
                  id="broadcast-obs-url"
                  autoFocus
                  spellCheck={false}
                  type="text"
                  placeholder="ws://localhost:4455"
                  value={obsWsUrlInput}
                  onChange={(e) => setObsWsUrlInput(e.target.value)}
                  className="broadcast-form-input font-mono"
                />
                <span className="broadcast-form-hint">Usually ws://localhost:4455 when OBS is on this computer.</span>
              </div>

              <div className="broadcast-form-group">
                <div className="broadcast-form-label-row">
                  <label className="broadcast-form-label" htmlFor="broadcast-obs-password">Password (optional)</label>
                  <button
                    type="button"
                    onClick={() => setShowObsPassword((v) => !v)}
                    className="broadcast-form-toggle-link"
                    aria-label={showObsPassword ? "Hide password" : "Show password"}
                  >
                    {showObsPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{showObsPassword ? "Hide" : "Show"}</span>
                  </button>
                </div>
                <input
                  id="broadcast-obs-password"
                  autoComplete="off"
                  type={showObsPassword ? "text" : "password"}
                  placeholder="Leave empty if OBS has no password"
                  value={obsWsPasswordInput}
                  onChange={(e) => setObsWsPasswordInput(e.target.value)}
                  className="broadcast-form-input font-mono"
                />
              </div>

              {obsSettingsError ? (
                <ModalNotice tone="danger" icon={<AlertTriangle size={16} />}>{obsSettingsError}</ModalNotice>
              ) : (
                <ModalNotice tone="info" icon={<Info size={14} />}>
                  In OBS, open <strong>Tools → WebSocket Server Settings</strong> and tick <strong>Enable WebSocket server</strong>. The password is there too.
                </ModalNotice>
              )}
            </div>
          }
          actions={[
            { label: "Cancel", onClick: () => setShowObsSettingsModal(false), variant: "ghost" },
            {
              label: obsTestingConnection ? "Connecting…" : "Connect and save",
              onClick: () => void handleTestObsConnection(),
              variant: "primary",
              disabled: obsTestingConnection,
              icon: obsTestingConnection ? <Loader2 size={14} className="spin" /> : undefined,
            },
          ]}
        >
          MakeChurchEazy uses this connection to put your stream key into OBS for you.
        </ModalDialog>
      )}

      {/* ── CONFIRM: REMOVE PROFILE / CHANNEL ── */}
      {pendingRemoval && (
        <ModalDialog
          tone="danger"
          icon={<Trash2 size={26} />}
          title={pendingRemoval.kind === "profile" ? "Delete this profile?" : "Remove this channel?"}
          onClose={() => setPendingRemoval(null)}
          extra={isStreaming ? (
            <ModalNotice tone="danger" icon={<AlertTriangle size={16} />}>{LIVE_EDIT_BLOCKED}</ModalNotice>
          ) : removalInObs ? (
            <ModalNotice icon={<AlertTriangle size={16} />}>OBS is set to stream here right now.</ModalNotice>
          ) : undefined}
          actions={[
            { label: "Cancel", onClick: () => setPendingRemoval(null), variant: "ghost", autoFocus: true },
            pendingRemoval.kind === "profile"
              ? {
                  label: "Delete profile",
                  variant: "danger",
                  disabled: isStreaming,
                  onClick: () => {
                    const { profile } = pendingRemoval;
                    setPendingRemoval(null);
                    confirmDeletePerson(profile);
                  },
                }
              : {
                  label: "Remove channel",
                  variant: "danger",
                  disabled: isStreaming,
                  onClick: () => {
                    const { personId, channel } = pendingRemoval;
                    setPendingRemoval(null);
                    void confirmDeleteChannel(personId, channel);
                  },
                },
          ]}
        >
          {pendingRemoval.kind === "profile"
            ? <>&ldquo;{pendingRemoval.profile.nickname}&rdquo;{removalChannels > 0 && <>, its {removalChannels === 1 ? "channel" : `${removalChannels} channels`} and the saved stream {removalChannels === 1 ? "key" : "keys"}</>} will be deleted. This can&rsquo;t be undone.</>
            : <>&ldquo;{pendingRemoval.channel.name}&rdquo; and its saved stream key will be removed from this profile. This can&rsquo;t be undone.</>}
        </ModalDialog>
      )}

      {/* ── CONFIRM: DISCARD TYPED CHANGES ── */}
      {confirmDiscard && (
        <ModalDialog
          tone="warning"
          icon={<AlertTriangle size={26} />}
          title="Discard your changes?"
          zIndex={20010}
          onClose={() => setConfirmDiscard(false)}
          actions={[
            { label: "Keep editing", variant: "ghost", autoFocus: true, onClick: () => setConfirmDiscard(false) },
            { label: "Discard changes", variant: "danger", onClick: closeForms },
          ]}
        >
          What you typed has not been saved.
        </ModalDialog>
      )}

      {/* ── WARNING: OBS STILL HOLDS WHAT WAS JUST REMOVED ── */}
      {staleInObs !== null && (
        <ModalDialog
          tone="warning"
          icon={<AlertTriangle size={26} />}
          title={`OBS is still set to “${staleInObs}”`}
          onClose={() => setStaleInObs(null)}
          actions={deliveryCount > 0 && activeProfile
            ? [
                { label: "Not now", variant: "ghost", onClick: () => setStaleInObs(null) },
                {
                  label: `Send ${activeProfile.nickname} to OBS`,
                  variant: "primary",
                  autoFocus: true,
                  onClick: () => {
                    setStaleInObs(null);
                    void handleApplyActivePersonToObs();
                  },
                },
              ]
            : [{ label: "OK", variant: "primary", autoFocus: true, onClick: () => setStaleInObs(null) }]}
        >
          {deliveryCount > 0 && activeProfile
            ? "If you start streaming in OBS now, it will still go to the account you removed. Send another profile to replace it."
            : "If you start streaming in OBS now, it will still go to the account you removed. Add a channel with a stream key, then send it to OBS."}
        </ModalDialog>
      )}

      {/* ── MODAL: HOW IT WORKS ── */}
      <BroadcastHowItWorksModal
        open={showHowItWorksModal}
        onClose={() => setShowHowItWorksModal(false)}
        allocation={allocation}
        onOpenUpgrade={() => {
          setShowHowItWorksModal(false);
          setShowUpgradeModal(true);
        }}
      />

      {/* ── MODAL: FREE PLAN LIMIT ── */}
      <PlanLimitModal
        open={planLimit !== null}
        onClose={() => setPlanLimit(null)}
        title={planLimit?.title ?? ""}
        message={planLimit?.message ?? ""}
        requiredPlan="basic"
        reason={planLimit?.reason}
      />

      {/* ── MODAL: UPGRADE ── */}
      {showUpgradeModal && (
        <UpgradeModal
          open={showUpgradeModal}
          onClose={() => setShowUpgradeModal(false)}
        />
      )}
    </div>
  );
}
