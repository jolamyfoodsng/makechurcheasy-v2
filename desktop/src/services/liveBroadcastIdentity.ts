/**
 * liveBroadcastIdentity.ts — which speaker profile is actually going out right now.
 *
 * OBS knows only a server address and a stream key. It has no idea the key belongs to
 * "Saviours Assembly". So when someone starts the stream from OBS itself - which plenty
 * of people do, out of habit - the app has no way to say whose broadcast is running.
 *
 * This reads the key back out of OBS and matches it against what each profile was last
 * synced with, so the app and the Dock can name the profile on air. The match works even
 * when the sync happened days ago, or on the other computer in the church, because the
 * key itself is the evidence rather than anything this machine remembers doing.
 */

import type { BroadcastPersonProfile } from "./broadcastSettingsService";
import { findProfileIdByCloudStreamKey, getMultistreamTarget } from "./multistreamState";

export interface LiveBroadcast {
  /** OBS is streaming right now. */
  live: boolean;
  profileId: string | null;
  profileName: string | null;
  /** "cloud" - through our broadcasting engine; "direct" - straight to one platform. */
  mode: "cloud" | "direct" | null;
  /** For a direct stream, the destination the key belongs to. */
  channelName?: string;
  /**
   * How the profile was identified.
   *   "key"    - the key OBS is using matches one we set up. Certain.
   *   "synced" - the key matched nothing, so this is the last profile synced from
   *              this machine. A good guess, not proof.
   *   "none"   - streaming, but with a key that is not ours at all.
   */
  via: "key" | "synced" | "none";
}

export const NOT_LIVE: LiveBroadcast = { live: false, profileId: null, profileName: null, mode: null, via: "none" };

interface StreamServiceSnapshot {
  key: string;
  server: string;
}

/** Pull the key and server out of whatever shape OBS returned. */
export function readStreamService(settings: Record<string, unknown> | undefined | null): StreamServiceSnapshot {
  const key = typeof settings?.key === "string" ? settings.key.trim() : "";
  const server = typeof settings?.server === "string" ? settings.server.trim() : "";
  return { key, server };
}

/**
 * Match a live stream key to the profile that owns it.
 * Pure, so the matching can be tested without OBS.
 */
export function identifyProfile(
  snapshot: StreamServiceSnapshot,
  profiles: readonly BroadcastPersonProfile[],
): Omit<LiveBroadcast, "live"> {
  const { key } = snapshot;

  if (key) {
    // Our cloud engine: one key per profile, handed out at sync time.
    const cloudProfileId = findProfileIdByCloudStreamKey(key);
    if (cloudProfileId) {
      const profile = profiles.find((p) => p.id === cloudProfileId);
      if (profile) {
        return { profileId: profile.id, profileName: profile.nickname || profile.name, mode: "cloud", via: "key" };
      }
    }

    // Straight to a platform: the key belongs to one of the profile's own destinations.
    for (const profile of profiles) {
      const channel = profile.channels.find((c) => c.streamKey.trim() === key);
      if (channel) {
        return {
          profileId: profile.id,
          profileName: profile.nickname || profile.name,
          mode: "direct",
          channelName: channel.name,
          via: "key",
        };
      }
    }
  }

  // The key is not one of ours, or there is no key to read. Fall back to the last sync
  // from this machine, which is right far more often than it is wrong - but say so.
  const target = getMultistreamTarget();
  if (target) {
    const profile = profiles.find((p) => p.id === target.profileId);
    return {
      profileId: target.profileId,
      profileName: profile?.nickname || target.profileName,
      mode: target.mode,
      via: "synced",
    };
  }

  return { profileId: null, profileName: null, mode: null, via: "none" };
}

interface ObsLike {
  isConnected: boolean;
  getStreamStatus(): Promise<{ outputActive: boolean }>;
  getStreamServiceSettings(): Promise<{ streamServiceSettings: Record<string, unknown> }>;
}

/** Ask OBS whether it is live and, if so, whose profile is on air. */
export async function readLiveBroadcast(
  client: ObsLike,
  profiles: readonly BroadcastPersonProfile[],
): Promise<LiveBroadcast> {
  if (!client.isConnected) return NOT_LIVE;
  try {
    const status = await client.getStreamStatus();
    if (!status?.outputActive) return NOT_LIVE;
    let snapshot: StreamServiceSnapshot = { key: "", server: "" };
    try {
      const settings = await client.getStreamServiceSettings();
      snapshot = readStreamService(settings?.streamServiceSettings);
    } catch {
      // Older OBS builds can refuse this while live; the sync fallback still names a profile.
    }
    return { live: true, ...identifyProfile(snapshot, profiles) };
  } catch {
    return NOT_LIVE;
  }
}
