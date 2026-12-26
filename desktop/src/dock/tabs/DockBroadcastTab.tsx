/**
 * DockBroadcastTab.tsx — Multi-Stream in the OBS Dock.
 *
 * One calm screen: is OBS connected and how many hours are left, which profile, which channels,
 * and one button to go live. Anything rarer sits behind the gear (the profile) or a channel's
 * ⋮ menu, and problems show up only when there is one. The rules for the line above the button
 * are in dockBroadcastStatus.ts; the forms are in DockBroadcastDialogs.tsx.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "../DockIcon";
import ModalDialog from "../../components/ModalDialog";
import { useMultistreamTarget } from "../../components/MultistreamStatusPanel";
import { Trash2 } from "../../components/icons/NativeIcons";
import { dockObsClient } from "../dockObsClient";
import { getDockPlan, showUpgradeModal } from "../dockEntitlement";
import {
  type BroadcastChannel,
  type BroadcastPersonProfile,
  type BroadcastStoreState,
  addChannelToProfile,
  deleteChannel,
  deletePersonProfile,
  getActiveProfile,
  getMultistreamPlanAllocation,
  loadBroadcastStore,
  setActiveProfileId,
  subscribeBroadcastStore,
  syncBroadcastStoreFromNative,
  initBroadcastCrossProcessSync,
  toggleChannelEnabled,
  updateChannel,
  updatePersonProfile,
} from "../../services/broadcastSettingsService";
import {
  ensureObsConnected,
  syncChannelToObs,
  syncProfileToObs,
} from "../../services/broadcastObsSyncService";
import {
  getLastServerMultistreamQuota,
  getMultistreamUsageInfo,
  reportMultistreamError,
  subscribeMultistreamUsage,
  MULTISTREAM_EXHAUSTED_EVENT,
  type MultistreamUsageInfo,
} from "../../services/broadcastUsageService";
import { meterMultistream } from "../../services/multistreamMeter";
import { ChannelDialog, ProfileDialog, type ChannelFormValues, type ProfileFormValues } from "./DockBroadcastDialogs";
import { PlatformBadgeIcon } from "./DockBroadcastPlatformIcon";
import { getBroadcastStatus, getChannelNote, getReadyChannels } from "./dockBroadcastStatus";
import "./DockBroadcastTab.css";

const UPGRADE_MESSAGE =
  "Multi-streaming sends one OBS stream to YouTube, Facebook and more at the same time. Basic includes 10 hours a month, Growth 20 hours.";

const SKIP_SWITCH_CONFIRM_KEY = "mce-dock-broadcast-skip-switch-confirm";

/** "Remember my choice" on the Switch profile question. */
function readSkipSwitchConfirm(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(SKIP_SWITCH_CONFIRM_KEY) === "1";
  } catch {
    return false;
  }
}

function writeSkipSwitchConfirm(on: boolean): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (on) localStorage.setItem(SKIP_SWITCH_CONFIRM_KEY, "1");
    else localStorage.removeItem(SKIP_SWITCH_CONFIRM_KEY);
  } catch {
    /* keep going without it */
  }
}

function ProfileAvatar({ profile, large = false }: { profile: BroadcastPersonProfile; large?: boolean }) {
  const label = (profile.nickname || profile.name).trim();
  return (
    <span
      className={`dock-ms-avatar${large ? " dock-ms-avatar--large" : ""}`}
      style={{ background: profile.color || "var(--primary)" }}
      aria-hidden="true"
    >
      {label.charAt(0).toUpperCase() || "?"}
    </span>
  );
}

interface MenuItem {
  key: string;
  label: string;
  icon?: string;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
  run: () => void;
}

