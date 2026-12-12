import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const meter = vi.hoisted(() => ({
  beginSession: vi.fn(),
  recordElapsed: vi.fn(async (_elapsedSeconds: number) => ({ status: "charged" as const, credits: 1 })),
  endSession: vi.fn(async (_elapsedSeconds: number, _options?: { serviceFailed?: boolean }) => ({
    status: "charged" as const,
    credits: 1,
  })),
  onExhausted: vi.fn((_listener: () => void) => () => {}),
  getChargedCredits: vi.fn(() => 0),
}));

vi.mock("./transcriptionMeter", () => ({ transcriptionMeter: meter }));
vi.mock("./dockBridge", () => ({ dockBridge: { sendState: vi.fn(), onCommand: vi.fn(() => () => {}) } }));
vi.mock("./overlayUrl", () => ({ getOverlayBaseUrl: async () => "http://localhost" }));
vi.mock("../multiview/mvStore", () => ({ getSettings: () => ({ inputGain: 100 }) }));
vi.mock("./tauriSafe", () => ({
  hasTauriInvoke: () => false,
  safeTauriInvoke: vi.fn().mockResolvedValue(undefined),
  safeTauriListen: vi.fn(),
}));
vi.mock("../bible/bibleEmbeddings", () => ({
  hasEmbeddings: () => false,
  loadBibleEmbeddings: async () => false,
  searchByEmbedding: async () => [],
}));

import { LmDockService } from "./lmDockService";

/**
 * Billing belongs to the listening session, not to whatever screen is open.
 * These cover the lifecycle lmDockService is responsible for: one bill per
 * session however the session was started, and no second bill on a reconnect.
 */
describe("LmDockService credit metering", () => {
  let service: LmDockService;
  let harness: any;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    service = new LmDockService();
    harness = service as any;
    vi.spyOn(harness, "pushStatus").mockImplementation(() => {});
    vi.spyOn(harness, "pushCandidates").mockImplementation(() => {});
    vi.spyOn(harness, "cleanup").mockResolvedValue(undefined);
  });

  afterEach(() => {
    harness.stopCreditMeter();
    vi.useRealTimers();
  });

  /** Puts the service in the state a started session leaves behind. */
  function startSession(startedAt = Date.now()) {
    harness.snapshot = { ...service.getSnapshot(), status: "listening", startedAt };
    meter.beginSession();
    harness.startCreditMeter();
  }

  it("charges for the time listened, on its own timer", async () => {
    startSession(Date.now());

    await vi.advanceTimersByTimeAsync(15_000);
    expect(meter.recordElapsed).toHaveBeenCalledTimes(1);
    expect(meter.recordElapsed.mock.calls[0][0]).toBe(15);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(meter.recordElapsed).toHaveBeenCalledTimes(2);
    expect(meter.recordElapsed.mock.calls[1][0]).toBe(30);
  });

  it("keeps charging while the Speech-to-Scripture page is not open", async () => {
    // Nothing in this test mounts a page: the timer is the service's own.
    startSession(Date.now());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(meter.recordElapsed).toHaveBeenCalledTimes(4);
  });

  it("settles the session once when listening stops", () => {
    startSession(Date.now() - 125_000);

    service.stopListening();

    expect(meter.endSession).toHaveBeenCalledTimes(1);
    expect(meter.endSession.mock.calls[0][0]).toBe(125);
    expect(meter.endSession.mock.calls[0][1]).toEqual({ serviceFailed: false });
  });

  it("settles before the session's own clock is cleared", () => {
    startSession(Date.now() - 90_000);

    service.stopListening();

    // The duration must be read from startedAt, which stopListening then wipes.
    expect(meter.endSession.mock.calls[0][0]).toBe(90);
    expect(service.getSnapshot().startedAt).toBeUndefined();
  });

  it("stops charging once the session has stopped", async () => {
    startSession(Date.now());
    service.stopListening();
    meter.recordElapsed.mockClear();

    await vi.advanceTimersByTimeAsync(60_000);

    expect(meter.recordElapsed).not.toHaveBeenCalled();
  });

  it("does not settle twice when stop is called again", () => {
    startSession(Date.now() - 60_000);

    service.stopListening();
    service.stopListening();

    expect(meter.endSession).toHaveBeenCalledTimes(1);
  });

  it("leaves a session that errored uncharged at the end", () => {
    startSession(Date.now() - 60_000);
    harness.snapshot = { ...service.getSnapshot(), status: "error" };

    service.stopListening();

    expect(meter.endSession.mock.calls[0][1]).toEqual({ serviceFailed: true });
  });

  it("bills a stop-then-start as two sessions, not one", async () => {
    startSession(Date.now() - 60_000);
    service.stopListening();
    expect(meter.beginSession).toHaveBeenCalledTimes(1);

    startSession(Date.now());
    expect(meter.beginSession).toHaveBeenCalledTimes(2);
    expect(meter.endSession).toHaveBeenCalledTimes(1);
  });

  it("opens a bill when a real start runs, however the start was triggered", async () => {
    // Goes through startListening itself rather than the helper, so the
    // non-reconnect branch that opens the bill is the one under test.
    await service.startListening("mic-1").catch(() => {});

    expect(meter.beginSession).toHaveBeenCalledTimes(1);
  });

  it("does not open a second bill when a start is ignored as already running", async () => {
    harness.snapshot = { ...service.getSnapshot(), status: "listening", startedAt: Date.now() };

    await service.startListening("mic-1").catch(() => {});

    expect(meter.beginSession).not.toHaveBeenCalled();
  });

  it("does not start a second bill when the stream reconnects", async () => {
    const startedAt = Date.now() - 300_000;
    startSession(startedAt);
    meter.beginSession.mockClear();

    // A recycle or dropped websocket re-enters startListening with reconnect.
    await service.startListening(undefined, { reconnect: true }).catch(() => {});

    expect(meter.beginSession).not.toHaveBeenCalled();
    // The session clock is unchanged, so the same minutes aren't billed again.
    expect(service.getSnapshot().startedAt).toBe(startedAt);
  });

  it("charges a reconnected session from its original start, not the reconnect", async () => {
    const startedAt = Date.now() - 300_000; // five minutes in already
    startSession(startedAt);

    await vi.advanceTimersByTimeAsync(15_000);

    // 315 s, not the 15 s since the reconnect: the meter caps by session total.
    expect(meter.recordElapsed.mock.calls[0][0]).toBe(315);
  });

  it("charges nothing when there is no session clock to bill against", () => {
    harness.snapshot = { ...service.getSnapshot(), status: "idle", startedAt: undefined };

    service.stopListening();

    expect(meter.endSession).not.toHaveBeenCalled();
  });
});
