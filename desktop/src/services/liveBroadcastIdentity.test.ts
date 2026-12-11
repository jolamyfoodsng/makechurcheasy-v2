import { describe, expect, it } from "vitest";
import { identifyProfile, readStreamService } from "./liveBroadcastIdentity";
import type { BroadcastPersonProfile } from "./broadcastSettingsService";

function profile(id: string, nickname: string, channels: Array<[string, string]>): BroadcastPersonProfile {
  return {
    id,
    name: `${nickname} full name`,
    nickname,
    color: "#10B981",
    channels: channels.map(([name, streamKey], i) => ({
      id: `${id}-c${i}`,
      name,
      platform: "youtube" as const,
      streamKey,
      serverUrl: "",
      enabled: true,
    })),
  };
}

const profiles = [
  profile("p1", "Saviours Assembly", [["Church YouTube", "yt-key-aaa"]]),
  profile("p2", "PHO", [["Pastor YouTube", "yt-key-bbb"], ["Facebook", "fb-key-ccc"]]),
];

describe("naming the profile that is on air", () => {
  it("reads the key and server out of what OBS returns", () => {
    expect(readStreamService({ key: "  abc  ", server: " rtmps://x/live/ " })).toEqual({
      key: "abc",
      server: "rtmps://x/live/",
    });
    expect(readStreamService(undefined)).toEqual({ key: "", server: "" });
    expect(readStreamService({ key: 42 } as never)).toEqual({ key: "", server: "" });
  });

  it("matches a direct stream key to the profile and destination that own it", () => {
    const found = identifyProfile({ key: "fb-key-ccc", server: "" }, profiles);
    expect(found.profileId).toBe("p2");
    expect(found.profileName).toBe("PHO");
    expect(found.mode).toBe("direct");
    expect(found.channelName).toBe("Facebook");
    // Matched on the key itself, so this is certain rather than a guess.
    expect(found.via).toBe("key");
  });

  it("picks the right profile when two profiles both stream to YouTube", () => {
    expect(identifyProfile({ key: "yt-key-aaa", server: "" }, profiles).profileId).toBe("p1");
    expect(identifyProfile({ key: "yt-key-bbb", server: "" }, profiles).profileId).toBe("p2");
  });

  it("names nobody when the key belongs to something we did not set up", () => {
    const found = identifyProfile({ key: "someone-elses-key", server: "" }, profiles);
    expect(found.profileId).toBeNull();
    expect(found.profileName).toBeNull();
    expect(found.via).toBe("none");
  });

  it("does not match an empty key to a profile that has no key yet", () => {
    const blank = [profile("p3", "Unused", [["Nothing", ""]])];
    expect(identifyProfile({ key: "", server: "" }, blank).profileId).toBeNull();
  });
});
