/**
 * dockBroadcastStatus.ts — what the Multi-Stream panel in the Dock says and offers next.
 *
 * Pure rules, kept away from the layout so every state can be tested: the line above the main
 * button, what the main button does, and the short note under a channel that has a problem.
 */

import { uiText } from "../../i18n/uiText";
import type { BroadcastChannel, BroadcastPersonProfile } from "../../services/broadcastSettingsService";
import { getTargetFreshness, type MultistreamTarget } from "../../services/multistreamState";

export type BroadcastStatusTone = "ok" | "live" | "warning" | "idle";
export type BroadcastPrimaryAction = "stop" | "connect" | "add-channel" | "add-key" | "start" | "blocked";

export interface BroadcastStatusInput {
  profile: BroadcastPersonProfile;
  target: MultistreamTarget | null;
  obsConnected: boolean;
  isStreaming: boolean;
  timecode: string;
  /** The plan includes multi-streaming. */
  allowed: boolean;
  /** This month's hours are used up. */
  exhausted: boolean;
}

export interface BroadcastStatus {
  tone: BroadcastStatusTone;
  text: string;
  /** Second line: why fewer channels than expected get the stream. */
  detail?: string;
  offerUpgrade: boolean;
  action: BroadcastPrimaryAction;
  /** The switched-on channel the "Add stream key" button opens. */
  channelNeedingKey?: BroadcastChannel;
  /** Channels that are switched on and have a stream key. */
  readyChannels: BroadcastChannel[];
  /** OBS does not have this profile's current channels yet. */
  needsSync: boolean;
  /** The channels were edited after the last sync, so OBS still has the old ones. */
  changedSinceSync: boolean;
  /** Live through the cloud engine with edited channels: they can be updated without stopping. */
  canUpdateLive: boolean;
}

export interface ChannelNote {
  tone: "live" | "error" | "muted";
  text: string;
}

const channelCount = (n: number) => `${n} channel${n === 1 ? "" : "s"}`;
const hasKey = (channel: BroadcastChannel) => channel.streamKey.trim().length > 0;

export function getReadyChannels(profile: BroadcastPersonProfile): BroadcastChannel[] {
  return profile.channels.filter((c) => c.enabled && hasKey(c));
}

