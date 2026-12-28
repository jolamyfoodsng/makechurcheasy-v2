import { beforeEach, describe, expect, it } from "vitest";
import { getMultistreamUsageInfo, resetMultistreamUsage } from "./broadcastUsageService";
import { meterMultistream } from "./multistreamMeter";
import { setMultistreamTarget } from "./multistreamState";

const target = { profileId: "p1", profileName: "Main", channelIds: ["a"], destinations: [], syncedAt: 0 };

describe("meterMultistream", () => {
  beforeEach(() => resetMultistreamUsage());

  it("counts while live through the multi-stream engine", () => {
    setMultistreamTarget({ ...target, mode: "cloud" });
    expect(meterMultistream(true, 20)?.usedSeconds).toBe(2);
  });

  it("uses no hours for a stream sent straight to one channel, or when not live", () => {
    setMultistreamTarget({ ...target, mode: "direct" });
    expect(meterMultistream(true, 20)).toBeNull();
    setMultistreamTarget({ ...target, mode: "cloud" });
    expect(meterMultistream(false, 20)).toBeNull();
    expect(getMultistreamUsageInfo(20).usedSeconds).toBe(0);
  });
});
