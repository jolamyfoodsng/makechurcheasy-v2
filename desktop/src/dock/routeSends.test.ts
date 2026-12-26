import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dockObsClient } from "./dockObsClient";
import { diffSavedRoute, normalizeDockSceneRoute } from "./dockSceneRouting";
import { applySavedRoute } from "./useApplySavedRoute";
import * as obsQueue from "../services/obsRequestQueue";
import { runRouteSends, sendToPresentationAndScenes, settleRouteSends } from "./routeSends";

vi.mock("../services/obsRequestQueue", async (original) => ({
  ...(await original<typeof import("../services/obsRequestQueue")>()),
  enqueue: vi.fn(),
}));

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const never = () => new Promise<never>(() => { });

describe("sending to several outputs", () => {
  it("starts every output before any of them has finished", async () => {
    const started: string[] = [];
    void settleRouteSends(["A", "B", "C"].map((name) => ({ name, run: () => { started.push(name); return never(); } })));
    await tick();
    expect(started).toEqual(["A", "B", "C"]);
  });

  it("updates the other outputs when one fails, and names the one that failed", async () => {
    const good = vi.fn(async () => { });
    const sends = [
      { name: "Camera", run: () => { throw new Error("scene is gone"); } },
      { name: "Livestream", run: good },
    ];
    expect(await settleRouteSends(sends)).toEqual({ sent: ["Livestream"], error: "Camera: scene is gone" });
    expect(good).toHaveBeenCalledOnce();
    await expect(runRouteSends(sends)).rejects.toThrow("Camera: scene is gone");
  });

  it("does not make MCE Presentation wait for a slow scene", async () => {
    const result = await sendToPresentationAndScenes({
      presentation: async () => "shown", scenes: never, onSceneError: vi.fn(),
    });
    expect(result).toBe("shown");
  });

  it("starts the scenes while MCE Presentation is still slow, and reports a scene that failed", async () => {
    let finish!: (value: string) => void;
    const onSceneError = vi.fn();
    const scenes = vi.fn(async () => { throw new Error("Camera: gone"); });
    const send = sendToPresentationAndScenes({
      presentation: () => new Promise<string>((resolve) => { finish = resolve; }), scenes, onSceneError,
    });
    await tick();
    expect(scenes).toHaveBeenCalledOnce();
    finish("shown");
    expect(await send).toBe("shown");
    await tick();
    expect(onSceneError).toHaveBeenCalledWith("Camera: gone");
  });

  it("throws a scene failure when MCE Presentation is not part of the send", async () => {
    await expect(sendToPresentationAndScenes({
      scenes: async () => { throw new Error("Camera: gone"); }, onSceneError: vi.fn(),
    })).rejects.toThrow("Camera: gone");
  });
});

describe("what a Save in Output changes", () => {
  const route = (enabled: boolean, scenes: string[], syncPresentation = true) => normalizeDockSceneRoute({
    enabled, syncPresentation, targets: scenes.map((sceneName) => ({ sceneName, mode: "inherit" })),
  });

  it("sends only to the new scene, and leaves MCE Presentation running", () => {
    const change = diffSavedRoute(route(false, []), route(true, ["Livestream"]));
    expect(change.removed).toEqual([]);
    expect(change.added).toMatchObject({ enabled: true, targets: [{ sceneName: "Livestream" }], syncPresentation: false });
  });

  it("clears a scene that is no longer chosen and leaves the one that stays alone", () => {
    const change = diffSavedRoute(route(true, ["A", "B"]), route(true, ["B", "C"]));
    expect(change.removed).toEqual(["A"]);
    expect(change.added?.targets.map((target) => target.sceneName)).toEqual(["C"]);
  });

  it("goes back to MCE Presentation when routing is turned off and it was not updated before", () => {
    const change = diffSavedRoute(route(true, ["A"], false), route(false, ["A"], false));
    expect(change).toMatchObject({ removed: ["A"], added: { enabled: false, targets: [] } });
  });

  it("sends again to a scene whose format changed", () => {
    const next = normalizeDockSceneRoute({ enabled: true, targets: [{ sceneName: "A", mode: "lower-third" }] });
    expect(diffSavedRoute(route(true, ["A"]), next).added?.targets).toEqual([{ sceneName: "A", mode: "lower-third" }]);
  });

  it("does nothing when nothing changed, or only 'Also update MCE Presentation' was turned off", () => {
    expect(diffSavedRoute(route(true, ["A"]), route(true, ["A"]))).toEqual({ removed: [], added: null });
    expect(diffSavedRoute(route(true, ["A"]), route(true, ["A"], false))).toEqual({ removed: [], added: null });
  });
});

