import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/overlayUrl", () => ({ getOverlayBaseUrl: async () => "http://127.0.0.1:45678" }));
vi.mock("../services/productionSettings", () => ({ buildDockProductionSettingsPayload: async () => ({}) }));
vi.mock("../dock/dockOverlayBridge", () => ({ overlayBridge: { publish: vi.fn() } }));
vi.mock("../dock/dockObsClient", () => ({
  dockObsClient: {
    buildStudioOverlayPacket: ({ text, reference, mode }: { text: string; reference: string; mode: string }) => ({ data: { slide: { text, reference }, mode, live: true, blanked: false }, css: "" }),
  },
}));

import type { StudioSlide } from "./studioEngine";

const verse: StudioSlide = { key: "bible:Romans:8:4", module: "bible", label: "4", text: "Verse four", reference: "Romans 8:4", itemTitle: "Romans 8" };
const other: StudioSlide = { ...verse, key: "bible:Romans:8:5", text: "Verse five", reference: "Romans 8:5" };

/** The local server: it keeps the last state it was given, like the real one, while the page reloads. */
let server: Record<string, unknown> | null = null;
let posts: Array<Record<string, unknown>> = [];
let holdRead: Promise<void> = Promise.resolve();
const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
  if (init?.method === "POST") {
    server = JSON.parse(String(init.body)) as Record<string, unknown>;
    posts.push(server);
    return new Response("{}");
  }
  await holdRead;
  return new Response(JSON.stringify(server ?? {}));
});

/** A freshly loaded page: the engine starts empty. */
async function loadPage() {
  vi.resetModules();
  return import("./studioEngine");
}

describe("reloading the Studio", () => {
  beforeEach(() => {
    server = null;
    posts = [];
    holdRead = Promise.resolve();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("keeps the live verse on the screen", async () => {
    await (await loadPage()).goLive(verse, null, "fullscreen", "fade");
    const before = server as Record<string, unknown>;
    posts = [];
    const page = await loadPage();
    // What the Studio does as it opens: read back, and publish its own settings at the same time.
    const restored = page.restoreProgram();
    const done = [page.setPreviewState(null, null, "fullscreen"), page.setProgramMix([]), page.setProgramBrand({ churchName: "Grace" })];
    const state = await restored;
    await Promise.all(done);
    expect(state.live).toMatchObject({ label: "Romans 8:4", mode: "fullscreen", slide: { key: verse.key } });
    // No update in between may take it off.
    expect(posts.length).toBeGreaterThan(0);
    for (const post of posts) {
      expect(post.active).toBe("bible");
      expect(post.packets).toEqual(before.packets);
      expect(Number(post.revision)).toBeGreaterThan(Number(before.revision));
    }
  });

  it("keeps a black screen black", async () => {
    const first = await loadPage();
    await first.goLive(verse, null, "fullscreen", "fade");
    await first.setProgramScreen("black");
    const page = await loadPage();
    expect((await page.restoreProgram()).screen).toBe("black");
    await page.setProgramMix([]);
    expect(server?.screen).toBe("black");
  });

  it("something sent while reading back wins over the older verse", async () => {
    await (await loadPage()).goLive(verse, null, "fullscreen", "fade");
    let release = () => {};
    holdRead = new Promise((resolve) => { release = resolve; });
    const page = await loadPage();
    const restored = page.restoreProgram();
    const sent = page.goLive(other, null, "fullscreen", "fade");
    release();
    await Promise.all([restored, sent]);
    expect(page.getProgramState().live?.label).toBe("Romans 8:5");
    expect((server?.live as { label: string }).label).toBe("Romans 8:5");
  });

  it("starts empty when the app itself was restarted, and when the server does not answer", async () => {
    expect((await (await loadPage()).restoreProgram()).active).toBeNull();
    const page = await loadPage();
    const offline = () => Promise.reject(new Error("offline"));
    fetchMock.mockImplementationOnce(offline).mockImplementationOnce(offline).mockImplementationOnce(offline);
    expect((await page.restoreProgram()).active).toBeNull();
    expect(await page.goLive(verse, null, "fullscreen", "fade")).toBe(true);
  });

  it("tries again when the first read fails, instead of clearing the screen", async () => {
    await (await loadPage()).goLive(verse, null, "fullscreen", "fade");
    const page = await loadPage();
    fetchMock.mockRejectedValueOnce(new Error("busy"));
    const restored = page.restoreProgram();
    const mix = page.setProgramMix([]);
    expect((await restored).active).toBe("bible");
    await mix;
    expect(server?.active).toBe("bible");
  });

  it("does not read back over what this page already sent", async () => {
    const page = await loadPage();
    await page.goLive(other, null, "fullscreen", "fade");
    server = { ...server, active: null, live: null };
    expect((await page.restoreProgram()).live?.label).toBe("Romans 8:5");
  });
});
