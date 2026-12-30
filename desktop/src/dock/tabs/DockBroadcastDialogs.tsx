/**
 * DockBroadcastDialogs.tsx — the Multi-Stream panel's two forms: a channel, and a profile's name.
 * Both use the shared ModalDialog, so they follow the theme, accent and font like every dialog.
 */

import { useTranslation } from "react-i18next";
import { uiText } from "../../i18n/uiText";
import { useId, useState, type ReactNode } from "react";
import Icon from "../DockIcon";
import ModalDialog from "../../components/ModalDialog";
import {
  PLATFORM_INFO,
  PLATFORM_KEY_GUIDES,
  type BroadcastChannel,
  type BroadcastPersonProfile,
  type BroadcastPlatform,
} from "../../services/broadcastSettingsService";
import { PlatformBadgeIcon } from "./DockBroadcastPlatformIcon";

const PLATFORM_OPTIONS: Array<{ id: BroadcastPlatform; label: string; option: string }> = [
  { id: "youtube", get label() { return uiText("dock.ui.youtube", "YouTube"); }, option: "YouTube Live" },
  { id: "facebook", get label() { return uiText("dock.ui.facebook", "Facebook"); }, option: "Facebook Live" },
  { id: "instagram", get label() { return uiText("dock.ui.instagram", "Instagram"); }, option: "Instagram Live" },
  { id: "tiktok", get label() { return uiText("dock.ui.tiktok", "TikTok"); }, option: "TikTok Live" },
  { id: "kick", get label() { return uiText("dock.ui.kick", "Kick"); }, option: "Kick" },
  { id: "twitch", get label() { return uiText("dock.ui.twitch", "Twitch"); }, option: "Twitch" },
  { id: "custom", get label() { return uiText("dock.ui.customRtmp", "Custom RTMP"); }, option: "Custom RTMP" },
];

/** Where each platform keeps the stream key. The address to open comes from PLATFORM_KEY_GUIDES. */
const KEY_STEPS: Record<BroadcastPlatform, { open?: string; steps: ReactNode[] }> = {
  youtube: {
    get open() { return uiText("dock.ui.openYoutubeStudio", "Open YouTube Studio"); },
    steps: [
      <>{uiText("dock.ui.select", "Select")}{" "}<strong>{uiText("dock.ui.createGoLive", "Create → Go live.")}</strong></>,
      <>{uiText("dock.ui.openThe", "Open the")}{" "}<strong>{uiText("dock.ui.streamTab", "Stream tab.")}</strong></>,
      <>{uiText("dock.ui.copyTheStreamKeyAndPasteIt", "Copy the stream key and paste it above.")}</>,
    ],
  },
  facebook: {
    get open() { return uiText("dock.ui.openFacebookLiveProducer", "Open Facebook Live Producer"); },
    steps: [
      <>{uiText("dock.ui.choose2", "Choose")}{" "}<strong>{uiText("dock.ui.streamingSoftware", "Streaming software")}</strong>{" "}{uiText("dock.ui.asTheVideoSource", "as the video source.")}</>,
      <>{uiText("dock.ui.find", "Find")}{" "}<strong>{uiText("dock.ui.streamSetup", "Stream setup.")}</strong></>,
      <>{uiText("dock.ui.copyTheStreamKeyAndPasteIt", "Copy the stream key and paste it above.")}</>,
    ],
  },
  instagram: {
    get open() { return uiText("dock.ui.openInstagram", "Open Instagram"); },
    steps: [
      <>{uiText("dock.ui.select", "Select")}{" "}<strong>{uiText("dock.ui.createLiveVideo", "Create → Live video.")}</strong></>,
      <>{uiText("dock.ui.setATitleAndWhoCanWatch", "Set a title and who can watch.")}</>,
      <>{uiText("dock.ui.copyTheStreamKeyAndPasteIt", "Copy the stream key and paste it above.")}</>,
    ],
  },
  tiktok: {
    get open() { return uiText("dock.ui.openTiktokLiveCenter", "Open TikTok Live Center"); },
    steps: [
      <>{uiText("dock.ui.createALiveBroadcast", "Create a live broadcast.")}</>,
      <>{uiText("dock.ui.copyTheStreamKeyAndPasteIt", "Copy the stream key and paste it above.")}</>,
      <>{uiText("dock.ui.copyThe", "Copy the")}{" "}<strong>{uiText("dock.ui.serverUrl", "Server URL")}</strong> into <strong>{uiText("dock.ui.advancedSettings", "Advanced settings")}</strong>{" "}{uiText("dock.ui.below", "below.")}</>,
    ],
  },
  kick: {
    get open() { return uiText("dock.ui.openKickSettings", "Open Kick settings"); },
    steps: [
      <>{uiText("dock.ui.goTo", "Go to")}{" "}<strong>{uiText("dock.ui.settingsStreamKey", "Settings → Stream Key.")}</strong></>,
      <>{uiText("dock.ui.copyTheStreamKeyAndPasteIt", "Copy the stream key and paste it above.")}</>,
    ],
  },
  twitch: {
    get open() { return uiText("dock.ui.openTwitchSettings", "Open Twitch settings"); },
    steps: [
      <>{uiText("dock.ui.goTo", "Go to")}{" "}<strong>{uiText("dock.ui.settingsStream", "Settings → Stream.")}</strong></>,
      <>{uiText("dock.ui.copyThe", "Copy the")}{" "}<strong>{uiText("dock.ui.primaryStreamKey", "Primary Stream Key")}</strong>{" "}{uiText("dock.ui.andPasteItAbove", "and paste it above.")}</>,
    ],
  },
  custom: {
    steps: [<>{uiText("dock.ui.yourStreamingProviderGivesYouAServer", "Your streaming provider gives you a server address and a stream key. Copy both here.")}</>],
  },
};

