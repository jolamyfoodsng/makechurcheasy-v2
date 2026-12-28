import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { failPendingRequestsOnClose } from "./obsPendingRequests";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => { throw new Error("no Tauri in the Dock"); }) }));

function fakeObs() {
  const closed: Array<() => void> = [];
  return {
    call: vi.fn((type: string) => (type === "never" ? new Promise(() => { }) : Promise.resolve(type))),
    callBatch: vi.fn(() => new Promise(() => { })),
    on: vi.fn((event: string, listener: () => void) => { if (event === "ConnectionClosed") closed.push(listener); }),
    close: () => closed.forEach((listener) => listener()),
  };
}

describe("requests OBS never answers", () => {
  it("fail when the connection closes, and answered ones are untouched", async () => {
    const raw = fakeObs();
    const obs = failPendingRequestsOnClose(raw as never) as unknown as typeof raw;
    const waiting = obs.call("never");
    const batch = obs.callBatch();
    await expect(obs.call("GetVersion")).resolves.toBe("GetVersion");
    raw.close();
    await expect(waiting).rejects.toThrow(/OBS closed/);
    await expect(batch).rejects.toThrow(/OBS closed/);
  });
});

describe("OBS request queue", () => {
  beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("lets one click's worth of requests through without pausing", async () => {
    const queue = await import("./obsRequestQueue");
    const start = Date.now();
    const click = (async () => { for (let i = 0; i < 60; i += 1) await queue.enqueue("Get", async () => i); })();
    await vi.advanceTimersByTimeAsync(0);
    await click;
    expect(Date.now() - start).toBe(0);
    queue.destroy();
  });

  it("holds a flood of requests to the per-second budget", async () => {
    const queue = await import("./obsRequestQueue");
    let sent = 0;
    for (let i = 0; i < 400; i += 1) void queue.enqueue("Get", async () => { sent += 1; });
    await vi.advanceTimersByTimeAsync(2_000);
    // 150 burst + 2 s at the start-up budget of 8 per second.
    expect(sent).toBeGreaterThanOrEqual(150);
    expect(sent).toBeLessThanOrEqual(170);
    queue.destroy();
  });

  it("uses the detected device budget once performance detection has run", async () => {
    const queue = await import("./obsRequestQueue");
    const perf = await import("./performanceManager");
    const seen = vi.fn();
    perf.onPerformanceTierChange(seen);
    const profile = await perf.init();
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ requestsPerSecondBudget: profile.requestsPerSecondBudget }));
    perf.stopMemoryMonitoring();
    queue.destroy();
  });

  it("rejects a request that is never answered instead of waiting forever", async () => {
    const queue = await import("./obsRequestQueue");
    const result = queue.enqueue("Get", () => new Promise(() => { })).then(() => "ok", (e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(10_001);
    expect(await result).toMatch(/timed out/);
    queue.destroy();
  });
});
