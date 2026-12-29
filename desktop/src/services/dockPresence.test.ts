import { afterEach, describe, expect, it, vi } from "vitest";
import { startDockCheckIn, waitForDockInObs } from "./dockPresence";

const quick = { timeoutMs: 30, everyMs: 5 };

describe("is the Dock open in OBS", () => {
  it("is true as soon as the Dock has checked in", async () => {
    let calls = 0;
    const seenAgo = async () => (++calls < 3 ? null : 100);
    expect(await waitForDockInObs({ current: false }, { ...quick, seenAgo })).toBe(true);
    expect(calls).toBe(3);
  });

  it("is false when no Dock checks in, or the last one was long ago", async () => {
    expect(await waitForDockInObs({ current: false }, { ...quick, seenAgo: async () => null })).toBe(false);
    expect(await waitForDockInObs({ current: false }, { ...quick, seenAgo: async () => 10 * 60_000 })).toBe(false);
  });

  it("stops when the screen closes", async () => {
    expect(await waitForDockInObs({ current: true }, { ...quick, seenAgo: async () => 0 })).toBe(false);
  });
});

describe("Dock check-in", () => {
  afterEach(() => vi.unstubAllGlobals());
  const open = (userAgent: string) => {
    const fetchMock = vi.fn(async () => new Response(null));
    vi.stubGlobal("navigator", { userAgent });
    vi.stubGlobal("window", { setInterval: vi.fn() });
    vi.stubGlobal("fetch", fetchMock);
    startDockCheckIn();
    return fetchMock;
  };

  it("checks in from OBS only", () => {
    expect(open("Mozilla/5.0 Chrome/127.0 Safari/537.36 OBS/31.0.2")).toHaveBeenCalledOnce();
    expect(open("Mozilla/5.0 Chrome/127.0 Safari/537.36")).not.toHaveBeenCalled();
  });
});