const YOUTUBE_SERVERS: Array<{ id: string; label: string }> = [
  { id: "Primary YouTube ingest server", get label() { return uiText("dock.ui.primaryYoutubeIngestServerRtmpsDefault", "Primary YouTube ingest server (RTMPS - Default)"); } },
  { id: "Primary YouTube ingest server (legacy RTMP)", get label() { return uiText("dock.ui.primaryYoutubeIngestServerStandardRtmpMatches", "Primary YouTube ingest server (Standard RTMP - Matches YouTube Studio)"); } },
  { id: "Backup YouTube ingest server", get label() { return uiText("dock.ui.backupYoutubeIngestServer", "Backup YouTube ingest server"); } },
  { id: "Backup YouTube ingest server (legacy RTMP)", get label() { return uiText("dock.ui.backupYoutubeIngestServerLegacyRtmp", "Backup YouTube ingest server (legacy RTMP)"); } },
];

const PROFILE_COLORS: Array<{ value: string; label: string }> = [
  { value: "#F59E0B", get label() { return uiText("dock.ui.amber", "Amber"); } },
  { value: "#EF4444", get label() { return uiText("dock.ui.red", "Red"); } },
  { value: "#3B82F6", get label() { return uiText("dock.ui.blue", "Blue"); } },
  { value: "#10B981", get label() { return uiText("dock.ui.green", "Green"); } },
  { value: "#8B5CF6", get label() { return uiText("dock.ui.purple", "Purple"); } },
  { value: "#EC4899", get label() { return uiText("dock.ui.pink", "Pink"); } },
];

export function platformLabel(platform: BroadcastPlatform): string {
  return PLATFORM_OPTIONS.find((p) => p.id === platform)?.label ?? "Channel";
}

