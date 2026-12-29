/**
 * streamReadiness.ts — the one answer to "is OBS ready to stream this profile?".
 *
 * Combines what OBS reports right now (stream key and server) with the record of the last send,
 * so the headline, the Send button and every channel row always say the same thing.
 */

import {
  buildObsStreamServiceSettings,
  type BroadcastChannel,
  type BroadcastPersonProfile,
} from "./broadcastSettingsService";
import {
  destinationsFingerprint,
  getCachedCloudIngest,
  getTargetFreshness,
  type MultistreamTarget,
} from "./multistreamState";

/** What OBS said it is pointed at, and when it was asked. */
export interface ObsServiceSnapshot {
  key: string;
  server: string;
  readAt: number;
}

export type StreamReadinessState = "checking" | "offline" | "empty" | "unsent" | "ready" | "live" | "live-other";
export type StreamStatusTone = "ready" | "warning" | "error" | "muted";

export interface StreamReadiness {
  state: StreamReadinessState;
  headline: string;
  tone: StreamStatusTone;
  /** OBS does not have these channels yet, and sending them now would help. */
  needsSend: boolean;
  /** Why fewer channels than asked (plan, hours…), when that applies. */
  note?: string;
  rows: Record<string, { text: string; tone: StreamStatusTone; inObs: boolean }>;
}

const cleanServer = (server: string) => server.trim().replace(/\/+$/, "").toLowerCase();

export function getStreamReadiness({ profile, target, obs, service, checking, streaming, multi = true }: {
  profile: BroadcastPersonProfile;
  target: MultistreamTarget | null;
  /** OBS is connected. */
  obs: boolean;
  service: ObsServiceSnapshot | null;
  checking: boolean;
  streaming: boolean;
  /** The plan can stream to several channels at once. */
  multi?: boolean;
}): StreamReadiness {
  const delivery = profile.channels.filter((ch) => ch.enabled && ch.streamKey.trim());
  const freshness = getTargetFreshness(profile.id, delivery, target);
  // "Send this channel to OBS" records no fingerprint: it covers that one channel, not the whole profile.
  const covers = Boolean(target?.fingerprint) || (delivery.length === 1 && Boolean(target?.channelIds.includes(delivery[0].id)));
  const sent = target && freshness === "applied" && covers ? target : null;
  // A reading taken before the last send says nothing about what OBS has now.
  const live = service && service.key && (!target || service.readAt >= target.syncedAt) ? service : null;

  const holdsChannel = (ch: BroadcastChannel): boolean => {
    if (!live || live.key !== ch.streamKey.trim()) return false;
    const wanted = buildObsStreamServiceSettings(ch);
    const server = String(wanted.streamServiceSettings.server ?? "");
    if (cleanServer(server) === cleanServer(live.server)) return true;
    // Built-in services can use any of the platform's servers, unless the server was just edited here.
    return wanted.streamServiceType === "rtmp_common" && freshness !== "changed";
  };

  const matches = (): boolean => {
    if (delivery.length === 0) return false;
    if (delivery.length === 1) return live ? holdsChannel(delivery[0]) : Boolean(sent);
    if (!sent) return false;
    if (!live) return true;
    if (sent.mode === "direct") return delivery.some((ch) => sent.channelIds.includes(ch.id) && holdsChannel(ch));
    const cloudKey = getCachedCloudIngest(profile.id, destinationsFingerprint(delivery))?.streamKey.trim();
    return cloudKey ? cloudKey === live.key : !delivery.some((ch) => ch.streamKey.trim() === live.key);
  };

  // Without multi-streaming, one channel in OBS is all there is to send.
  const single = !multi && delivery.length > 1 ? delivery.find(holdsChannel) : undefined;
  const matched = Boolean(single) || matches();
  const included = single ? [single] : matched
    ? delivery.length === 1 ? delivery : delivery.filter((ch) => !sent || sent.channelIds.includes(ch.id))
    : [];
  /** One of several channels is in OBS on its own. */
  const only = matched ? undefined : delivery.find(holdsChannel);
  const where = included.length === 1 ? included[0].name : `${included.length} channels`;

  let state: StreamReadinessState;
  let headline: string;
  let tone: StreamStatusTone = "muted";
  let needsSend = false;
  if (checking) {
    state = "checking";
    headline = "Checking OBS…";
  } else if (!obs) {
    state = "offline";
    headline = "Connect to OBS to see where your stream will go.";
    needsSend = delivery.length > 0 && !sent;
  } else if (delivery.length === 0 && !streaming) {
    state = "empty";
    headline = profile.channels.length === 0
      ? "No channels yet."
      : profile.channels.some((ch) => ch.enabled) ? "Add a stream key to go live." : "Turn on a channel to go live.";
  } else if (streaming && matched) {
    state = "live";
    headline = `Live on ${where}.`;
    tone = "ready";
  } else if (streaming) {
    state = "live-other";
    tone = "warning";
    // Only a stream already going through the broadcasting engine can be updated while live.
    needsSend = delivery.length > 0 && target?.mode === "cloud" && target.profileId === profile.id;
    headline = needsSend
      ? "You are live. Press Send to OBS to update your channels; the stream keeps running."
      : "You are live with a different setup. Stop the stream before you send this one.";
  } else if (matched) {
    state = "ready";
    headline = `OBS will stream to ${where}.`;
    tone = "ready";
  } else {
    state = "unsent";
    tone = "warning";
    needsSend = true;
    headline = only
      ? `OBS only has ${only.name}. Press Send to OBS to include the rest.`
      : `${delivery.length === 1 ? "This channel is" : "These channels are"} not in OBS yet. Press Send to OBS.`;
  }

  const rows: StreamReadiness["rows"] = {};
  for (const ch of profile.channels) {
    const inObs = (state === "ready" || state === "live") && included.some((c) => c.id === ch.id)
      || state === "unsent" && only?.id === ch.id;
    const refused = sent?.destinations.find((d) => d.id === ch.id && !d.ok);
    if (!ch.enabled) rows[ch.id] = { text: "Off", tone: "muted", inObs: false };
    else if (!ch.streamKey.trim()) rows[ch.id] = { text: "Stream key missing", tone: "error", inObs: false };
    else if (inObs) {
      rows[ch.id] = { text: state === "live" ? "Receiving the stream" : state === "ready" ? "Ready" : "In OBS", tone: "ready", inObs: true };
    } else if (refused && matched && state !== "offline" && state !== "checking") {
      rows[ch.id] = { text: refused.reason || "Not included", tone: "error", inObs: false };
    } else if (state === "checking" || state === "offline") {
      rows[ch.id] = { text: "Waiting for OBS", tone: "muted", inObs: false };
    } else if (matched) rows[ch.id] = { text: "Not included", tone: "muted", inObs: false };
    else rows[ch.id] = { text: "Not sent yet", tone: "muted", inObs: false };
  }

  return {
    state, headline, tone, needsSend, rows,
    note: matched && (state === "ready" || state === "live") ? sent?.note : undefined,
  };
}