/** The small pop-up list used by the gear and by each channel's ⋮ button. */
function MenuList({ label, items, onDone, up = false }: { label: string; items: MenuItem[]; onDone: () => void; up?: boolean }) {
  return (
    <div className={`dock-ms-menu${up ? " dock-ms-menu--up" : ""}`} role="menu" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="menuitem"
          className={`dock-ms-menu__row${item.danger ? " dock-ms-menu__row--danger" : ""}`}
          disabled={item.disabled}
          title={item.title}
          onClick={() => {
            onDone();
            item.run();
          }}
        >
          {item.icon && <Icon name={item.icon} size={16} />}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

const HOURS_HELP = {
  counting: {
    title: "How multi-stream hours work",
    body: "Hours count down only while you are live on two or more channels at once. Streaming to one channel uses none.",
  },
  unused: {
    title: "This stream uses no hours",
    body: "OBS is sending it straight to one channel. Hours count down only while you are live on two or more channels at once.",
  },
  out: {
    title: "This month's hours are used up",
    body: "You can still stream to one channel at a time, which uses no hours.",
  },
} as const;

/** The time left this month. Click it for a short note on when hours are used. */
export function HoursHelp({ state, usage, open, onToggle }: {
  state: keyof typeof HOURS_HELP;
  usage: MultistreamUsageInfo;
  open: boolean;
  onToggle: () => void;
}) {
  const label = state === "unused" ? "Not using hours" : state === "out" ? "No hours left" : `${usage.formattedRemaining} left`;
  const periodEnd = getLastServerMultistreamQuota()?.periodEnd;
  const renews = periodEnd
    ? new Date(periodEnd).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })
    : null;
  return (
    <div className="dock-ms__menu-anchor" data-ms-menu>
      <button
        type="button"
        className={`dock-ms__hours${state === "out" ? " dock-ms__hours--out" : ""}`}
        onClick={onToggle}
        aria-expanded={open}
        aria-controls="dock-ms-hours-help"
        title="What does this mean?"
      >
        {label}
        <Icon name="info" size={14} />
      </button>
      {open && (
        <div className="dock-ms-help" id="dock-ms-hours-help" role="note">
          <strong>{HOURS_HELP[state].title}</strong>
          <p>{HOURS_HELP[state].body}</p>
          <p className="dock-ms-help__left">
            {usage.formattedRemaining} of {usage.totalHours}h left this month.{renews ? ` Renews on ${renews}.` : ""}
          </p>
        </div>
      )}
    </div>
  );
}

type OpenDialog =
  | { kind: "channel"; profileId: string; channel: BroadcastChannel | null; focusKey?: boolean }
  | { kind: "profile"; profile: BroadcastPersonProfile }
  | { kind: "delete-channel"; profileId: string; channel: BroadcastChannel }
  | { kind: "delete-profile"; profile: BroadcastPersonProfile }
  | null;