async function openExternalLink(url: string) {
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export type ChannelFormValues = Pick<BroadcastChannel, "name" | "platform" | "streamKey" | "serverUrl">;

export function ChannelDialog({
  channel,
  focusKey = false,
  onSave,
  onClose,
}: {
  /** Null to add a new channel. */
  channel: BroadcastChannel | null;
  /** Opened from "Add stream key": start in that field. */
  focusKey?: boolean;
  onSave: (values: ChannelFormValues) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [platform, setPlatform] = useState<BroadcastPlatform>(channel?.platform ?? "youtube");
  const [name, setName] = useState(channel?.name ?? "");
  const [streamKey, setStreamKey] = useState(channel?.streamKey ?? "");
  // Empty means the platform's normal server.
  const [savedServer] = useState(() => {
    const saved = channel?.serverUrl.trim() ?? "";
    return !channel || saved === "auto" || saved === PLATFORM_INFO[channel.platform].defaultServer ? "" : saved;
  });
  const [serverUrl, setServerUrl] = useState(savedServer);
  const [showKey, setShowKey] = useState(false);
  const [helpOpen, setHelpOpen] = useState(!channel?.streamKey.trim());
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const isCustom = platform === "custom";
  const help = KEY_STEPS[platform];
  const helpUrl = PLATFORM_KEY_GUIDES[platform]?.url;
  const server = serverUrl.trim();
  // YouTube servers are picked by name; any other new address has to be a real one. One saved
  // earlier is left alone, so a key or name can always be changed.
  const serverInvalid = platform !== "youtube" && server !== "" && server !== savedServer && !/^(rtmps?|srt|rist):\/\/\S+$/i.test(server) && !(platform === "twitch" && server === "auto");
  // A wrong address must never block Save from inside a folded section.
  const showAdvanced = advancedOpen || serverInvalid;
  const canSave = !serverInvalid && !(isCustom && !server);

  const save = () => {
    if (!canSave) return;
    onSave({
      platform,
      // An empty name is fine: the channel is then simply called "YouTube", "Facebook" …
      name: name.trim() || platformLabel(platform),
      streamKey: streamKey.trim(),
      serverUrl: server || PLATFORM_INFO[platform].defaultServer,
    });
  };

  const serverField = (
    <div className="dock-ms-form__field">
      <label className="dock-ms-form__label" htmlFor={`${id}-server`}>{t("dock.ui.serverAddress", "Server address")}</label>
      <input
        id={`${id}-server`}
        className="dock-ms-form__mono"
        type="text"
        autoComplete="off"
        spellCheck={false}
        placeholder={isCustom ? t("dock.ui.rtmpServerComLive", "rtmp://server.com/live") : t("dock.ui.leaveEmptyForTheNormalServer", "Leave empty for the normal server")}
        value={serverUrl}
        onChange={(e) => setServerUrl(e.target.value)}
        aria-invalid={serverInvalid || undefined}
        aria-describedby={serverInvalid ? `${id}-server-error` : undefined}
      />
      {serverInvalid && (
        <p className="dock-ms-form__error" id={`${id}-server-error`}>{t("dock.ui.startTheAddressWithRtmpOrRtmps", "Start the address with rtmp:// or rtmps://")}</p>
      )}
    </div>
  );

  return (
    <ModalDialog
      icon={null}
      title={channel ? t("dock.ui.editChannel", "Edit channel") : t("dock.ui.addChannel", "Add channel")}
      className="dock-ms-dialog"
      zIndex={10002}
      closeOnBackdrop={false}
      onClose={onClose}
      actions={[
        { label: t("dock.ui.cancel", "Cancel"), variant: "ghost", onClick: onClose },
        { label: t("dock.ui.saveChannel", "Save channel"), variant: "primary", disabled: !canSave, onClick: save },
      ]}
      extra={
        <form className="dock-ms-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div className="dock-ms-form__field">
            <label className="dock-ms-form__label" htmlFor={`${id}-platform`}>{t("dock.ui.platform", "Platform")}</label>
            {/* A real <select> under the logo, so keyboard and screen readers work as usual. */}
            <div className="dock-ms-form__platform">
              <span className="dock-ms-form__platform-icon"><PlatformBadgeIcon platform={platform} size={24} /></span>
              <select
                id={`${id}-platform`}
                value={platform}
                autoFocus={!focusKey}
                onChange={(e) => {
                  setPlatform(e.target.value as BroadcastPlatform);
                  setServerUrl("");
                }}
              >
                {PLATFORM_OPTIONS.map((p) => <option key={p.id} value={p.id}>{p.option}</option>)}
              </select>
              <span className="dock-ms-form__chevron"><Icon name="expand_more" size={16} /></span>
            </div>
          </div>

          <div className="dock-ms-form__field">
            <label className="dock-ms-form__label" htmlFor={`${id}-name`}>{t("dock.ui.channelName", "Channel name")}</label>
            <input id={`${id}-name`} type="text" value={name} placeholder={isCustom ? t("dock.ui.churchStream", "Church stream") : t("dock.ui.church", "Church {{platform}}", { platform: platformLabel(platform) })} onChange={(e) => setName(e.target.value)} />
          </div>

          {isCustom && serverField}

          <div className="dock-ms-form__field">
            <label className="dock-ms-form__label" htmlFor={`${id}-key`}>{t("dock.ui.streamKey", "Stream key")}</label>
            <div className="dock-ms-form__key">
              <input
                id={`${id}-key`}
                type={showKey ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                autoFocus={focusKey}
                placeholder={t("dock.ui.pasteStreamKey", "Paste stream key")}
                value={streamKey}
                onChange={(e) => setStreamKey(e.target.value)}
              />
              <button
                type="button"
                className="dock-ms-form__eye"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? t("dock.ui.hideStreamKey", "Hide stream key") : t("dock.ui.showStreamKey", "Show stream key")}
                title={showKey ? t("dock.ui.hideStreamKey", "Hide stream key") : t("dock.ui.showStreamKey", "Show stream key")}
              >
                <Icon name={showKey ? "visibility_off" : "visibility"} size={16} />
              </button>
            </div>
          </div>

          <section className="dock-ms-form__help">
            <button
              type="button"
              className="dock-ms-form__fold"
              onClick={() => setHelpOpen((v) => !v)}
              aria-expanded={helpOpen}
              aria-controls={`${id}-help`}
            >
              <span>{t("dock.ui.whereDoIFindMyKey", "Where do I find my key?")}</span>
              <Icon name={helpOpen ? "expand_less" : "expand_more"} size={16} />
            </button>
            {helpOpen && (
              <div className="dock-ms-form__help-body" id={`${id}-help`}>
                {help.open && helpUrl && (
                  <button type="button" className="dock-ms-form__open" onClick={() => void openExternalLink(helpUrl)}>
                    {help.open}
                    <Icon name="north_east" size={16} />
                  </button>
                )}
                {help.steps.length > 1 ? (
                  <ol className="dock-ms-form__steps">
                    {help.steps.map((step, i) => (
                      <li key={i}>
                        <span className="dock-ms-form__step-dot" aria-hidden="true">{i + 1}</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>{help.steps[0]}</p>
                )}
              </div>
            )}
          </section>

          {!isCustom && (
            <section className="dock-ms-form__advanced">
              <button
                type="button"
                className="dock-ms-form__fold"
                onClick={() => setAdvancedOpen((v) => !v)}
                aria-expanded={showAdvanced}
                aria-controls={`${id}-advanced`}
              >
                <span>{t("dock.ui.advancedSettings", "Advanced settings")}</span>
                <Icon name={showAdvanced ? "expand_more" : "chevron_right"} size={16} />
              </button>
              {showAdvanced && (
                <div className="dock-ms-form__advanced-body" id={`${id}-advanced`}>
                  {platform === "youtube" ? (
                    <div className="dock-ms-form__field">
                      <label className="dock-ms-form__label" htmlFor={`${id}-youtube-server`}>{t("dock.ui.streamServer", "Stream server")}</label>
                      <select id={`${id}-youtube-server`} value={server || YOUTUBE_SERVERS[0].id} onChange={(e) => setServerUrl(e.target.value)}>
                        {/* Keep a server saved elsewhere selectable, so opening this form never changes it. */}
                        {server && !YOUTUBE_SERVERS.some((s) => s.id === server) && <option value={server}>{server}</option>}
                        {YOUTUBE_SERVERS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                      </select>
                    </div>
                  ) : serverField}
                </div>
              )}
            </section>
          )}
          {/* Lets Enter save from any field; the visible buttons live in the dialog's action row. */}
          <button type="submit" hidden />
        </form>
      }
    />
  );
}

export type ProfileFormValues = Pick<BroadcastPersonProfile, "name" | "nickname" | "color">;

export function ProfileDialog({
  profile,
  onSave,
  onClose,
}: {
  profile: BroadcastPersonProfile;
  onSave: (values: ProfileFormValues) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [nickname, setNickname] = useState(profile.nickname || profile.name);
  const [name, setName] = useState(profile.name);
  const [color, setColor] = useState(profile.color);
  const canSave = Boolean(nickname.trim() || name.trim());

  const save = () => {
    if (!canSave) return;
    onSave({ nickname: nickname.trim() || name.trim(), name: name.trim() || nickname.trim(), color });
  };

  return (
    <ModalDialog
      icon={null}
      title={t("dock.ui.editProfile", "Edit profile")}
      className="dock-ms-dialog"
      zIndex={10002}
      closeOnBackdrop={false}
      onClose={onClose}
      actions={[
        { label: t("dock.ui.cancel", "Cancel"), variant: "ghost", onClick: onClose },
        { label: t("dock.ui.saveProfile", "Save profile"), variant: "primary", disabled: !canSave, onClick: save },
      ]}
      extra={
        <form className="dock-ms-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <label className="dock-ms-form__field">
            <span className="dock-ms-form__label">{t("dock.ui.shortName", "Short name")}</span>
            <input type="text" autoFocus value={nickname} placeholder={t("dock.ui.sunday", "Sunday")} onChange={(e) => setNickname(e.target.value)} />
          </label>
          <label className="dock-ms-form__field">
            <span className="dock-ms-form__label">{t("dock.ui.fullName", "Full name")}</span>
            <input type="text" value={name} placeholder={t("dock.ui.sundayService", "Sunday service")} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="dock-ms-form__field">
            <span className="dock-ms-form__label" id="dock-ms-color-label">{t("dock.ui.colour", "Colour")}</span>
            <div className="dock-ms-form__colors" role="radiogroup" aria-labelledby="dock-ms-color-label">
              {PROFILE_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={color.toLowerCase() === c.value.toLowerCase()}
                  aria-label={c.label}
                  title={c.label}
                  className="dock-ms-form__color-dot"
                  style={{ background: c.value }}
                  onClick={() => setColor(c.value)}
                />
              ))}
            </div>
          </div>
          <button type="submit" hidden />
        </form>
      }
    />
  );
}
