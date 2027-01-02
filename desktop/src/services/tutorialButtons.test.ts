import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TUTORIAL_URLS, TUTORIAL_PAGE_KEYS } from "./tutorialPages";

const LINK = "https://youtu.be/AbC_123-xYz";
const saved = new Map<string, string>();
const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

/** A fresh copy of the service, as after starting the app. */
async function startApp() {
  vi.resetModules();
  return import("./tutorialButtons");
}

beforeEach(() => {
  saved.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
  vi.stubGlobal("navigator", { onLine: true });
});

describe("tutorial button links", () => {
  it("has the same pages and default videos as the API", () => {
    const api = readFileSync(new URL("../../../api/src/lib/tutorialPages.ts", import.meta.url), "utf8");
    expect([...api.matchAll(/\{ key: "([^"]+)"/g)].map((match) => match[1])).toEqual([...TUTORIAL_PAGE_KEYS]);
    const app = readFileSync(new URL("./tutorialPages.ts", import.meta.url), "utf8");
    const defaults = (source: string) => source.slice(source.indexOf("const OVERVIEW"));
    expect(defaults(app)).toContain("DEFAULT_TUTORIAL_URLS");
    expect(defaults(api)).toBe(defaults(app));
  });

  it("has a button placed in the app for every page", () => {
    const sources = ["components/DashboardHeader", "countdowns/CountdownLayerEditor", "multiview/pages/MVSettings", ...[
      "ProductionSetupPage", "ResourcesPage", "ServicePlannerPage", "ProductionThemeSettingsPage", "BroadcastGraphicsPage", "SpeechToScripturePage",
      "CountdownsPage", "TutorialsPage", "CreditsPage", "TranscriptLibraryPage", "TranscriptDetailPage", "DesignStudioPage", "TemplatesPage",
      "BroadcastPage", "StudioPage", "MultiviewHomePage", "MultiviewBuilderPage",
    ].map((name) => `pages/${name}`)].map((file) => readFileSync(new URL(`../${file}.tsx`, import.meta.url), "utf8")).join("\n");
    const placed = [...sources.matchAll(/<WatchTutorialButton page="([^"]+)"/g)].map((match) => match[1]);
    // Resources picks the key from its open tab.
    expect(sources).toContain('<WatchTutorialButton page={tab === "worship" ? "songs" : tab} />');
    expect(new Set([...placed, "bible", "songs", "media"])).toEqual(new Set(TUTORIAL_PAGE_KEYS));
  });

  it("shows every page's default video before the first download, and when the server has no such route", async () => {
    const { getTutorialLink, refreshTutorialButtons } = await startApp();
    vi.stubGlobal("fetch", answer({ error: "Not found" }, 404));
    await refreshTutorialButtons();
    for (const key of TUTORIAL_PAGE_KEYS) expect(getTutorialLink(key), key).toBe(DEFAULT_TUTORIAL_URLS[key]);
  });

  it("follows the admin: a new link appears and a switched-off page goes away", async () => {
    const { getTutorialLink, refreshTutorialButtons } = await startApp();
    vi.stubGlobal("fetch", answer({ links: { studio: LINK } }));
    await refreshTutorialButtons();
    expect(getTutorialLink("studio")).toBe(LINK);
    expect(getTutorialLink("setup")).toBeUndefined();
  });

  it("keeps the last links offline, after a restart and when the server fails", async () => {
    const first = await startApp();
    vi.stubGlobal("fetch", answer({ links: { bible: LINK } }));
    await first.refreshTutorialButtons();

    const offline = vi.fn(async () => { throw new Error("offline"); });
    for (const broken of [offline, answer({ error: "no" }, 500), answer({ nothing: true })]) {
      vi.stubGlobal("fetch", broken);
      const next = await startApp();
      await next.refreshTutorialButtons();
      expect(next.getTutorialLink("bible")).toBe(LINK);
      expect(next.getTutorialLink("setup")).toBeUndefined();
    }

    vi.stubGlobal("navigator", { onLine: false });
    offline.mockClear();
    vi.stubGlobal("fetch", offline);
    await (await startApp()).refreshTutorialButtons();
    expect(offline).not.toHaveBeenCalled();
  });

  it("leaves out unknown pages and links that are not https", async () => {
    const { readTutorialLinks } = await startApp();
    expect(readTutorialLinks({ links: { studio: "javascript:alert(1)", songs: "http://a.com", other: LINK, media: LINK } })).toEqual({ media: LINK });
    expect(readTutorialLinks({ links: [] })).toBeNull();
    expect(readTutorialLinks(null)).toBeNull();
  });
});
