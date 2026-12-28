import { beforeEach, describe, expect, it, vi } from "vitest";
import { backUpLiveTimer, findLiveTimer, isBlankPicture, reloadBlankPages } from "./countdownResume";
import { describeTargets, readCountdownSession, writeCountdownSession } from "./countdownLiveSession";
import { readLiveTimer, writeLiveTimer } from "./stageTimer";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const session = { session: "s1", countdownId: "one", targets: describeTargets([{ sceneName: "Main", contentSourceName: "MCE Countdown" }]) };
const timer = () => ({ id: "one", remaining: 300, running: true, savedAt: Date.now() - 60_000 });

/** A pretend OBS that keeps what it is given, as the real one does across a restart. */
function fakeObs(shown = true) {
  let slotValue: unknown;
  return vi.fn(async (type: string, data?: Record<string, unknown>) => {
    if (type === "SetPersistentData") { slotValue = data!.slotValue; return {}; }
    if (type === "GetPersistentData") return { slotValue };
    if (type === "GetSceneItemList") return { sceneItems: [{ sourceName: "MCE Countdown", sceneItemEnabled: shown }] };
    return {};
  });
}
async function saveThenLoseStorage(obs: ReturnType<typeof fakeObs>, state = timer()) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  writeLiveTimer(state);
  writeCountdownSession(session);
  backUpLiveTimer(obs);
  await vi.runAllTimersAsync();
  vi.useRealTimers();
  store.clear();
  return state;
}

beforeEach(() => store.clear());

describe("finding the countdown again", () => {
  it("reads it back from OBS when the Dock's own storage is gone", async () => {
    const obs = fakeObs();
    const state = await saveThenLoseStorage(obs);
    expect(await findLiveTimer(obs)).toEqual(state);
    expect(readLiveTimer()).toEqual(state);
    expect(readCountdownSession()).toEqual(session);
  });

  it("does not bring back one that is off screen, or from an earlier service", async () => {
    const hidden = fakeObs(false);
    await saveThenLoseStorage(hidden);
    expect(await findLiveTimer(hidden)).toBeNull();
    const old = fakeObs();
    await saveThenLoseStorage(old, { ...timer(), savedAt: Date.now() - 48 * 3600_000 });
    expect(await findLiveTimer(old)).toBeNull();
    expect(readLiveTimer()).toBeNull();
  });

  it("keeps what the Dock already knows, and copes with an OBS that has nothing", async () => {
    expect(await findLiveTimer(fakeObs())).toBeNull();
    expect(await findLiveTimer(vi.fn().mockRejectedValue(new Error("closed")))).toBeNull();
    const state = timer();
    writeLiveTimer(state);
    const obs = fakeObs();
    expect(await findLiveTimer(obs)).toEqual(state);
    expect(obs).not.toHaveBeenCalled();
  });
});

describe("pages that came up blank", () => {
  const places = [{ contentSourceName: "MCE Countdown", backgroundSourceName: "MCE Countdown BG" }];

  it("tells an empty page from one with a time on it", () => {
    expect(isBlankPicture([0, 0, 0, 0, 0, 0, 0, 0])).toBe(true);
    expect(isBlankPicture([255, 255, 255, 255, 255, 255, 255, 255])).toBe(true);
    expect(isBlankPicture([0, 0, 0, 0, 255, 255, 255, 255])).toBe(false);
  });

  it("loads a blank one again, and never touches one that shows something", async () => {
    const obs = fakeObs();
    expect(await reloadBlankPages(obs, places, async () => false, 0)).toBe(false);
    const slow = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await reloadBlankPages(obs, places, slow, 0)).toBe(false);
    expect(obs).not.toHaveBeenCalled();
    expect(await reloadBlankPages(obs, places, async () => true, 0)).toBe(true);
    expect(obs.mock.calls.map(([, data]) => data!.inputName)).toEqual(["MCE Countdown BG", "MCE Countdown"]);
  });
});
