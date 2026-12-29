import { describe, expect, it } from "vitest";
import { obsManualReason } from "./ObsConnectFlow";

const found = { installed: true, running: false, portable: false, installPath: "D:\\obs-studio\\bin\\64bit\\obs64.exe", platform: "Windows" };

describe("Connect to OBS: which copies of OBS are set up automatically", () => {
  it("sets up an installed OBS, open or closed", () => {
    expect(obsManualReason(found)).toBeNull();
    expect(obsManualReason({ ...found, running: true })).toBeNull();
  });

  it("never calls OBS missing while it is open", () => {
    expect(obsManualReason({ ...found, running: true, installed: false, installPath: null })).toContain("OBS is open");
  });

  it("leaves a portable copy alone and points to manual setup", () => {
    expect(obsManualReason({ ...found, running: true, portable: true })).toContain("portable");
  });

  it("leaves a missing OBS to the download screen", () => {
    expect(obsManualReason({ ...found, installed: false, installPath: null })).toBeNull();
  });
});
