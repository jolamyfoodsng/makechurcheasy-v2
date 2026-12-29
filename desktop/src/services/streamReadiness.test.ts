import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStreamReadiness, type ObsServiceSnapshot } from "./streamReadiness";
import { destinationsFingerprint, saveCachedCloudIngest, type MultistreamTarget } from "./multistreamState";
import type { BroadcastChannel, BroadcastPersonProfile } from "./broadcastSettingsService";

const yt: BroadcastChannel = { id: "yt", name: "Main YouTube", platform: "youtube", streamKey: "yt-key", serverUrl: "auto", enabled: true };
const fb: BroadcastChannel = { id: "fb", name: "Church Facebook", platform: "facebook", streamKey: "fb-key", serverUrl: "", enabled: true };
const custom: BroadcastChannel = { id: "cu", name: "Church site", platform: "custom", streamKey: "cu-key", serverUrl: "rtmp://one.test/live", enabled: true };
const profile = (...channels: BroadcastChannel[]): BroadcastPersonProfile => ({ id: "p1", name: "Church", nickname: "Church", color: "#fff", channels });
const sent = (p: BroadcastPersonProfile, extra: Partial<MultistreamTarget> = {}): MultistreamTarget => ({
  mode: p.channels.length > 1 ? "cloud" : "direct", profileId: "p1", profileName: "Church",
  channelIds: p.channels.map((c) => c.id),
  destinations: p.channels.map((c) => ({ id: c.id, name: c.name, platform: c.platform, ok: true })),
  fingerprint: destinationsFingerprint(p.channels), syncedAt: 100, ...extra,
});
const inObs = (key: string, server = "auto", readAt = 200): ObsServiceSnapshot => ({ key, server, readAt });
const check = (p: BroadcastPersonProfile, target: MultistreamTarget | null, service: ObsServiceSnapshot | null, over = {}) =>
  getStreamReadiness({ profile: p, target, service, obs: true, checking: false, streaming: false, ...over });

describe("getStreamReadiness", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  });

  it("is ready when OBS already has the only channel, whatever the last send says", () => {
    const r = check(profile(yt), null, inObs("yt-key"));
    expect(r).toMatchObject({ state: "ready", needsSend: false, headline: "OBS will stream to Main YouTube." });
    expect(r.rows.yt).toMatchObject({ text: "Ready", inObs: true });
  });

  it("asks to send when OBS was changed to another key after the last send", () => {
    const p = profile(yt);
    const r = check(p, sent(p), inObs("someone-else"));
    expect(r).toMatchObject({ state: "unsent", needsSend: true });
    expect(r.rows.yt).toMatchObject({ text: "Not sent yet", inObs: false });
  });

  it("ignores what OBS said before the last send", () => {
    const p = profile(yt);
    expect(check(p, sent(p), inObs("old", "auto", 50)).state).toBe("ready");
  });

  it("notices an edited server even though the stream key is the same", () => {
    const edited = profile({ ...custom, serverUrl: "rtmp://two.test/live" });
    expect(check(edited, sent(profile(custom)), inObs("cu-key", "rtmp://one.test/live")).state).toBe("unsent");
    expect(check(edited, null, inObs("cu-key", "rtmp://two.test/live/")).state).toBe("ready");
  });

  it("never shows a switched-off channel as being in OBS", () => {
    const r = check(profile({ ...yt, enabled: false }), null, inObs("yt-key"));
    expect(r.state).toBe("empty");
    expect(r.rows.yt).toMatchObject({ text: "Off", inObs: false });
  });

  it("compares several channels with the profile's own multi-stream key", () => {
    const p = profile(yt, fb);
    saveCachedCloudIngest("p1", { fingerprint: destinationsFingerprint(p.channels), ingestUrl: "rtmps://x", streamKey: "cloud-key", savedAt: Date.now() });
    expect(check(p, sent(p), inObs("cloud-key"))).toMatchObject({ state: "ready", headline: "OBS will stream to 2 channels." });
    expect(check(p, sent(p), inObs("other-key")).state).toBe("unsent");
  });

  it("says when OBS has only one of several channels", () => {
    const p = profile(yt, fb);
    const one = sent(p, { mode: "direct", channelIds: ["yt"], fingerprint: undefined });
    const r = check(p, one, inObs("yt-key"));
    expect(r).toMatchObject({ state: "unsent", needsSend: true });
    expect(r.headline).toContain("OBS only has Main YouTube");
    expect(r.rows.yt.text).toBe("In OBS");
    expect(r.rows.fb.text).toBe("Not sent yet");
  });

  it("does not promise the rest when the plan streams to one channel", () => {
    const r = check(profile(yt, fb), null, inObs("yt-key"), { multi: false });
    expect(r).toMatchObject({ state: "ready", needsSend: false, headline: "OBS will stream to Main YouTube." });
    expect(r.rows.fb.text).toBe("Not included");
  });

  it("explains a channel that could not be included", () => {
    const p = profile(yt, fb);
    const partial = sent(p, { channelIds: ["yt"], destinations: [
      { id: "yt", name: "Main YouTube", platform: "youtube", ok: true },
      { id: "fb", name: "Church Facebook", platform: "facebook", ok: false, reason: "Rejected: Invalid stream key" },
    ] });
    const r = check(p, partial, null, { streaming: true });
    expect(r.headline).toBe("Live on Main YouTube.");
    expect(r.rows.fb).toMatchObject({ text: "Rejected: Invalid stream key", tone: "error" });
  });

  it("claims nothing about OBS while it is not connected", () => {
    const p = profile(yt);
    const r = check(p, sent(p), null, { obs: false });
    expect(r.state).toBe("offline");
    expect(r.rows.yt).toMatchObject({ text: "Waiting for OBS", inObs: false });
  });

  it("only offers a live update when the stream runs through the multi-stream engine", () => {
    const edited = profile(yt, { ...fb, streamKey: "new" });
    expect(check(edited, sent(profile(yt, fb)), null, { streaming: true }).needsSend).toBe(true);
    expect(check(edited, sent(profile(yt)), null, { streaming: true }).needsSend).toBe(false);
  });
});
