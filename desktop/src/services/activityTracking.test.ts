import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanProblemReason,
  obsVersionFromUserAgent,
  resetActivityTrackingForTests,
  trackAppError,
  trackDockOpened,
  trackProblem,
  trackStudioShown,
  trackVmixConnected,
} from "./activityTracking";

describe("activityTracking", () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true });
  const sent = () => fetchMock.mock.calls.map(([, options]) => JSON.parse(options.body as string));

  beforeEach(() => {
    vi.unstubAllGlobals();
    const store = new Map<string, string>([["mce-device-id", "dev-1"], ["mce_auth_user_id", "user-1"]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    });
    fetchMock.mockClear();
    global.fetch = fetchMock;
    resetActivityTrackingForTests();
  });

  it("removes personal details from a problem", () => {
    expect(cleanProblemReason("No account for ada@church.org")).toBe("No account for (email)");
    expect(cleanProblemReason("Couldn't show “Amazing Grace” on the screen")).toBe("Couldn't show (name) on the screen");
    expect(cleanProblemReason(new Error("Cannot open C:\\Users\\Ada Obi\\Songs.db"))).toBe("Cannot open (file)");
    expect(cleanProblemReason("Cannot open /Users/ada/My Songs/a.db")).toBe("Cannot open (file)");
    expect(cleanProblemReason("Failed: https://example.com/p/secret?token=1")).toBe("Failed: https://example.com");
    expect(cleanProblemReason("x".repeat(400)).length).toBe(180);
    expect(cleanProblemReason(undefined)).toBe("");
  });

  it("sends the same problem once, and different ones each time", () => {
    trackProblem("obs_setup", "OBS is still starting up", { step: "Connecting to OBS…" });
    trackProblem("obs_setup", "OBS is still starting up");
    trackProblem("vmix_connect", "vMix did not answer in time");
    expect(sent().map((e) => [e.event, e.properties.area])).toEqual([["app_problem", "obs_setup"], ["app_problem", "vmix_connect"]]);
    expect(sent()[0].properties.step).toBe("Connecting to OBS…");
  });

  it("stops after a limit, so a broken screen cannot flood the server", () => {
    for (let i = 0; i < 100; i += 1) trackProblem("dock", `Error number ${i}`);
    expect(fetchMock).toHaveBeenCalledTimes(40);
  });

  it("ignores browser noise", () => {
    trackAppError(new Error("ResizeObserver loop completed with undelivered notifications."));
    trackAppError(Object.assign(new Error("cancelled"), { name: "AbortError" }));
    trackAppError(undefined);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("records a vMix connection once, however often the Dock checks", () => {
    trackVmixConnected("28.0.0.42", "4K");
    trackVmixConnected("28.0.0.42", "4K");
    expect(sent()).toHaveLength(1);
    expect(sent()[0].properties).toEqual({ version: "28.0.0.42", edition: "4K" });
  });

  it("counts the dock as opened in OBS only inside OBS", () => {
    expect(obsVersionFromUserAgent("Mozilla/5.0 Chrome/127 Safari/537.36 OBS/31.0.1")).toBe("31.0.1");
    expect(obsVersionFromUserAgent("Mozilla/5.0 Chrome/127")).toBeNull();
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 Chrome/127" });
    trackDockOpened("obs");
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 OBS/31.0.1" });
    trackDockOpened("obs");
    expect(sent()[0].event).toBe("obs_dock_opened");
  });

  it("marks Studio use and says what was shown", () => {
    trackStudioShown("bible", "lower-third");
    trackStudioShown("media", "fullscreen", "video");
    trackStudioShown("worship", "fullscreen", undefined, { songTitle: "Amazing Grace", section: "Chorus", themeName: undefined });
    expect(sent().map((e) => [e.event, e.properties])).toEqual([
      ["bible_present", { source: "studio", overlayMode: "lower-third" }],
      ["media_presented", { source: "studio", type: "video" }],
      ["worship_song_presented", { source: "studio", overlayMode: "fullscreen", songTitle: "Amazing Grace", section: "Chorus" }],
    ]);
  });
});
