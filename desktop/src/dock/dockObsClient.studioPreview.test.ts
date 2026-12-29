import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dockObsClient } from "./dockObsClient";

const PRESENTATION = "MCE Presentation";
const client = dockObsClient as any;

/** Studio Mode: whatever is sent to MCE Presentation brings that scene into Preview, never into Program. */
describe("Studio Mode preview", () => {
  let studioMode: boolean;
  let preview: string;
  let calls: Array<{ method: string; payload: Record<string, unknown> }>;
  let scenes: Record<string, string[]>;
  const saved = new Map<string, unknown>();
  const stub = (name: string, value: unknown) => {
    if (!saved.has(name)) saved.set(name, Object.prototype.hasOwnProperty.call(client, name) ? client[name] : undefined);
    client[name] = value;
  };
  const sent = (method: string) => calls.filter((entry) => entry.method === method);

  beforeEach(() => {
    studioMode = true;
    preview = "Camera 2";
    calls = [];
    scenes = { "Camera 1": [], "Camera 2": [], [PRESENTATION]: [] };
    client.resetObsStateCaches();
    client._programSceneBeforePush.clear();
    stub("_status", "connected");
    stub("sleep", vi.fn(async () => { }));
    stub("waitUntilReady", vi.fn(async () => { }));
    stub("ensurePresentationSceneReady", vi.fn(async () => { }));
    stub("ensureNoProgramSceneUnderlayInPresentation", vi.fn(async () => { }));
    stub("ensureProgramSceneAsSourceInPresentation", vi.fn(async () => { }));
    stub("readSceneMode", () => "no-clone");
    stub("setBibleShown", vi.fn());
    stub("pushSceneRouteBrowserSource", vi.fn(async () => "MCE Clock"));
    stub("applyMcePresentationSourceVisibility", vi.fn(async () => { }));
    stub("getCanvasSize", vi.fn(async () => ({ width: 1920, height: 1080 })));
    stub("call", vi.fn(async (method: string, payload: Record<string, unknown> = {}) => {
      calls.push({ method, payload });
      if (method === "GetStudioModeEnabled") return { studioModeEnabled: studioMode };
      if (method === "GetCurrentProgramScene") return { currentProgramSceneName: "Camera 1" };
      if (method === "GetCurrentPreviewScene") return { currentPreviewSceneName: preview };
      if (method === "GetSceneItemList") {
        return { sceneItems: (scenes[String(payload.sceneName)] ?? []).map((sourceName, i) => ({ sourceName, sceneItemId: i + 1 })) };
      }
      if (method === "SetCurrentPreviewScene") preview = String(payload.sceneName);
      return {};
    }));
  });

  afterEach(() => {
    for (const [name, value] of saved) {
      if (value === undefined) delete client[name];
      else client[name] = value;
    }
    saved.clear();
    client.resetObsStateCaches();
  });

  const verse = { book: "John", chapter: 3, verse: 16, translation: "KJV", overlayMode: "fullscreen" };

  it.each(["fullscreen", "lower-third"])("brings the scene in for a %s Bible verse and leaves Program alone", async (overlayMode) => {
    stub("pushBibleInternal", vi.fn(async () => null));
    await client.pushBible({ ...verse, overlayMode });
    expect(preview).toBe(PRESENTATION);
    expect(sent("SetCurrentProgramScene")).toHaveLength(0);
  });

  it("leaves Preview on the chosen scene when a verse is sent to one other scene", async () => {
    stub("pushBibleInternal", vi.fn(async () => null));
    await client.pushBible({ ...verse, targetScene: "Camera 2" });
    expect(sent("SetCurrentPreviewScene")).toHaveLength(0);
  });

  it("brings the scene in for a clock or timer, without marking a scene to return to", async () => {
    await client.pushTimeOverlayToScene({ mode: "clock" }, PRESENTATION);
    expect(preview).toBe(PRESENTATION);
    expect(client._programSceneBeforePush.size).toBe(0);
  });

  it("does not touch Preview for a clock sent to another scene only", async () => {
    await client.pushTimeOverlayToScene({ mode: "clock" }, "Camera 2");
    expect(preview).toBe("Camera 2");
  });

  it("changes no scene when Studio Mode is off", async () => {
    studioMode = false;
    await client.bringPresentationToPreview("ministry");
    expect(sent("SetCurrentPreviewScene")).toHaveLength(0);
    expect(sent("SetCurrentProgramScene")).toHaveLength(0);
  });

  it("asks OBS nothing once OBS has said the scene is in Preview", async () => {
    await client.bringPresentationToPreview("bible");
    client._previewSceneName = PRESENTATION;
    calls = [];
    await client.bringPresentationToPreview("bible");
    expect(calls).toHaveLength(0);
  });

  it.each([PRESENTATION, `MV: Multiview 1 box - ${PRESENTATION}`])("keeps a Multi-View scene in Preview when it holds %s", async (source) => {
    preview = "MV: Multiview 1";
    scenes[preview] = ["Camera 1", source];
    await client.bringPresentationToPreview("bible");
    await client.promotePresentationScene("worship");
    await client.getPresentationTargetScene("lower-third");
    await client.getTargetScene("worship");
    expect(preview).toBe("MV: Multiview 1");
  });

  it("still refreshes the live scene behind a song when the scene is already in Preview", async () => {
    preview = PRESENTATION;
    stub("readSceneMode", () => "auto-duplicate");
    await client.promotePresentationScene("worship");
    expect(client.ensureProgramSceneAsSourceInPresentation).toHaveBeenCalled();
    expect(sent("SetCurrentPreviewScene")).toHaveLength(0);
  });

  it("replaces a Multi-View scene that does not hold it", async () => {
    preview = "MV: Multiview 1";
    scenes[preview] = ["Camera 1", "Camera 2"];
    await client.bringPresentationToPreview("bible");
    expect(preview).toBe(PRESENTATION);
  });
});
