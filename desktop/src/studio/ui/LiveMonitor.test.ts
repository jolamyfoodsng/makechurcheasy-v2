import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../services/overlayUrl", () => ({ getOverlayBaseUrl: async () => "" }));
vi.mock("../../services/productionSettings", () => ({ buildDockProductionSettingsPayload: async () => ({}) }));
vi.mock("../../dock/dockOverlayBridge", () => ({ overlayBridge: { publish: vi.fn() } }));
vi.mock("../../dock/dockObsClient", () => ({ dockObsClient: {} }));

import { OUTPUT_PAGE_REV, setPreviewState, setProgramScreen } from "../studioEngine";
import { describeLive, liveSnapshot } from "./LiveMonitor";

const live = { label: "John 3:16", mode: "fullscreen" as const };
const base = { active: "bible" as const, media: null, live, camera: undefined };

describe("what the Live screen says", () => {
  it("names the item on the screen", () => {
    expect(describeLive({ ...base, screen: "live" })).toEqual({ tone: "live", tag: "LIVE", name: "John 3:16" });
  });
  it("never says LIVE while the screen is black or shows the logo", () => {
    expect(describeLive({ ...base, screen: "black" })).toEqual({ tone: "black", tag: "BLACK", name: "John 3:16 is hidden" });
    expect(describeLive({ ...base, screen: "logo" })).toEqual({ tone: "logo", tag: "LOGO", name: "John 3:16 is hidden" });
    expect(describeLive({ ...base, active: null, live: null, screen: "black" }).name).toBe("The screen is black");
  });
  it("says when nothing is on the screen", () => {
    expect(describeLive({ ...base, active: null, live: null, screen: "live" })).toMatchObject({ tone: "empty", name: "Nothing on the screen" });
  });
});

describe("when the Live screen redraws", () => {
  it("not for a change that is only in Preview, but at once when the screen changes", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    const before = liveSnapshot();
    await setPreviewState(null, null, "fullscreen");
    expect(liveSnapshot()).toBe(before);
    await setProgramScreen("black");
    expect(liveSnapshot()).not.toBe(before);
    expect(liveSnapshot()).toMatchObject({ tone: "black", covered: true });
    vi.unstubAllGlobals();
  });
});

describe("output page", () => {
  const html = readFileSync(new URL("../../../public/studio-output.html", import.meta.url), "utf8");
  it("gives each feed its own overlay name, so Preview and Alternate never reach the audience's screen", () => {
    const naming = html.match(/getAttribute\('data-src'\)(\.replace\('mceSource=studio-output-', 'mceSource=studio-output-' \+ feed \+ '-'\))/);
    expect(naming).not.toBeNull();
    const sources = [...html.matchAll(/data-src="([^"]+)"/g)].map((m) => m[1]).filter((src) => src.includes("mceSource="));
    expect(sources).toHaveLength(3);
    for (const src of sources) expect(src).toContain("mceSource=studio-output-");
  });
  it("makes screens that are already open reload the new page", () => {
    expect(html).toContain(`var PAGE_REV = ${OUTPUT_PAGE_REV};`);
  });
});