export function getBroadcastStatus(input: BroadcastStatusInput): BroadcastStatus {
  const { profile, obsConnected, isStreaming, timecode, allowed, exhausted } = input;
  const readyChannels = getReadyChannels(profile);
  const ready = readyChannels.length;
  const channelNeedingKey = profile.channels.find((c) => c.enabled && !hasKey(c));
  const target = input.target?.profileId === profile.id ? input.target : null;
  const freshness = getTargetFreshness(profile.id, readyChannels, target);
  const applied = freshness === "applied" ? target : null;
  const receiving = target?.destinations.filter((d) => d.ok) ?? [];

  // "Send only this to OBS" sets OBS to one channel; the other ready ones are not in OBS yet.
  const leftOut = applied !== null && readyChannels.some((c) => !applied.destinations.some((d) => d.id === c.id));

  const base = {
    readyChannels,
    channelNeedingKey,
    offerUpgrade: false,
    needsSync: ready > 0 && (freshness !== "applied" || leftOut),
    changedSinceSync: ready > 0 && freshness === "changed",
    canUpdateLive: isStreaming && target?.mode === "cloud" && ready > 0 && freshness === "changed",
  };

  if (isStreaming) {
    const live = { ...base, action: "stop" as const, tone: "live" as const };
    if (base.canUpdateLive) {
      return { ...live, text: uiText("dock.ui.live4", "Live · {{timecode}}", { timecode }), detail: uiText("dock.ui.youChangedTheChannelsUpdateThemNow", "You changed the channels. Update them now, the stream keeps running.") };
    }
    if (target?.mode === "cloud") return { ...live, text: uiText("dock.ui.liveOn", "Live on {{length}} · {{timecode}}", { length: channelCount(receiving.length), timecode }) };
    if (target && receiving[0]) {
      return { ...live, text: uiText("dock.ui.liveOn2", "Live on {{name}} · {{timecode}}", { name: receiving[0].name, timecode }), detail: ready > 1 ? target.note : undefined };
    }
    return { ...live, text: uiText("dock.ui.live4", "Live · {{timecode}}", { timecode }) };
  }

  const action: BroadcastPrimaryAction = !obsConnected
    ? "connect"
    : ready > 0
    ? "start"
    : profile.channels.length === 0
    ? "add-channel"
    : channelNeedingKey
    ? "add-key"
    : "blocked";

  if (ready === 0) {
    const text = profile.channels.length === 0
      ? uiText("dock.ui.addAChannelToGoLive", "Add a channel to go live")
      : channelNeedingKey
      ? uiText("dock.ui.addAStreamKeyToGoLive", "Add a stream key to go live")
      : uiText("dock.ui.turnOnAChannelToGoLive", "Turn on a channel to go live");
    return { ...base, action, tone: "idle", text };
  }

  if (ready > 1 && !allowed) {
    return { ...base, action, tone: "warning", text: uiText("dock.ui.yourPlanStreamsToOneChannelAt", "Your plan streams to one channel at a time"), offerUpgrade: true };
  }
  if (ready > 1 && exhausted) {
    return {
      ...base,
      action,
      tone: "warning",
      text: uiText("dock.ui.thisMonthsHoursAreUsedUp", "This month's hours are used up"),
      detail: uiText("dock.ui.obsWillStreamToOneChannelOnly", "OBS will stream to one channel only."),
      offerUpgrade: true,
    };
  }

  // The last sync could not include every channel: say how many really get the stream.
  if (applied && ready > 1 && applied.destinations.some((d) => !d.ok)) {
    return {
      ...base,
      action,
      tone: "warning",
      text: uiText("dock.ui.ofReady", "{{length}} of {{ready}} ready", { length: applied.destinations.filter((d) => d.ok).length, ready: channelCount(ready) }),
      detail: applied.mode === "direct" ? applied.note : undefined,
    };
  }

  return {
    ...base,
    action,
    tone: "ok",
    text: uiText("dock.ui.ready2", "{{ready}} ready", { ready: channelCount(ready) }),
    detail: leftOut && receiving[0]
      ? ready === 1
        ? uiText("dock.ui.obsSetToOneSendsAbove", "OBS itself is set to {{name}} only. Start live stream sends the channel above.", { name: receiving[0].name })
        : uiText("dock.ui.obsSetToOneSendsAll", "OBS itself is set to {{name}} only. Start live stream sends all {{total}}.", { name: receiving[0].name, total: ready })
      : undefined,
  };
}

/** The short line under a channel. Nothing to say means no line, so a healthy list stays clean. */
export function getChannelNote(
  profile: BroadcastPersonProfile,
  channel: BroadcastChannel,
  target: MultistreamTarget | null,
  isStreaming: boolean,
): ChannelNote | null {
  if (!channel.enabled || !hasKey(channel) || target?.profileId !== profile.id) return null;
  const freshness = getTargetFreshness(profile.id, getReadyChannels(profile), target);
  if (freshness !== "applied") return isStreaming ? { tone: "muted", text: uiText("dock.ui.notUpdatedYet", "Not updated yet") } : null;
  const outcome = target.destinations.find((d) => d.id === channel.id);
  // Sent to OBS on its own ("Use only this channel"): the others are not part of that stream.
  if (!outcome) return isStreaming ? { tone: "muted", text: uiText("dock.ui.notInThisStream", "Not in this stream") } : null;
  if (outcome.ok) return isStreaming ? { tone: "live", text: uiText("dock.ui.live2", "Live") } : null;
  // With one channel only, the reason is the same for all the others and is shown once, by the button.
  if (target.mode === "direct") return { tone: "muted", text: isStreaming ? uiText("dock.ui.notInThisStream", "Not in this stream") : uiText("dock.ui.wontGetTheStream", "Won't get the stream") };
  return { tone: "error", text: outcome.reason || uiText("dock.ui.couldNotBeAdded", "Could not be added") };
}
