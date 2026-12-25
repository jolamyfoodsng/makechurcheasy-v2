import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dockObsClient } from "./dockObsClient";

const client = dockObsClient as any;

describe("warning that a sent verse is not on screen", () => {
  let showing: boolean;
  let enabled: boolean;
  let scene: string;
  let seen: Array<string | null>;
  let stop: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    showing = false;
    enabled = true;
    scene = "Camera";
    seen = [];
    client._bibleOffScreenDismissedScene = null;
    client.resetBibleOffScreen();
    vi.spyOn(client, "call").mockImplementation(async () => ({ videoActive: showing, videoShowing: showing }));
    vi.spyOn(client, "getSceneItemBySource").mockImplementation(async () => ({ sceneItemEnabled: enabled }));
    vi.spyOn(client, "getCurrentProgramSceneName").mockImplementation(async () => scene);
    vi.spyOn(client, "pushBibleInternal").mockResolvedValue(null);
    stop = dockObsClient.onBibleOffScreenChange((value) => seen.push(value));
  });
  afterEach(() => {
    stop();
    client.resetBibleOffScreen();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const send = async (extra = {}) => {
    await dockObsClient.pushBible({ verseText: "For God so loved", ...extra } as never);
    await vi.advanceTimersByTimeAsync(1_000);
  };

  it("names the live scene when the verse cannot be seen", async () => {
    await send();
    expect(seen[seen.length - 1]).toBe("Camera");
  });

  it("says nothing when the verse is on the live scene, a projector or the preview", async () => {
    showing = true;
    await send();
    expect(seen).toEqual([null]);
  });

  it("says nothing when another graphic has replaced the verse", async () => {
    enabled = false;
    await send();
    expect(seen).toEqual([null]);
  });

  it("says nothing when the verse was sent to a scene the operator chose", async () => {
    await send({ targetScene: "Lobby" });
    expect(seen).toEqual([null]);
  });

  it("goes away when the verse is cleared", async () => {
    await send();
    client.resetBibleOffScreen();
    expect(seen[seen.length - 1]).toBeNull();
  });

  it("stays closed for that scene once dismissed, and speaks up for another", async () => {
    await send();
    dockObsClient.dismissBibleOffScreen();
    await send();
    expect(seen[seen.length - 1]).toBeNull();
    scene = "Wide shot";
    await send();
    expect(seen[seen.length - 1]).toBe("Wide shot");
  });

  it("asks OBS once for a run of quick verses", async () => {
    for (let i = 0; i < 6; i += 1) await dockObsClient.pushBible({ verseText: `${i}` } as never);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(client.call).toHaveBeenCalledTimes(1);
  });
});
