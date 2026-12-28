import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dockObsClient } from "./dockObsClient";

const client = dockObsClient as any;
let seen: boolean[];
let stop: () => void;

beforeEach(() => {
  seen = [];
  client._bibleShown = false;
  vi.spyOn(client, "scheduleBibleOffScreenCheck").mockImplementation(() => {});
  vi.spyOn(client, "pushBibleInternal").mockResolvedValue(null);
  vi.spyOn(client, "pushBibleToSceneInternal").mockResolvedValue(undefined);
  vi.spyOn(client, "clearBibleSources").mockResolvedValue(undefined);
  vi.spyOn(client, "clearWorshipSources").mockResolvedValue(undefined);
  vi.spyOn(client, "hideOverlaySource").mockResolvedValue(undefined);
  vi.spyOn(client, "hideOldRouteSource").mockResolvedValue(undefined);
  stop = dockObsClient.onBibleShownChange((shown) => seen.push(shown));
});
afterEach(() => { stop(); vi.restoreAllMocks(); });

const verse = { verseText: "For God so loved" } as never;

it("tells Multi-View once when verses go up, and on every clear", async () => {
  await dockObsClient.pushBible(verse);
  await dockObsClient.pushBible(verse);
  await dockObsClient.clearBible();
  await dockObsClient.clearBible();
  expect(seen).toEqual([true, false, false]);
});

it("also follows verses sent straight to a scene", async () => {
  await dockObsClient.pushBibleToScene(verse, "Pastor camera");
  await dockObsClient.clearSceneRouteSource("bible", "Pastor camera");
  expect(seen).toEqual([true, false]);
});

it("does not move for a background with no verse, or a lower third in a scene", async () => {
  await dockObsClient.pushBible({ backgroundOnly: true } as never);
  await dockObsClient.pushBibleToScene(verse, "Pastor camera", "lower-third");
  expect(seen).toEqual([]);
});

it("ends when lyrics that replaced the verse are cleared, not while the verse is still up", async () => {
  let enabled = true;
  vi.spyOn(client, "getSceneItemBySource").mockImplementation(async () => ({ sceneItemEnabled: enabled }));
  await dockObsClient.pushBible(verse);
  await dockObsClient.clearWorshipLyrics();
  expect(seen).toEqual([true]);
  enabled = false;
  await dockObsClient.clearWorshipLyrics();
  expect(seen).toEqual([true, false]);
});

it("follows a verse sent the quick lower-third way", async () => {
  client._bibleLtInitialized = true;
  client._lastBrowserSourceUrlBySource[client._fullscreenSceneDefs.bible.browserSourceName] = "http://x";
  for (const step of ["ensureSceneSourceVisible", "deliverCssOverlayPacket", "focusMcePresentationModule"]) {
    vi.spyOn(client, step).mockResolvedValue(undefined);
  }
  await dockObsClient.pushBibleOverlayFast({ verseText: "For God so loved", bibleThemeSettings: { fontSize: 40 } });
  expect(seen).toEqual([true]);
});

it("tells the other MakeChurchEazy windows through OBS, and does not echo what it hears", () => {
  const call = vi.spyOn(client, "call").mockResolvedValue({});
  vi.spyOn(client, "isConnected", "get").mockReturnValue(true);
  client.setBibleShown(true);
  expect(call).toHaveBeenCalledWith("BroadcastCustomEvent", { eventData: { mceBibleShown: true } });
  call.mockClear();
  client.setBibleShown(false, true);
  expect(call).not.toHaveBeenCalled();
  expect(seen).toEqual([true, false]);
});

it("reports only the clear when the real clear runs", async () => {
  vi.mocked(client.clearBibleSources).mockRestore();
  vi.spyOn(client, "call").mockResolvedValue({ sceneItems: [], scenes: [], inputs: [] });
  await dockObsClient.pushBible(verse);
  await dockObsClient.clearBible();
  expect(seen).toEqual([true, false]);
});
