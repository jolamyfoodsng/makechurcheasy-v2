import { describe, expect, it } from "vitest";
import type { BroadcastChannel, BroadcastPersonProfile } from "../../services/broadcastSettingsService";
import { destinationsFingerprint, type MultistreamTarget } from "../../services/multistreamState";
import { getBroadcastStatus, getChannelNote, type BroadcastStatusInput } from "./dockBroadcastStatus";

const ch = (id: string, over: Partial<BroadcastChannel> = {}): BroadcastChannel => ({
  id, name: id, platform: "youtube", streamKey: `key-${id}`, serverUrl: "", enabled: true, ...over,
});
const profileOf = (...channels: BroadcastChannel[]): BroadcastPersonProfile => ({ id: "p", name: "Sunday", nickname: "Sunday", color: "#000", channels });
const targetOf = (profile: BroadcastPersonProfile, over: Partial<MultistreamTarget> = {}): MultistreamTarget => {
  const sent = profile.channels.filter((c) => c.enabled && c.streamKey);
  return {
    mode: "cloud", profileId: "p", profileName: "Sunday", channelIds: sent.map((c) => c.id),
    destinations: sent.map((c) => ({ id: c.id, name: c.name, platform: c.platform, ok: true })),
    fingerprint: destinationsFingerprint(sent), syncedAt: 1, ...over,
  };
};
const status = (profile: BroadcastPersonProfile, over: Partial<BroadcastStatusInput> = {}) =>
  getBroadcastStatus({ profile, target: null, obsConnected: true, isStreaming: false, timecode: "00:01:02", allowed: true, exhausted: false, ...over });

describe("getBroadcastStatus: before going live", () => {
  const two = profileOf(ch("yt"), ch("fb"));

  it("says how many channels are ready and offers Start", () => {
    expect(status(two)).toMatchObject({ tone: "ok", text: "2 channels ready", action: "start", needsSync: true });
    expect(status(profileOf(ch("yt")))).toMatchObject({ text: "1 channel ready" });
    expect(status(two, { target: targetOf(two) })).toMatchObject({ needsSync: false });
  });

  it("offers to connect first when OBS is not connected", () => {
    expect(status(two, { obsConnected: false }).action).toBe("connect");
  });

  it("asks for the missing piece", () => {
    expect(status(profileOf())).toMatchObject({ action: "add-channel" });
    const missing = status(profileOf(ch("off", { enabled: false, streamKey: "" }), ch("fb", { streamKey: " " })));
    expect(missing.action).toBe("add-key");
    expect(missing.channelNeedingKey?.id).toBe("fb");
    expect(status(profileOf(ch("yt", { enabled: false })))).toMatchObject({ action: "blocked", text: "Turn on a channel to go live" });
  });

  it("is honest about plan and hour limits", () => {
    expect(status(two, { allowed: false, exhausted: true })).toMatchObject({ tone: "warning", offerUpgrade: true, text: "Your plan streams to one channel at a time" });
    expect(status(two, { exhausted: true })).toMatchObject({ tone: "warning", offerUpgrade: true, text: "This month's hours are used up" });
    // One channel never needs multi-streaming, so no warning.
    expect(status(profileOf(ch("yt")), { allowed: false, exhausted: true }).tone).toBe("ok");
  });

  it("says when the last sync left a channel out", () => {
    const target = targetOf(two);
    target.destinations[1] = { ...target.destinations[1], ok: false, reason: "Bad key" };
    expect(status(two, { target })).toMatchObject({ tone: "warning", text: "1 of 2 channels ready" });
    expect(getChannelNote(two, two.channels[1], target, false)).toEqual({ tone: "error", text: "Bad key" });
    expect(getChannelNote(two, two.channels[0], target, false)).toBeNull();
  });

  it("says when OBS was given one channel on its own", () => {
    const only = targetOf(two, { mode: "direct", fingerprint: undefined, channelIds: ["fb"] });
    only.destinations = only.destinations.filter((d) => d.id === "fb");
    expect(status(two, { target: only })).toMatchObject({
      text: "2 channels ready",
      needsSync: true,
      detail: "OBS itself is set to fb only. Start live stream sends all 2.",
    });
    expect(status(profileOf(ch("fb")), { target: only })).toMatchObject({ needsSync: false, detail: undefined });
  });

  it("ignores what was synced for another profile", () => {
    const other = targetOf(two, { profileId: "other" });
    expect(status(two, { target: other })).toMatchObject({ text: "2 channels ready", needsSync: true });
    expect(getChannelNote(two, two.channels[0], other, true)).toBeNull();
  });
});

describe("getBroadcastStatus: live", () => {
  const two = profileOf(ch("yt"), ch("fb"));
  const live = { isStreaming: true };

  it("counts only the channels that receive the stream", () => {
    expect(status(two, { ...live, target: targetOf(two) })).toMatchObject({ tone: "live", action: "stop", text: "Live on 2 channels · 00:01:02", canUpdateLive: false });
    expect(getChannelNote(two, two.channels[0], targetOf(two), true)).toEqual({ tone: "live", text: "Live" });
  });

  it("names the one channel, and why, when OBS streams direct", () => {
    const target = targetOf(two, { mode: "direct", note: "Hours used up." });
    target.destinations[1] = { ...target.destinations[1], ok: false, reason: "Hours used up." };
    expect(status(two, { ...live, target })).toMatchObject({ text: "Live on yt · 00:01:02", detail: "Hours used up." });
    expect(getChannelNote(two, two.channels[1], target, true)).toEqual({ tone: "muted", text: "Not in this stream" });
  });

  it("lets edited channels be updated without stopping, only through the cloud engine", () => {
    const target = targetOf(two);
    const edited = profileOf(ch("yt"), ch("fb"), ch("new"));
    expect(status(edited, { ...live, target }).canUpdateLive).toBe(true);
    expect(status(edited, { ...live, target: { ...target, mode: "direct" } }).canUpdateLive).toBe(false);
  });

  it("can always be stopped, even if a channel lost its key or OBS shows as disconnected", () => {
    expect(status(profileOf(ch("yt", { streamKey: "" })), { ...live, obsConnected: false }).action).toBe("stop");
  });

  it("does not claim a channel when the stream was started with someone else's settings", () => {
    expect(status(two, live).text).toBe("Live · 00:01:02");
  });
});