export default function DockBroadcastTab() {
  const [store, setStore] = useState<BroadcastStoreState>(loadBroadcastStore);
  const [obsConnected, setObsConnected] = useState(dockObsClient.isConnected);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamTimecode, setStreamTimecode] = useState("00:00:00");
  // OBS can take a few seconds to start or stop; the button shows that and ignores repeat clicks.
  const [streamBusy, setStreamBusy] = useState<"starting" | "stopping" | null>(null);
  const streamBusyRef = useRef(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const target = useMultistreamTarget();

  const allocation = getMultistreamPlanAllocation(getDockPlan());
  const [usageInfo, setUsageInfo] = useState<MultistreamUsageInfo>(() =>
    getMultistreamUsageInfo(allocation.hours),
  );

  // Subscribe to multistream usage changes
  useEffect(() => {
    return subscribeMultistreamUsage((info) => {
      setUsageInfo(info);
    }, allocation.hours);
  }, [allocation.hours]);

  // Hours ran out mid-service: tell the operator. The current broadcast is not cut off.
  useEffect(() => {
    const onExhausted = () => {
      setStatusMessage({
        text: "This month's multi-stream hours are used up. This broadcast keeps going; next time OBS will stream to one destination.",
        type: "error",
      });
    };
    window.addEventListener(MULTISTREAM_EXHAUSTED_EVENT, onExhausted);
    return () => window.removeEventListener(MULTISTREAM_EXHAUSTED_EVENT, onExhausted);
  }, []);

  const [dialog, setDialog] = useState<OpenDialog>(null);
  // The one open pop-up: "settings" (gear), "profile" (the picker) or "channel:<id>" (⋮).
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [pendingSwitchId, setPendingSwitchId] = useState<string | null>(null);
  const [rememberSwitch, setRememberSwitch] = useState(false);

  useEffect(() => {
    if (!openMenu) return undefined;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement | null)?.closest?.("[data-ms-menu]")) setOpenMenu(null);
    };
    // Caught first and kept here, so closing a menu never triggers one of the Dock's own shortcuts.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      document.querySelector<HTMLElement>("[data-ms-menu] > [aria-expanded='true']")?.focus();
      setOpenMenu(null);
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [openMenu]);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  // Sync store & instant cross-process updates
  useEffect(() => {
    initBroadcastCrossProcessSync();
    syncBroadcastStoreFromNative().then((latest) => {
      setStore(latest);
    });

    const unsub = subscribeBroadcastStore((next) => {
      setStore(next);
    });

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
      window.addEventListener("focus", handleFocus);
      document.addEventListener("visibilitychange", handleFocus);
      window.addEventListener("mce-broadcast-store-updated", handleCustomSync);
    }

    return () => {
      unsub();
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleFocus);
        document.removeEventListener("visibilitychange", handleFocus);
        window.removeEventListener("mce-broadcast-store-updated", handleCustomSync);
      }
    };
  }, []);

  // Poll OBS stream status periodically & track elapsed multistreaming hours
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
        const active = Boolean(status?.outputActive);

        if (mounted) {
          setIsStreaming(active);
          // OBS reports hh:mm:ss.mmm; the milliseconds only add noise.
          setStreamTimecode((status?.outputTimecode || "00:00:00").replace(/\.\d+$/, ""));

          // Keep dock in sync if settings were updated in the main app
          const curStore = loadBroadcastStore();
          setStore((prev) => {
            if (curStore.updatedAt && curStore.updatedAt !== prev.updatedAt) {
              return curStore;
            }
            // Check if profiles or channel counts changed
            if (JSON.stringify(curStore.profiles) !== JSON.stringify(prev.profiles)) {
              return curStore;
            }
            return prev;
          });

          // Counts only while OBS is really going through the multi-stream engine.
          const updated = meterMultistream(active, allocation.hours, allocation.allowed);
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

  const showToast = useCallback((text: string, type: "success" | "error" | "info" = "success") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setStatusMessage({ text, type });
    toastTimerRef.current = setTimeout(() => setStatusMessage(null), 4500);
  }, []);

  // Switch person profile
  const handleSelectPerson = useCallback((profileId: string) => {
    const updated = setActiveProfileId(profileId);
    setStore(updated);
    const profile = updated.profiles.find((p) => p.id === profileId);
    if (profile) {
      showToast(`Switched to ${profile.nickname}`, "info");
    }
  }, [showToast]);

  // Picking another profile asks first ("Switch to …?"), unless the person ticked "Remember my choice".
  const requestSelectPerson = useCallback((profileId: string) => {
    if (profileId === store.activeProfileId) return;
    if (readSkipSwitchConfirm()) {
      handleSelectPerson(profileId);
      return;
    }
    setRememberSwitch(false);
    setPendingSwitchId(profileId);
  }, [handleSelectPerson, store.activeProfileId]);

  const confirmSwitchPerson = useCallback(() => {
    if (!pendingSwitchId) return;
    if (rememberSwitch) writeSkipSwitchConfirm(true);
    handleSelectPerson(pendingSwitchId);
    setPendingSwitchId(null);
  }, [handleSelectPerson, pendingSwitchId, rememberSwitch]);

  // Apply a channel's key to OBS (connects first then syncs)
  const handleApplyChannelToObs = useCallback(async (channel: BroadcastChannel, personName: string) => {
    if (!channel.streamKey.trim()) {
      showToast(`Stream key for "${channel.name}" is empty. Please enter your stream key first.`, "error");
      return;
    }
    setIsSyncing(true);
    try {
      if (!dockObsClient.isConnected) {
        showToast("Connecting to OBS Studio...", "info");
      }
      const res = await syncChannelToObs(
        channel,
        personName,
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
      showToast(`Failed to sync with OBS: ${msg}`, "error");
    } finally {
      setIsSyncing(false);
    }
  }, [activeProfile?.id, showToast]);

  // Apply the primary enabled channel of the active person to OBS (connects first then syncs)
  const handleApplyActivePersonToObs = useCallback(async () => {
    if (!activeProfile) return;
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
      showToast(`Failed to sync profile with OBS: ${msg}`, "error");
    } finally {
      setIsSyncing(false);
    }
  }, [activeProfile, showToast, store]);

  // Toggle Stream in OBS
  const toggleStream = async () => {
    if (!dockObsClient.isConnected) {
      showToast("Connecting to OBS Studio...", "info");
      const conn = await ensureObsConnected();
      if (!conn.connected) {
        showToast("Could not connect to OBS. Please ensure OBS Studio is open on this computer with WebSocket enabled.", "error");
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
        // Point OBS at this profile's destinations first. If multi-streaming isn't possible
        // (plan, hours, engine), this falls back to the main destination and says so.
        let warning: string | null = null;
        if (activeProfile) {
          const syncRes = await syncProfileToObs(activeProfile, dockObsClient, store);
          if (!syncRes.success) {
            showToast(syncRes.message, "error");
            return;
          }
          if (syncRes.warning) warning = syncRes.message;
        }
        await dockObsClient.startStream();
        setIsStreaming(true);
        showToast(warning ? `Live. ${warning}` : "Live stream started in OBS!", warning ? "info" : "success");
      }
    } catch (err: unknown) {
      console.error("[BroadcastTab] Stream toggle error:", err);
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
      showToast("Failed to start/stop stream in OBS. Check OBS settings.", "error");
    }
  };

  const handleToggleStream = async () => {
    if (streamBusyRef.current) return;
    streamBusyRef.current = true;
    setStreamBusy(isStreaming ? "stopping" : "starting");
    try {
      await toggleStream();
    } finally {
      streamBusyRef.current = false;
      setStreamBusy(null);
    }
  };

  const connectObs = async () => {
    if (isConnecting) return;
    setIsConnecting(true);
    try {
      const conn = await ensureObsConnected();
      setObsConnected(conn.connected);
      if (conn.connected) showToast("Connected to OBS.", "success");
      else showToast("Could not connect to OBS. Open OBS and turn on its WebSocket server (Tools → WebSocket Server Settings).", "error");
    } finally {
      setIsConnecting(false);
    }
  };

  const openChannelDialog = (profileId: string, channel: BroadcastChannel | null, focusKey = false) =>
    setDialog({ kind: "channel", profileId, channel, focusKey });

  const saveChannel = (values: ChannelFormValues) => {
    if (dialog?.kind !== "channel") return;
    if (dialog.channel) updateChannel(dialog.profileId, dialog.channel.id, values);
    else addChannelToProfile(dialog.profileId, { ...values, enabled: true });
    showToast(dialog.channel ? `Saved ${values.name}` : `Added ${values.name}`, "success");
    setDialog(null);
  };

  const saveProfile = (values: ProfileFormValues) => {
    if (dialog?.kind !== "profile") return;
    updatePersonProfile(dialog.profile.id, values);
    showToast(`Saved ${values.nickname}`, "success");
    setDialog(null);
  };

  const confirmRemoval = () => {
    if (dialog?.kind === "delete-profile") {
      deletePersonProfile(dialog.profile.id);
      showToast(`Deleted ${dialog.profile.nickname}`, "info");
    } else if (dialog?.kind === "delete-channel") {
      deleteChannel(dialog.profileId, dialog.channel.id);
      showToast(`Deleted ${dialog.channel.name}`, "info");
    }
    setDialog(null);
  };

  // While OBS is starting, live or stopping, the profile and its channels stay as they are.
  const locked = isStreaming || streamBusy !== null;
  const lockedTitle = "You can change this after the stream stops";
  const toggleMenu = (id: string) => setOpenMenu((current) => (current === id ? null : id));
  const closeMenu = () => setOpenMenu(null);

  if (!activeProfile) {
    return (
      <div className="dock-ms">
        <h2 className="dock-ms__title">Multi-Stream</h2>
        <p className="dock-ms__empty">No profiles yet. Add one on the Multi-Stream page in the app.</p>
      </div>
    );
  }

  const status = getBroadcastStatus({
    profile: activeProfile,
    target,
    obsConnected,
    isStreaming,
    timecode: streamTimecode,
    allowed: allocation.allowed,
    exhausted: usageInfo.isExhausted,
  });
  const switchTarget = pendingSwitchId ? store.profiles.find((p) => p.id === pendingSwitchId) : undefined;
  const canSync = status.readyChannels.length > 0 && !isSyncing && streamBusy === null && (!isStreaming || status.canUpdateLive);

  let primary: { label: string; icon?: string; busy?: boolean; disabled?: boolean; danger?: boolean; run: () => void };
  switch (status.action) {
    case "stop":
      primary = {
        label: streamBusy === "stopping" ? "Stopping…" : "Stop live stream",
        icon: "stop_circle",
        busy: streamBusy !== null,
        danger: true,
        run: () => void handleToggleStream(),
      };
      break;
    case "connect":
      primary = { label: isConnecting ? "Connecting…" : "Connect to OBS", icon: "link", busy: isConnecting, run: () => void connectObs() };
      break;
    case "add-channel":
      primary = { label: "Add a channel", icon: "add", run: () => openChannelDialog(activeProfile.id, null) };
      break;
    case "add-key":
      primary = { label: "Add stream key", icon: "lock", run: () => openChannelDialog(activeProfile.id, status.channelNeedingKey ?? null, true) };
      break;
    default:
      primary = {
        label: streamBusy === "starting" ? "Starting…" : "Start live stream",
        icon: "play_arrow",
        busy: streamBusy !== null,
        disabled: status.action === "blocked" || isSyncing,
        run: () => void handleToggleStream(),
      };
  }

  let hours: ReactNode;
  if (!allocation.allowed) {
    hours = (
      <button type="button" className="dock-ms__link" onClick={() => showUpgradeModal(UPGRADE_MESSAGE)} title="The Free plan streams to one channel at a time. Upgrade for multi-streaming.">
        <Icon name="lock" size={14} />
        1 channel
      </button>
    );
  } else {
    const direct = isStreaming && target?.mode === "direct";
    hours = (
      <HoursHelp
        state={direct ? "unused" : usageInfo.isExhausted ? "out" : "counting"}
        usage={usageInfo}
        open={openMenu === "hours"}
        onToggle={() => toggleMenu("hours")}
      />
    );
  }

  return (
    <div className="dock-ms">
      <header className="dock-ms__header">
        <h2 className="dock-ms__title">Multi-Stream</h2>
        <div className="dock-ms__menu-anchor" data-ms-menu>
          <button
            type="button"
            className="dock-ms__icon-btn"
            onClick={() => toggleMenu("settings")}
            aria-haspopup="menu"
            aria-expanded={openMenu === "settings"}
            aria-label="Multi-Stream settings"
            title="Multi-Stream settings"
          >
            <Icon name="settings" size={18} />
          </button>
          {openMenu === "settings" && (
            <MenuList
              label="Multi-Stream settings"
              onDone={closeMenu}
              items={[
                {
                  key: "edit",
                  label: `Edit ${activeProfile.nickname}`,
                  icon: "edit",
                  disabled: locked,
                  title: locked ? lockedTitle : undefined,
                  run: () => setDialog({ kind: "profile", profile: activeProfile }),
                },
                ...(readSkipSwitchConfirm()
                  ? [{
                      key: "ask",
                      label: "Ask before switching profile",
                      icon: "check_circle",
                      run: () => {
                        writeSkipSwitchConfirm(false);
                        showToast("You will be asked before switching profile.", "info");
                      },
                    }]
                  : []),
                ...(store.profiles.length > 1
                  ? [{
                      key: "delete",
                      label: `Delete ${activeProfile.nickname}`,
                      icon: "delete",
                      danger: true,
                      disabled: locked,
                      title: locked ? lockedTitle : undefined,
                      run: () => setDialog({ kind: "delete-profile", profile: activeProfile }),
                    }]
                  : []),
              ]}
            />
          )}
        </div>
      </header>

      <div className="dock-ms__connection">
        <span className={`dock-ms__status-dot${obsConnected ? " dock-ms__status-dot--on" : ""}`} aria-hidden="true" />
        <span className="dock-ms__connection-text">{obsConnected ? "OBS connected" : "OBS not connected"}</span>
        {hours}
      </div>

      <section className="dock-ms__section" aria-labelledby="dock-ms-profile-label">
        <span className="dock-ms__label" id="dock-ms-profile-label">Profile</span>
        <div className="dock-ms__picker" data-ms-menu>
          <button
            type="button"
            className="dock-ms__picker-btn"
            onClick={() => toggleMenu("profile")}
            disabled={locked}
            aria-haspopup="menu"
            aria-expanded={openMenu === "profile"}
            aria-labelledby="dock-ms-profile-label dock-ms-profile-name"
            title={locked ? lockedTitle : activeProfile.name}
          >
            <ProfileAvatar profile={activeProfile} />
            <span className="dock-ms__picker-name" id="dock-ms-profile-name">{activeProfile.nickname}</span>
            <Icon name="expand_more" size={16} />
          </button>
          {openMenu === "profile" && (
            <div className="dock-ms-menu dock-ms-menu--full" role="menu" aria-label="Profiles">
              {store.profiles.map((p) => {
                const ready = getReadyChannels(p).length;
                const selected = p.id === activeProfile.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    className="dock-ms-menu__row"
                    onClick={() => {
                      closeMenu();
                      requestSelectPerson(p.id);
                    }}
                  >
                    <ProfileAvatar profile={p} />
                    <span className="dock-ms-menu__copy">
                      <span className="dock-ms-menu__name">{p.nickname}</span>
                      <span className="dock-ms-menu__meta">{ready === 0 ? "No channel ready" : `${ready} channel${ready === 1 ? "" : "s"} ready`}</span>
                    </span>
                    {selected && <Icon name="check" size={16} />}
                  </button>
                );
              })}
              <p className="dock-ms-menu__hint">Add profiles on the Multi-Stream page in the app.</p>
            </div>
          )}
        </div>
      </section>

      <section className="dock-ms__section dock-ms__section--channels" aria-labelledby="dock-ms-channels-title">
        <div className="dock-ms__section-head">
          <h3 className="dock-ms__section-title" id="dock-ms-channels-title">Channels</h3>
          <button
            type="button"
            className="dock-ms__link dock-ms__link--add"
            onClick={() => openChannelDialog(activeProfile.id, null)}
            disabled={locked}
            aria-label="Add channel"
            title={locked ? lockedTitle : "Add channel"}
          >
            <Icon name="add" size={14} />
            Add
          </button>
        </div>

        {activeProfile.channels.length === 0 ? (
          <p className="dock-ms__empty">No channels yet. Add YouTube, Facebook or another platform. The ones you switch on go live together.</p>
        ) : (
          <ul className="dock-ms__channels">
            {activeProfile.channels.map((ch, index) => {
              const keySet = Boolean(ch.streamKey.trim());
              const note = getChannelNote(activeProfile, ch, target, isStreaming);
              const menuId = `channel:${ch.id}`;
              return (
                <li key={ch.id} className={`dock-ms__channel${ch.enabled ? "" : " dock-ms__channel--off"}`}>
                  <span className="dock-ms__channel-icon"><PlatformBadgeIcon platform={ch.platform} size={24} /></span>
                  <span className="dock-ms__channel-copy">
                    <span className="dock-ms__channel-name" title={ch.name}>{ch.name}</span>
                    {!keySet ? (
                      <button
                        type="button"
                        className="dock-ms__key-link"
                        onClick={() => openChannelDialog(activeProfile.id, ch, true)}
                        disabled={locked}
                        aria-label={`Add stream key for ${ch.name}`}
                      >
                        Add stream key
                      </button>
                    ) : note ? (
                      <span className={`dock-ms__channel-note dock-ms__channel-note--${note.tone}`}>{note.text}</span>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={ch.enabled}
                    aria-label={`Stream to ${ch.name}`}
                    className="dock-ms__switch-pill"
                    disabled={locked}
                    title={locked ? lockedTitle : ch.enabled ? "On: this channel goes live" : "Off: this channel does not go live"}
                    onClick={() => setStore(toggleChannelEnabled(activeProfile.id, ch.id))}
                  >
                    <span className="dock-ms__switch-dot" />
                  </button>
                  <div className="dock-ms__menu-anchor" data-ms-menu>
                    <button
                      type="button"
                      className="dock-ms__icon-btn dock-ms__icon-btn--slim"
                      onClick={() => toggleMenu(menuId)}
                      disabled={locked}
                      aria-haspopup="menu"
                      aria-expanded={openMenu === menuId}
                      aria-label={`More for ${ch.name}`}
                      title={locked ? lockedTitle : "More"}
                    >
                      <Icon name="more_vert" size={16} />
                    </button>
                    {openMenu === menuId && (
                      <MenuList
                        label={ch.name}
                        onDone={closeMenu}
                        up={index > 1 && index === activeProfile.channels.length - 1}
                        items={[
                          {
                            key: "key",
                            label: keySet ? "Change stream key" : "Add stream key",
                            icon: "lock",
                            run: () => openChannelDialog(activeProfile.id, ch, true),
                          },
                          { key: "edit", label: "Edit channel", icon: "edit", run: () => openChannelDialog(activeProfile.id, ch) },
                          {
                            key: "only",
                            label: "Send only this to OBS",
                            icon: "send",
                            disabled: !keySet || isSyncing,
                            title: keySet ? "Sets OBS to stream to this channel only, for when you press Start in OBS" : "Add a stream key first",
                            run: () => void handleApplyChannelToObs(ch, activeProfile.nickname),
                          },
                          {
                            key: "delete",
                            label: "Delete channel",
                            icon: "delete",
                            danger: true,
                            run: () => setDialog({ kind: "delete-channel", profileId: activeProfile.id, channel: ch }),
                          },
                        ]}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <footer className="dock-ms__footer">
        <div aria-live="polite">
          {statusMessage && (
            <div className={`dock-ms__message dock-ms__message--${statusMessage.type}`}>
              <Icon name={statusMessage.type === "success" ? "check_circle" : statusMessage.type === "error" ? "error" : "info"} size={16} />
              <span>{statusMessage.text}</span>
            </div>
          )}
        </div>

        <div className={`dock-ms__summary dock-ms__summary--${status.tone}`}>
          {status.tone === "ok" && <Icon name="check" size={16} />}
          {status.tone === "warning" && <Icon name="warning" size={16} />}
          {status.tone === "live" && <span className="dock-ms__live-dot" aria-hidden="true" />}
          <span>{status.text}</span>
        </div>
        {status.detail && <p className="dock-ms__detail">{status.detail}</p>}
        {status.offerUpgrade && (
          <button type="button" className="dock-ms__link dock-ms__link--center" onClick={() => showUpgradeModal(UPGRADE_MESSAGE)}>
            See plans
          </button>
        )}

        <button
          type="button"
          className={`dock-ms__primary${primary.danger ? " dock-ms__primary--stop" : ""}`}
          onClick={primary.run}
          disabled={primary.busy || primary.disabled}
          aria-busy={primary.busy || undefined}
        >
          {primary.busy ? <Icon name="refresh" size={16} className="dock-spin" /> : primary.icon ? <Icon name={primary.icon} size={16} /> : null}
          <span>{primary.label}</span>
        </button>

        <button
          type="button"
          className={`dock-ms__sync${status.changedSinceSync && canSync ? " dock-ms__sync--due" : ""}`}
          onClick={() => void handleApplyActivePersonToObs()}
          disabled={!canSync}
          title={
            isStreaming
              ? status.canUpdateLive ? "Send the changed channels now. The stream keeps running." : "OBS is live with these channels"
              : status.needsSync
              ? "OBS does not have these channels yet. Start live stream sends them for you; sync now if you start from OBS itself."
              : "OBS has these channels"
          }
        >
          <Icon name="sync" size={14} className={isSyncing ? "dock-spin" : undefined} />
          <span>{isSyncing ? "Syncing…" : status.canUpdateLive ? "Update live channels" : "Sync with OBS"}</span>
        </button>
      </footer>

      {dialog?.kind === "channel" && (
        <ChannelDialog channel={dialog.channel} focusKey={dialog.focusKey} onSave={saveChannel} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "profile" && (
        <ProfileDialog profile={dialog.profile} onSave={saveProfile} onClose={() => setDialog(null)} />
      )}
      {(dialog?.kind === "delete-channel" || dialog?.kind === "delete-profile") && (
        <ModalDialog
          tone="danger"
          icon={<Trash2 size={26} />}
          title={dialog.kind === "delete-profile" ? "Delete profile?" : "Delete channel?"}
          actions={[
            { label: "Cancel", variant: "ghost", autoFocus: true, onClick: () => setDialog(null) },
            {
              label: dialog.kind === "delete-profile" ? "Delete profile" : "Delete channel",
              variant: "danger",
              icon: <Trash2 size={14} />,
              onClick: confirmRemoval,
            },
          ]}
          onClose={() => setDialog(null)}
          zIndex={10002}
        >
          <p>
            {dialog.kind === "delete-profile"
              ? `"${dialog.profile.nickname}" and all its channels will be deleted.`
              : `"${dialog.channel.name}" and its stream key will be deleted from this profile.`}
          </p>
        </ModalDialog>
      )}
      {switchTarget && (
        <ModalDialog
          tone="brand"
          icon={null}
          title={`Switch to ${switchTarget.nickname}?`}
          extra={
            <>
              <div className="dock-ms-switch">
                <span className="dock-ms-switch__side"><ProfileAvatar profile={activeProfile} large />{activeProfile.nickname}</span>
                <Icon name="arrow_forward" size={20} />
                <span className="dock-ms-switch__side"><ProfileAvatar profile={switchTarget} large />{switchTarget.nickname}</span>
              </div>
              <label className="dock-ms-switch__remember">
                <input type="checkbox" checked={rememberSwitch} onChange={(e) => setRememberSwitch(e.target.checked)} />
                <span>Don't ask again</span>
              </label>
            </>
          }
          actions={[
            { label: "Cancel", variant: "ghost", onClick: () => setPendingSwitchId(null) },
            { label: "Switch profile", variant: "primary", autoFocus: true, onClick: confirmSwitchPerson },
          ]}
          onClose={() => setPendingSwitchId(null)}
          zIndex={10002}
        >
          <p>This loads the channels for <strong>{switchTarget.nickname}</strong>. OBS gets them when you start or sync.</p>
        </ModalDialog>
      )}
    </div>
  );
}
