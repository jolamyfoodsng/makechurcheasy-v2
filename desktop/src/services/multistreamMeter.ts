/**
 * multistreamMeter.ts — counts multi-stream time and reports it to the account.
 *
 * Shared by the Multi-Stream screens and the always-on meter (useMultistreamMeter), so
 * time counts whichever tab is open. Repeat calls are cheap and never count twice: the
 * local meter measures from the last beat, and reports to the server are spaced out.
 */

import {
  endMultistreamHeartbeat,
  recordMultistreamHeartbeat,
  reportMultistreamStatus,
  type MultistreamUsageInfo,
} from "./broadcastUsageService";
import { getMultistreamTarget, isCloudTargetFor } from "./multistreamState";

/**
 * Hours are used only while OBS is really going through the multi-stream engine. A stream
 * sent straight to one channel uses none. Returns the new usage, or null when nothing counted.
 */
export function meterMultistream(streaming: boolean, planHours: number, allowed = true): MultistreamUsageInfo | null {
  const target = getMultistreamTarget();
  const cloudLive = streaming && Boolean(target && isCloudTargetFor(target.profileId, target));
  const liveDestinations = cloudLive && target ? target.destinations.filter((d) => d.ok) : [];
  void reportMultistreamStatus({
    active: cloudLive,
    profileName: target?.profileName || "",
    channels: liveDestinations.map((d) => ({ name: d.name, platform: d.platform })),
  });
  if (!cloudLive) {
    endMultistreamHeartbeat();
    return null;
  }
  return allowed ? recordMultistreamHeartbeat(planHours) : null;
}
