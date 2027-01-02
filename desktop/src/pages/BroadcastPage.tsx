import i18n from "../i18n";
import { useTranslation } from "react-i18next";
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
import WatchTutorialButton from "../components/WatchTutorialButton";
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
  { value: "#EF4444", get name() { return i18n.t("ui.red"); } },
  { value: "#10B981", get name() { return i18n.t("ui.green"); } },
  { value: "#F59E0B", get name() { return i18n.t("ui.amber"); } },
  { value: "#6366F1", get name() { return i18n.t("ui.indigo"); } },
  { value: "#8B5CF6", get name() { return i18n.t("ui.purple"); } },
  { value: "#EC4899", get name() { return i18n.t("ui.pink"); } },
  { value: "#3B82F6", get name() { return i18n.t("ui.blue"); } },
];

const EXAMPLE_SERVER = "rtmp://custom.server.com/live";
const liveEditBlocked = () => i18n.t("ui.liveEditBlocked");

const defaultChannelName = (nickname: string | undefined, platform: BroadcastPlatform) => {
  const label = PLATFORM_INFO[platform]?.label || platform;
  return nickname ? `${nickname} (${label})` : label;
};

/** What to tell the person when OBS refuses the connection. */
function describeObsFailure(err: unknown): string {
  const raw = (err as { message?: string })?.message || "";
  if (/auth|password/i.test(raw)) return i18n.t("ui.obsDidNotAcceptThePasswordCopy");
  if (/invalid url|not a valid url|protocol/i.test(raw)) return i18n.t("ui.thatAddressDoesNotLookRightIt");
  return i18n.t("ui.couldNotReachObsCheckThatObs");
}

const readObsSetting = (key: string, fallback: string) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};