describe("the OBS side of a routed send", () => {
  const client = dockObsClient as unknown as Record<string, any>;
  /** A small OBS: scenes with their browser sources, and which pages were open when a packet came. */
  let scenes: Record<string, Array<{ sourceName: string; sceneItemId: number; sceneItemEnabled: boolean }>>;
  let inputs: Record<string, { url: string }>;
  let packets: string[];
  let slowScene: string;

  beforeEach(() => {
    vi.useFakeTimers();
    scenes = { A: [], B: [] };
    inputs = {};
    packets = [];
    slowScene = "";
    client._knownScenes = new Set();
    client._liveSends = 0;
    client._sceneRouteMutations.clear();
    client._lastBrowserSourceUrlBySource = {};
    client._lastFastOverlayPrepAtBySource = {};
    client._sceneItemListCache = null;
    vi.spyOn(client, "call").mockImplementation(async (...args: unknown[]) => {
      const [type, data = {}] = args as [string, any];
      if (slowScene && data.sceneName === slowScene) return never();
      if (type === "GetSceneList") return { scenes: Object.keys(scenes).map((sceneName) => ({ sceneName })) };
      if (type === "GetSceneItemList") return { sceneItems: scenes[data.sceneName].map((item, sceneItemIndex) => ({ ...item, sceneItemIndex })) };
      if (type === "GetVideoSettings") return { baseWidth: 1920, baseHeight: 1080 };
      if (type === "GetInputList") return { inputs: Object.keys(inputs).map((inputName) => ({ inputName })) };
      if (type === "GetInputSettings") return { inputSettings: inputs[data.inputName] };
      if (type === "SetInputSettings") { Object.assign(inputs[data.inputName], data.inputSettings); return {}; }
      if (type === "SetSceneItemEnabled") {
        const item = scenes[data.sceneName].find((entry) => entry.sceneItemId === data.sceneItemId);
        if (item) item.sceneItemEnabled = data.sceneItemEnabled;
        return {};
      }
      if (type === "CreateInput") {
        inputs[data.inputName] = { ...data.inputSettings };
        const sceneItemId = scenes[data.sceneName].length + 1;
        scenes[data.sceneName].push({ sourceName: data.inputName, sceneItemId, sceneItemEnabled: true });
        return { sceneItemId };
      }
      if (type === "CallVendorRequest") packets.push(data.requestData.event_data.event_data.targetSource);
      return {};
    });
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const verse = (verseText: string) => ({ book: "John", chapter: 3, verse: 16, translation: "KJV", verseText });
  const sourceIn = (scene: string, module = "bible") => client.getSceneRouteSourceName(module, scene);

  it("opens a new scene's page with the verse already in it", async () => {
    await client.pushBibleToScenes([{ sceneName: "A", data: verse("For God so loved") }]);
    expect(decodeURIComponent(inputs[sourceIn("A")].url)).toContain("For God so loved");
  });

  it("reaches every scene when Worship or Notes sends to several at once", async () => {
    for (const [method, module] of [["pushWorshipToScene", "worship"], ["pushNotesToScene", "notes"]]) {
      await Promise.all(["A", "B"].map((scene) => client[method]({ sectionText: "Amazing grace", sectionLabel: "", songTitle: "", overlayMode: "fullscreen" }, scene)));
      for (const scene of ["A", "B"]) {
        expect(decodeURIComponent(inputs[sourceIn(scene, module)].url)).toContain("Amazing grace");
      }
    }
  });

  it("uses its own source, not one an earlier version left in the scene with an old verse", async () => {
    for (const [method, old, module] of [
      ["pushBibleToScene", "MCE Bible - A", "bible"],
      ["pushWorshipToScene", "MCE Worship - A", "worship"],
      ["pushNotesToScene", "MCE Notes - A", "notes"],
    ]) {
      scenes.A = [{ sourceName: old, sceneItemId: 1, sceneItemEnabled: true }];
      inputs = { [old]: { url: "old lower third" } };
      client._lastFastOverlayPrepAtBySource = {};
      client._lastBrowserSourceUrlBySource = {};
      client._sceneItemListCache = null;
      await client[method]({ ...verse("For God"), sectionText: "For God", sectionLabel: "", songTitle: "", overlayMode: "fullscreen" }, "A");
      expect(scenes.A.map((item) => [item.sourceName, item.sceneItemEnabled])).toEqual([[old, false], [sourceIn("A", module), true]]);
      const page = decodeURIComponent(inputs[sourceIn("A", module)].url);
      expect(page).toContain("For God");
      expect(page).toContain('"mode":"fullscreen"');
    }
  });

  it("updates an open page in place, without a new address", async () => {
    await client.pushBibleToScenes([{ sceneName: "A", data: verse("one") }]);
    const address = inputs[sourceIn("A")].url;
    packets = [];
    await client.pushBibleToScenes([{ sceneName: "A", data: verse("two") }]);
    expect(packets).toEqual([sourceIn("A")]);
    expect(inputs[sourceIn("A")].url).toBe(address);
  });

  it("updates one scene while another does not answer", async () => {
    slowScene = "A";
    void client.pushBibleToScenes([{ sceneName: "A", data: verse("x") }, { sceneName: "B", data: verse("For God") }]);
    await vi.advanceTimersByTimeAsync(10);
    expect(decodeURIComponent(inputs[sourceIn("B")].url)).toContain("For God");
  });

  it("says so when a chosen scene was deleted, still updates the other one, and does not make a new scene", async () => {
    await expect(client.pushBibleToScenes([
      { sceneName: "Gone", data: verse("x") }, { sceneName: "B", data: verse("For God") },
    ])).rejects.toThrow(/^Gone: this scene is no longer in OBS/);
    expect(inputs[sourceIn("B")]).toBeDefined();
    expect(Object.keys(scenes)).toEqual(["A", "B"]);
  });

  describe("Save in the Output dialog", () => {
    const to = (scenesChosen: string[]) => normalizeDockSceneRoute({
      enabled: true, syncPresentation: false, targets: scenesChosen.map((sceneName) => ({ sceneName })),
    });
    beforeEach(() => { vi.spyOn(client, "isConnected", "get").mockReturnValue(true); });

    it("moves what is live to the new scene and clears the old one, without another click", async () => {
      await client.pushBibleToScenes([{ sceneName: "A", data: verse("For God") }]);
      await applySavedRoute("bible", to(["A"]), to(["B"]), ({ added }) => (
        client.pushBibleToScenes(added!.targets.map(({ sceneName }) => ({ sceneName, data: verse("For God") })))
      ));
      expect(scenes.A[0].sceneItemEnabled).toBe(false);
      expect(scenes.B[0].sceneItemEnabled).toBe(true);
      expect(decodeURIComponent(inputs[sourceIn("B")].url)).toContain("For God");
    });

    it("puts nothing on air when nothing is live", async () => {
      const apply = vi.fn();
      await applySavedRoute("bible", to(["A"]), to(["B"]), apply);
      expect(apply).not.toHaveBeenCalled();
      expect(inputs).toEqual({});
    });
  });

  it("names every output that is showing the content, for the on-screen icon", async () => {
    vi.spyOn(client, "isConnected", "get").mockReturnValue(true);
    const route = normalizeDockSceneRoute({ enabled: true, syncPresentation: false, targets: [{ sceneName: "A" }, { sceneName: "B" }] });
    expect(await client.getOutputsShowing("bible", route)).toEqual([]);
    await client.pushBibleToScenes([{ sceneName: "A", data: verse("x") }, { sceneName: "B", data: verse("x") }]);
    expect(await client.getOutputsShowing("bible", route)).toEqual(["A", "B"]);
    await client.clearSceneRouteSource("bible", "A");
    expect(await client.getOutputsShowing("bible", route)).toEqual(["B"]);
  });

  it("only counts content as live when OBS has it switched on", async () => {
    vi.spyOn(client, "isConnected", "get").mockReturnValue(true);
    const route = normalizeDockSceneRoute({ enabled: true, syncPresentation: false, targets: [{ sceneName: "A" }] });
    expect(await client.isRouteContentShowing("bible", route)).toBe(false);
    await client.pushBibleToScenes([{ sceneName: "A", data: verse("x") }]);
    expect(await client.isRouteContentShowing("bible", route)).toBe(true);
    await client.clearSceneRouteSource("bible", "A");
    expect(await client.isRouteContentShowing("bible", route)).toBe(false);
  });
});

describe("a send the operator just asked for", () => {
  it("does not wait for the per-second request limit, and background work after it does again", async () => {
    const client = dockObsClient as unknown as Record<string, any>;
    vi.spyOn(client, "isConnected", "get").mockReturnValue(true);
    client._liveSends = 0; // the scene that never answered, above, is still "sending"
    const enqueue = vi.mocked(obsQueue.enqueue);
    enqueue.mockReset().mockResolvedValue({});
    await client.liveSend(() => client.call("GetSceneItemList", { sceneName: "A" }));
    await client.call("GetSceneItemList", { sceneName: "A" });
    expect(enqueue.mock.calls.map(([, , options]) => options?.priority)).toEqual(["high", undefined]);
    vi.restoreAllMocks();
  });
});