export default function BroadcastPage() {
  const { t: tr } = useTranslation();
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
      title: what === "profile" ? tr("ui.oneProfileOnTheFreePlan") : tr("ui.multistreamIsAPaidFeature"),
      message: what === "profile"
        ? tr("ui.theFreePlanIncludesOneStreamingProfile")
        : tr("ui.theFreePlanStreamsToOneChannel"),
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
      showToast(tr("ui.thisMonthSMultiStreamHoursAre"), "error");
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
            showToast(res.warning ? res.message : tr("ui.selectedAndSentItToObs", { nickname: profile.nickname }), res.warning ? "info" : "success");
          } else {
            setObsConnected(dockObsClient.isConnected);
            showToast(
              tr("ui.selected", { nickname: profile.nickname, message: res.message }),
              "error",
            );
          }
        } catch (err: unknown) {
          setObsConnected(dockObsClient.isConnected);
          const msg = (err as { message?: string })?.message || "Connection refused";
          showToast(tr("ui.couldNotConnectToObs", { msg }), "error");
        } finally {
          setIsSyncing(false);
        }
      } else {
        showToast(tr("ui.selectedProfile", { nickname: profile.nickname }), "info");
      }
    },
    [showToast],
  );

  const handleConnectObsDirectly = useCallback(async () => {
    if (obsConnected) {
      showToast(tr("ui.obsStudioIsAlreadyConnectedAndReady"), "info");
      return;
    }
    setIsConnectingObs(true);
    showToast(tr("ui.connectingToObsStudio"), "info");
    try {
      const res = await ensureObsConnected();
      if (res.connected) {
        setObsConnected(true);
        showToast(tr("ui.connectedToObsStudio"), "success");
      } else {
        showToast(
          tr("ui.couldNotConnectToObsMakeSure"),
          "error",
        );
      }
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || "Connection refused";
      showToast(tr("ui.obsConnectionError", { msg }), "error");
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
      showToast(tr("ui.connectedToObs"), "success");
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
      showToast(tr("ui.pleaseCreateOrSelectAProfileFirst"), "error");
      return;
    }
    if (activeProfile.channels.length === 0) {
      showToast(tr("ui.pleaseAddAtLeastOneChannelTo"), "error");
      return;
    }

    setIsSyncing(true);
    try {
      if (!dockObsClient.isConnected) {
        showToast(tr("ui.connectingToObsStudio"), "info");
      }
      const res = await syncProfileToObs(activeProfile, dockObsClient, store);
      if (res.success) {
        setObsConnected(true);
        showToast(res.message, res.warning ? "info" : "success");
      } else {
        showToast(res.message, "error");
      }
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || i18n.t("ui.unknownError");
      showToast(tr("ui.couldNotSendThisProfileToObs", { msg }), "error");
    } finally {
      setIsSyncing(false);
    }
  }, [activeProfile, showToast, store]);

  const handleApplyChannelToObs = useCallback(
    async (channel: BroadcastChannel, nickname?: string) => {
      if (!channel.streamKey.trim()) {
        showToast(
          tr("ui.streamKeyForIsEmptyPleaseEnter", { name: channel.name }),
          "error",
        );
        return;
      }
      setIsSyncing(true);
      try {
        if (!dockObsClient.isConnected) {
          showToast(tr("ui.connectingToObsStudio"), "info");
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
        const msg = (err as { message?: string })?.message || i18n.t("ui.unknownError");
        showToast(tr("ui.couldNotSendThisChannelToObs", { msg }), "error");
      } finally {
        setIsSyncing(false);
      }
    },
    [activeProfile?.id, showToast],
  );

  const handleToggleStream = useCallback(async () => {
    if (!dockObsClient.isConnected) {
      showToast(tr("ui.connectingToObsStudio"), "info");
      const conn = await ensureObsConnected();
      if (!conn.connected) {
        showToast(
          tr("ui.couldNotConnectToObsPleaseEnsure"),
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
        showToast(tr("ui.stoppedLiveStream"), "info");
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
            showToast(tr("ui.live", { message: syncRes.message }), "info");
            return;
          }
        }
        await dockObsClient.startStream();
        setIsStreaming(true);
        showToast(tr("ui.liveStreamStartedInObs"), "success");
      }
    } catch (err: unknown) {
      console.error("[BroadcastPage] Stream toggle error:", err);
      const channels = activeProfile?.channels.filter((channel) => channel.enabled && channel.streamKey.trim()) || [];
      if (channels.length > 1) {
        void reportMultistreamError({
          stage: "obs_stream",
          code: "OBS_STREAM_TOGGLE_FAILED",
          message: i18n.t("ui.obsMultiStreamFailed"),
          profileName: activeProfile?.nickname || activeProfile?.name || "",
          channels: channels.map((channel) => ({ name: channel.name, platform: channel.platform })),
        });
      }
      showToast(tr("ui.failedToStartStopStreamInObs"), "error");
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
      setFormError({ field: "name", text: tr("ui.enterAProfileName") });
      return;
    }
    if (isStreaming) {
      setFormError({ field: "form", text: liveEditBlocked() });
      return;
    }
    if (editingPerson) {
      updatePersonProfile(editingPerson.id, { name, nickname: name, color: personColorInput });
      showToast(tr("ui.savedProfile", { name }), "success");
    } else {
      addPersonProfile(name, name, personColorInput);
      showToast(tr("ui.createdProfile", { name }), "success");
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
    showToast(tr("ui.deletedProfile", { nickname: p.nickname }), "info");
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
      setFormError({ field: "name", text: tr("ui.enterAChannelName") });
      return;
    }
    const typedServer = channelPlatformInput === "custom" || (channelPlatformInput === "tiktok" && server);
    if (typedServer && (!/^rtmps?:\/\/[^\s/]+/i.test(server) || server === EXAMPLE_SERVER)) {
      setFormError({ field: "server", text: tr("ui.pasteTheServerAddressYouWereGiven") });
      return;
    }
    if (isStreaming) {
      setFormError({ field: "form", text: liveEditBlocked() });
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
          showToast(tr("ui.savedAddAStreamKeyBeforeThis", { name }), "info");
          return;
        }
        if (!switchedOn) {
          showToast(tr("ui.savedTurnItOnToIncludeIt", { name }), "info");
          return;
        }
        showToast(
          res.warning
            ? res.message
            : isEditing
            ? tr("ui.updatedAndSentItToObs", { name })
            : tr("ui.addedAndSentItToObs", { name }),
          res.warning ? "info" : "success",
        );
      } else {
        setObsConnected(dockObsClient.isConnected);
        showToast(
          tr("ui.channelSaved", { message: res.message }),
          "error",
        );
      }
    } catch (err: unknown) {
      setObsConnected(dockObsClient.isConnected);
      const msg = (err as { message?: string })?.message || "Connection refused";
      showToast(
        tr("ui.channelSavedButFailedToConnectTo", { msg }),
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
        showToast(res.warning ? res.message : tr("ui.channelAndObsUpdated", { actionLabel }), res.warning ? "info" : "success");
      } else {
        setObsConnected(dockObsClient.isConnected);
        showToast(tr("ui.channel", { actionLabel, message: res.message }), "error");
      }
    } catch (err: unknown) {
      setObsConnected(dockObsClient.isConnected);
      const msg = (err as { message?: string })?.message || "Connection refused";
      showToast(tr("ui.couldNotConnectToObs", { msg }), "error");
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
    showToast(tr("ui.removedChannel", { name: ch.name }), "info");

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
        showToast(tr("ui.couldNotConnectToObs", { msg }), "error");
      }
    }
    if (wasInObs && !replaced) setStaleInObs(ch.name);
  };

  const profileMenuItems = (p: BroadcastPersonProfile) => [
    { label: tr("ui.editProfile"), icon: <Pencil size={14} />, onSelect: () => openEditPersonModal(p) },
    ...(store.profiles.length > 1
      ? [{ label: tr("ui.deleteProfile"), icon: <Trash2 size={14} />, danger: true, divider: true, onSelect: () => handleDeletePerson(p) }]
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
            <span className="broadcast-live-badge">{tr("ui.liveOnAir")}</span>
            <span className="broadcast-live-timecode">{streamTimecode}</span>
            <span className="broadcast-live-lock-note">
              {tr("ui.profilesAndChannelsAreLockedWhileYou")}
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleStream}
            className="broadcast-stop-stream-btn"
            title={tr("ui.stopStreamInObs")}
          >
            <Square size={13} fill="#FFFFFF" />
            <span>{tr("ui.stopStream")}</span>
          </button>
        </div>
      )}

      <div className="broadcast-hero-banner">
        <h1 className="app-page__title">{tr("ui.multiStream")}</h1>
        <div className="app-page__actions">
          <WatchTutorialButton page="multistream" size="compact" />
          <button
            type="button"
            onClick={() => setShowHowItWorksModal(true)}
            className="broadcast-hero-how-it-works-btn"
            title={tr("ui.learnHowMultiPlatformStreamingWorks")}
          >
            <HelpCircle size={13} />
            <span>{tr("ui.howItWorks")}</span>
          </button>
        </div>
      </div>

      {multistreamLocked && (
        <div className="broadcast-free-notice" role="status">
          <span className="broadcast-free-notice__tag">{tr("ui.freePlan")}</span>
          <span className="broadcast-free-notice__text">
            {tr("ui.youCanStreamTo")} <strong>{tr("ui.oneChannel")}</strong> {tr("ui.straightFromObsMultistreamToSeveralPlatforms")}
          </span>
          <button type="button" className="broadcast-free-notice__cta" onClick={() => showMultistreamLimit("channel")}>
            {tr("ui.unlockMultistream")}
          </button>
        </div>
      )}

      {!obsChecking && !obsConnected && (
        <div className="app-banner app-banner--warning broadcast-obs-banner" role="alert">
          <div className="app-banner__content">
            <AlertTriangle size={16} />
            <span>
              {tr("ui.couldnTReachObsOpenObsStudio")}
            </span>
          </div>
          <button type="button" className="app-btn" onClick={() => void connectObsOnVisit()}>{tr("ui.tryAgain")}</button>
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
            <h2 className="broadcast-panel-title">{tr("ui.profiles")}</h2>
            <button
              type="button"
              onClick={openNewPersonModal}
              disabled={isStreaming}
              className="broadcast-add-profile-btn"
              title={isStreaming ? tr("ui.cannotAddProfileWhileStreamingLive") : tr("ui.createNewStreamingProfile")}
            >
              <Plus size={15} />
              <span className="broadcast-add-profile-btn__label-full">{tr("ui.addProfile")}</span>
              <span className="broadcast-add-profile-btn__label-short">{tr("ui.add")}</span>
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
                      {tr("ui.nChannels", { count: p.channels.length })}
                    </div>
                  </div>

                  </button>
                  <ActionMenu
                    className="broadcast-icon-btn-dots"
                    ariaLabel={tr("ui.optionsFor", { nickname: p.nickname })}
                    title={isStreaming ? tr("ui.youCanTChangeProfilesWhileLive") : undefined}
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
                        aria-label={tr("ui.editProfile")}
                        title={isStreaming ? tr("ui.youCanTChangeProfilesWhileLive") : tr("ui.editProfile")}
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
                      <span className="broadcast-obs-status-text">{tr("ui.connectedToObs2")}</span>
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
                        {obsChecking || isConnectingObs ? tr("ui.connectingToObs") : tr("ui.connectToObs")}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="broadcast-obs-settings-btn"
                    aria-label={tr("ui.obsConnectionSettings")}
                    title={isStreaming ? tr("ui.youCanTChangeTheObsConnection") : tr("ui.obsConnectionSettings")}
                    disabled={isStreaming}
                    onClick={openObsSettings}
                  >
                    <Settings size={16} />
                  </button>

                  <ActionMenu
                    className="broadcast-manage-profile-btn"
                    title={isStreaming ? tr("ui.youCanTChangeProfilesWhileLive") : undefined}
                    disabled={isStreaming}
                    items={profileMenuItems(activeProfile)}
                  >
                    <span>{tr("ui.profileSettings")}</span>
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
                    <h4 className="broadcast-empty-title">{tr("ui.addYourFirstChannel")}</h4>
                    <p className="broadcast-empty-subtitle">{tr("ui.addThePlatformYouStreamToYou")}</p>
                    <button
                      type="button"
                      className="app-btn app-btn--primary broadcast-empty-add-btn"
                      onClick={() => !isStreaming && openNewChannelModalWithPlatform(activeProfile.id, "youtube")}
                      disabled={isStreaming}
                      data-testid="broadcast-add-first-channel"
                    >
                      <Plus size={16} aria-hidden="true" />
                      <span>{tr("ui.addChannel")}</span>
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
                                  aria-label={tr("ui.edit2", { name: ch.name })} onClick={() => openEditChannelModal(activeProfile.id, ch)}><Pencil size={15} /></button>
                              </div>
                              <span className={`broadcast-destination-status broadcast-destination-status--${status?.tone ?? "muted"}`}><i aria-hidden="true" />{status?.text}</span>
                            </div>
                          </div>
                          <div className="broadcast-destination-actions">
                            {!hasKey && <button type="button" className="app-btn" disabled={isStreaming || isSyncing}
                              onClick={() => openEditChannelModal(activeProfile.id, ch, true)}>{tr("ui.addKey")}</button>}
                            <button type="button" role="switch" aria-checked={ch.enabled} aria-label={tr("ui.enable", { name: ch.name })}
                              className={`broadcast-channel-toggle ${ch.enabled ? "broadcast-channel-toggle--checked" : ""}`}
                              disabled={isStreaming || isSyncing} onClick={() => handleToggleChannelEnabled(activeProfile.id, ch.id)}>
                              <span className="broadcast-channel-toggle-thumb" />
                            </button>
                            <ActionMenu
                              className="broadcast-destination-menu"
                              ariaLabel={tr("ui.optionsFor2", { name: ch.name })}
                              disabled={isStreaming || isSyncing}
                              items={[
                                { label: tr("ui.editChannel"), icon: <Pencil size={14} />, onSelect: () => openEditChannelModal(activeProfile.id, ch) },
                                { label: tr("ui.replaceStreamKey"), icon: <Key size={14} />, onSelect: () => openEditChannelModal(activeProfile.id, ch, true) },
                                { label: tr("ui.sendThisChannelToObs"), icon: <RefreshCw size={14} />, disabled: !hasKey, onSelect: () => void handleApplyChannelToObs(ch, activeProfile.nickname) },
                                { label: tr("ui.moveUp"), icon: <ArrowUp size={14} />, divider: true, disabled: index === 0, onSelect: () => { moveChannel(activeProfile.id, ch.id, "up"); } },
                                { label: tr("ui.moveDown"), icon: <ArrowDown size={14} />, disabled: index === activeProfile.channels.length - 1, onSelect: () => { moveChannel(activeProfile.id, ch.id, "down"); } },
                                { label: tr("ui.removeChannel"), icon: <Trash2 size={14} />, divider: true, danger: true, onSelect: () => handleDeleteChannel(activeProfile.id, ch) },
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
                  <span className="broadcast-add-another-label">{tr("ui.addAnotherChannel")}</span>
                  <div className="broadcast-add-another-buttons">
                    <button
                      type="button"
                      onClick={() => !isStreaming && openNewChannelModalWithPlatform(activeProfile.id, "youtube")}
                      disabled={isStreaming}
                      className="broadcast-pill-btn broadcast-pill-btn--youtube"
                      title={tr("ui.addYoutubeChannel")}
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
                      title={tr("ui.addFacebookChannel")}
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
                      title={tr("ui.addInstagramChannel")}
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
                      title={tr("ui.addTiktokChannel")}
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
                      title={tr("ui.addTwitchChannel")}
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
                      title={tr("ui.addCustomRtmpChannel")}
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
          title={editingPerson ? tr("ui.editProfile") : tr("ui.createProfile")}
          onClose={requestCloseForm}
          closeOnBackdrop={false}
          onSubmit={handleSavePerson}
          extra={
            <div className="broadcast-modal-form">
              <div className="broadcast-form-group">
                <label className="broadcast-form-label" htmlFor="broadcast-profile-name">{tr("ui.profileName")}</label>
                <input
                  id="broadcast-profile-name"
                  type="text"
                  placeholder={tr("ui.eGSundayServiceOrYouthMinistry")}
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
                <span className="broadcast-form-label" id="broadcast-badge-color">{tr("ui.badgeColor2")}</span>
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
            { label: tr("ui.cancel"), onClick: closeForms, variant: "ghost" },
            { label: tr("ui.saveProfile"), onClick: handleSavePerson, variant: "primary" },
          ]}
        />
      )}

      {/* ── MODAL: ADD / EDIT CHANNEL ── */}
      {showChannelModal && (
        <ModalDialog
          icon={<Radio size={26} />}
          title={editingChannel?.channel ? tr("ui.editChannel") : tr("ui.addChannel")}
          onClose={requestCloseForm}
          closeOnBackdrop={false}
          onSubmit={() => void handleSaveChannel()}
          width={520}
          extra={
            <div className="broadcast-modal-form">
              <div className="broadcast-form-group">
                <label className="broadcast-form-label" htmlFor="broadcast-channel-platform">{tr("ui.platform")}</label>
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
                    <option value="kick">{tr("ui.kick")}</option>
                    <option value="twitch">Twitch</option>
                    <option value="custom">{tr("ui.customRtmpServer")}</option>
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </div>
              </div>

              <div className="broadcast-form-group">
                <label className="broadcast-form-label" htmlFor="broadcast-channel-name">{tr("ui.channelName")}</label>
                <input
                  id="broadcast-channel-name"
                  autoFocus={!focusStreamKey}
                  type="text"
                  placeholder={tr("ui.eGChurchMainYoutube")}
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
                  <label className="broadcast-form-label" htmlFor="broadcast-channel-key">{tr("ui.streamKey")}</label>
                  <button
                    type="button"
                    onClick={() => setShowKeyInModal((v) => !v)}
                    className="broadcast-form-toggle-link"
                    aria-label={showKeyInModal ? tr("ui.hideStreamKey") : tr("ui.showStreamKey")}
                  >
                    {showKeyInModal ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{showKeyInModal ? tr("ui.hide") : tr("ui.show")}</span>
                  </button>
                </div>
                <input
                  id="broadcast-channel-key"
                  autoFocus={focusStreamKey}
                  autoComplete="off"
                  spellCheck={false}
                  type={showKeyInModal ? "text" : "password"}
                  placeholder={tr("ui.pasteYourStreamKey")}
                  value={channelKeyInput}
                  onChange={(e) => { setChannelKeyInput(e.target.value); setFormDirty(true); }}
                  className="broadcast-form-input font-mono"
                />

                {PLATFORM_KEY_GUIDES[channelPlatformInput] && (
                  <div className="broadcast-key-guide">
                    <div className="broadcast-key-guide__text">
                      <strong className="broadcast-key-guide__label">{tr("ui.howToGetThisKey")}</strong>{" "}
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
                  <label className="broadcast-form-label" htmlFor="broadcast-channel-server">{tr("ui.youtubeServer")}</label>
                  <div className="broadcast-form-select-wrap">
                    <select
                      id="broadcast-channel-server"
                      value={channelServerInput || "auto"}
                      onChange={(e) => { setChannelServerInput(e.target.value); setFormDirty(true); }}
                      className="broadcast-form-select"
                      aria-describedby="broadcast-channel-server-hint"
                    >
                      <option value="auto">{tr("ui.autoRecommended")}</option>
                      <option value="Primary YouTube ingest server">{tr("ui.primaryYoutubeIngestServer")}</option>
                      <option value="Backup YouTube ingest server">{tr("ui.backupYoutubeIngestServer")}</option>
                      <optgroup label={tr("ui.olderConnectionTypeRtmp")}>
                        <option value="Primary YouTube ingest server (legacy RTMP)">{tr("ui.primaryYoutubeIngestServerRtmp")}</option>
                        <option value="Backup YouTube ingest server (legacy RTMP)">{tr("ui.backupYoutubeIngestServerRtmp")}</option>
                      </optgroup>
                    </select>
                    <ChevronDown size={14} aria-hidden="true" />
                  </div>
                  <span id="broadcast-channel-server-hint" className="broadcast-form-hint">
                    {tr("ui.leaveThisOnAutoUnlessYourStream")}
                  </span>
                </div>
              )}

              {(channelPlatformInput === "custom" || channelPlatformInput === "tiktok") && (
                <div className="broadcast-form-group">
                  <label className="broadcast-form-label" htmlFor="broadcast-channel-address">{tr("ui.serverAddress")}</label>
                  <input
                    id="broadcast-channel-address"
                    type="text"
                    placeholder={channelPlatformInput === "tiktok" ? tr("ui.pasteTheServerUrlFromTiktok") : `e.g. ${EXAMPLE_SERVER}`}
                    value={channelServerInput}
                    onChange={(e) => { setChannelServerInput(e.target.value); setFormDirty(true); setFormError(null); }}
                    className="broadcast-form-input font-mono"
                    spellCheck={false}
                    aria-invalid={formError?.field === "server"}
                    aria-describedby={formError?.field === "server" ? "broadcast-channel-address-error" : undefined}
                  />
                  {fieldError("server", "broadcast-channel-address-error")}
                  {channelPlatformInput === "tiktok" && (
                    <span className="broadcast-form-hint">{tr("ui.ifYouLeaveThisEmptyTiktokS")}</span>
                  )}
                </div>
              )}
              {formNotice}
            </div>
          }
          actions={[
            { label: tr("ui.cancel"), onClick: closeForms, variant: "ghost" },
            { label: tr("ui.saveChannel"), onClick: () => void handleSaveChannel(), variant: "primary" },
          ]}
        />
      )}

      {/* ── MODAL: OBS WEBSOCKET SETTINGS ── */}
      {showObsSettingsModal && (
        <ModalDialog
          icon={<Settings size={26} />}
          iconBusy={obsTestingConnection}
          title={tr("ui.obsConnection")}
          closeOnBackdrop={false}
          onSubmit={() => void handleTestObsConnection()}
          onClose={() => setShowObsSettingsModal(false)}
          extra={
            <div className="broadcast-modal-form">
              <div className="broadcast-form-group">
                <label className="broadcast-form-label" htmlFor="broadcast-obs-url">{tr("ui.obsAddress")}</label>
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
                <span className="broadcast-form-hint">{tr("ui.usuallyWsLocalhost4455WhenObsIs")}</span>
              </div>

              <div className="broadcast-form-group">
                <div className="broadcast-form-label-row">
                  <label className="broadcast-form-label" htmlFor="broadcast-obs-password">{tr("ui.passwordOptional")}</label>
                  <button
                    type="button"
                    onClick={() => setShowObsPassword((v) => !v)}
                    className="broadcast-form-toggle-link"
                    aria-label={showObsPassword ? tr("ui.hidePassword") : tr("ui.showPassword")}
                  >
                    {showObsPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{showObsPassword ? tr("ui.hide") : tr("ui.show")}</span>
                  </button>
                </div>
                <input
                  id="broadcast-obs-password"
                  autoComplete="off"
                  type={showObsPassword ? "text" : "password"}
                  placeholder={tr("ui.leaveEmptyIfObsHasNoPassword")}
                  value={obsWsPasswordInput}
                  onChange={(e) => setObsWsPasswordInput(e.target.value)}
                  className="broadcast-form-input font-mono"
                />
              </div>

              {obsSettingsError ? (
                <ModalNotice tone="danger" icon={<AlertTriangle size={16} />}>{obsSettingsError}</ModalNotice>
              ) : (
                <ModalNotice tone="info" icon={<Info size={14} />}>
                  {tr("ui.inObsOpen")} <strong>{tr("ui.toolsWebsocketServerSettings")}</strong> {tr("ui.andTick")} <strong>{tr("ui.enableWebsocketServer")}</strong>{tr("ui.thePasswordIsThereToo")}
                </ModalNotice>
              )}
            </div>
          }
          actions={[
            { label: tr("ui.cancel"), onClick: () => setShowObsSettingsModal(false), variant: "ghost" },
            {
              label: obsTestingConnection ? tr("ui.connecting") : tr("ui.connectAndSave"),
              onClick: () => void handleTestObsConnection(),
              variant: "primary",
              disabled: obsTestingConnection,
              icon: obsTestingConnection ? <Loader2 size={14} className="spin" /> : undefined,
            },
          ]}
        >
          {tr("ui.makechurcheazyUsesThisConnectionToPutYour")}
        </ModalDialog>
      )}

      {/* ── CONFIRM: REMOVE PROFILE / CHANNEL ── */}
      {pendingRemoval && (
        <ModalDialog
          tone="danger"
          icon={<Trash2 size={26} />}
          title={pendingRemoval.kind === "profile" ? tr("ui.deleteThisProfile") : tr("ui.removeThisChannel")}
          onClose={() => setPendingRemoval(null)}
          extra={isStreaming ? (
            <ModalNotice tone="danger" icon={<AlertTriangle size={16} />}>{liveEditBlocked()}</ModalNotice>
          ) : removalInObs ? (
            <ModalNotice icon={<AlertTriangle size={16} />}>{tr("ui.obsIsSetToStreamHereRight")}</ModalNotice>
          ) : undefined}
          actions={[
            { label: tr("ui.cancel"), onClick: () => setPendingRemoval(null), variant: "ghost", autoFocus: true },
            pendingRemoval.kind === "profile"
              ? {
                  label: tr("ui.deleteProfile"),
                  variant: "danger",
                  disabled: isStreaming,
                  onClick: () => {
                    const { profile } = pendingRemoval;
                    setPendingRemoval(null);
                    confirmDeletePerson(profile);
                  },
                }
              : {
                  label: tr("ui.removeChannel"),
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
            ? <>&ldquo;{pendingRemoval.profile.nickname}&rdquo;{removalChannels > 0 && <> ({tr("ui.removalChannelsAndKeys", { count: removalChannels })})</>} {tr("ui.willBeDeletedThisCanTBe")}</>
            : <>&ldquo;{pendingRemoval.channel.name}{tr("ui.andItsSavedStreamKeyWillBe")}</>}
        </ModalDialog>
      )}

      {/* ── CONFIRM: DISCARD TYPED CHANGES ── */}
      {confirmDiscard && (
        <ModalDialog
          tone="warning"
          icon={<AlertTriangle size={26} />}
          title={tr("ui.discardYourChanges")}
          zIndex={20010}
          onClose={() => setConfirmDiscard(false)}
          actions={[
            { label: tr("ui.keepEditing"), variant: "ghost", autoFocus: true, onClick: () => setConfirmDiscard(false) },
            { label: tr("ui.discardChanges"), variant: "danger", onClick: closeForms },
          ]}
        >
          {tr("ui.whatYouTypedHasNotBeenSaved")}
        </ModalDialog>
      )}

      {/* ── WARNING: OBS STILL HOLDS WHAT WAS JUST REMOVED ── */}
      {staleInObs !== null && (
        <ModalDialog
          tone="warning"
          icon={<AlertTriangle size={26} />}
          title={tr("ui.obsIsStillSetTo", { staleInObs })}
          onClose={() => setStaleInObs(null)}
          actions={deliveryCount > 0 && activeProfile
            ? [
                { label: tr("ui.notNow"), variant: "ghost", onClick: () => setStaleInObs(null) },
                {
                  label: tr("ui.sendToObs", { nickname: activeProfile.nickname }),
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
            ? tr("ui.ifYouStartStreamingInObsNow")
            : tr("ui.ifYouStartStreamingInObsNow2")}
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
