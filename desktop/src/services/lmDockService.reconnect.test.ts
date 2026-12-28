import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LmDockService, type LmDockSnapshot } from "./lmDockService";

const invokeMock = vi.fn();
const listenMock = vi.fn();

vi.mock("./dockBridge", () => ({ dockBridge: { sendState: vi.fn() } }));
vi.mock("./overlayUrl", () => ({ getOverlayBaseUrl: async () => "http://localhost" }));
vi.mock("../multiview/mvStore", () => ({ getSettings: () => ({ inputGain: 100 }) }));
vi.mock("./tauriSafe", () => ({
  hasTauriInvoke: () => true,
  safeTauriInvoke: (...args: unknown[]) => invokeMock(...args),
  safeTauriListen: (...args: unknown[]) => listenMock(...args),
}));
vi.mock("./speechCredential", () => ({
  getSpeechCredential: async () => "test-api-key",
  SpeechAccessDeniedError: class SpeechAccessDeniedError extends Error {},
}));
vi.mock("../bible/bibleEmbeddings", () => ({
  hasEmbeddings: () => false,
  loadBibleEmbeddings: async () => false,
  searchByEmbedding: vi.fn().mockResolvedValue([]),
}));

describe("LmDockService reconnection and connection watchdog", () => {
  let service: LmDockService;

  beforeEach(() => {
    vi.useFakeTimers();
    invokeMock.mockReset();
    listenMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
    listenMock.mockResolvedValue(() => {});
    service = new LmDockService();
  });

  afterEach(() => {
    service.stopListening();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("permits startListening with { reconnect: true } when status is connecting", async () => {
    // Force service snapshot status into 'connecting' as set by recoverFromUnexpectedStreamEnd
    const harness = service as unknown as {
      snapshot: LmDockSnapshot;
      shouldKeepListening: boolean;
      startInFlight: boolean;
    };
    harness.snapshot = { ...service.getSnapshot(), status: "connecting" };
    harness.shouldKeepListening = true;

    // A normal start without reconnect flag should be guarded against duplicate starts
    await service.startListening(undefined, { reconnect: false });
    // invoke should NOT have been called because normal start was blocked
    expect(invokeMock).not.toHaveBeenCalledWith("start_assemblyai_stream", expect.anything());

    // With reconnect: true, it MUST NOT be blocked by status === 'connecting'
    const startPromise = service.startListening(undefined, { reconnect: true });
    await vi.advanceTimersByTimeAsync(100);
    await startPromise;

    // invoke should have been called to start the native stream
    expect(invokeMock).toHaveBeenCalledWith("start_assemblyai_stream", expect.anything());
  });

  it("connection watchdog keeps trying again instead of giving up when connecting hangs for 20 seconds", async () => {
    // Start listening normally
    const startPromise = service.startListening();
    await vi.advanceTimersByTimeAsync(100);
    await startPromise;

    // After native start, status is 'connecting' waiting for audio levels / connected events
    expect(service.getSnapshot().status).toBe("connecting");

    // Advance timers past CONNECTION_WATCHDOG_TIMEOUT_MS (20s)
    await vi.advanceTimersByTimeAsync(21_000);
    await vi.advanceTimersByTimeAsync(500);

    // Like a video call: it does not stop. It says it is reconnecting and tries again by itself.
    const snap = service.getSnapshot();
    expect(snap.status).not.toBe("error");
    expect(snap.status).not.toBe("idle");
    const starts = invokeMock.mock.calls.filter((call) => call[0] === "start_assemblyai_stream").length;
    expect(starts).toBeGreaterThanOrEqual(2);
  });

  it("audio level arriving clears the connection watchdog and enters listening", async () => {
    let levelCallback: ((event: { payload: { level: number } }) => void) | null = null;
    listenMock.mockImplementation((event: string, cb: unknown) => {
      if (event === "assemblyai-audio-level") {
        levelCallback = cb as (event: { payload: { level: number } }) => void;
      }
      return Promise.resolve(() => {});
    });

    const startPromise = service.startListening();
    await vi.advanceTimersByTimeAsync(100);
    await startPromise;

    expect(service.getSnapshot().status).toBe("connecting");

    // Audio level event arrives
    expect(levelCallback).not.toBeNull();
    levelCallback!({ payload: { level: 0.15 } });

    expect(service.getSnapshot().status).toBe("listening");

    // Even if 20 seconds elapse, watchdog should NOT fire because it was cleared
    await vi.advanceTimersByTimeAsync(25_000);
    expect(service.getSnapshot().status).toBe("listening");
  });

  it("stopListening cancels connection watchdog and resets to idle", async () => {
    const startPromise = service.startListening();
    await vi.advanceTimersByTimeAsync(100);
    await startPromise;

    expect(service.getSnapshot().status).toBe("connecting");

    service.stopListening();
    expect(service.getSnapshot().status).toBe("idle");

    // Advance 25 seconds — watchdog should not fire
    await vi.advanceTimersByTimeAsync(25_000);
    expect(service.getSnapshot().status).toBe("idle");
  });

  it("a reconnect keeps the listening clock but restarts the stream's age, so it does not recycle at every pause", async () => {
    const startPromise = service.startListening();
    await vi.advanceTimersByTimeAsync(100);
    await startPromise;
    const harness = service as unknown as {
      sessionStartTime: number;
      lastSessionRecycleAt: number;
      lastSpeechReceivedAt: number;
      snapshot: LmDockSnapshot;
    };
    const startedAt = service.getSnapshot().startedAt ?? 0;

    // 16 minutes later, after speech one second ago, the stream is recycled.
    vi.setSystemTime(Date.now() + 16 * 60_000);
    const spokeAt = Date.now() - 1_000;
    harness.lastSpeechReceivedAt = spokeAt;
    harness.snapshot = { ...harness.snapshot, lastSpeechAt: spokeAt };
    const recycle = service.startListening(undefined, { reconnect: true });
    await vi.advanceTimersByTimeAsync(100);
    await recycle;

    const snap = service.getSnapshot();
    expect(snap.startedAt).toBe(startedAt);
    expect(snap.lastSpeechAt).toBe(spokeAt);
    expect(Date.now() - harness.sessionStartTime).toBeLessThan(1_000);
    expect(Date.now() - harness.lastSessionRecycleAt).toBeLessThan(1_000);
    expect(snap.inactivityPrompt ?? null).toBeNull();
  });

  it("keeps the verses already heard through a reconnect, and clears them for a new session", async () => {
    const first = service.startListening();
    await vi.advanceTimersByTimeAsync(100);
    await first;
    const harness = service as unknown as { snapshot: LmDockSnapshot };
    const heard = [{ book: "John", chapter: 3, verse: 16 }] as unknown as LmDockSnapshot["queue"];
    harness.snapshot = { ...harness.snapshot, queue: heard };

    const reconnect = service.startListening(undefined, { reconnect: true });
    await vi.advanceTimersByTimeAsync(100);
    await reconnect;
    expect(service.getSnapshot().queue).toEqual(heard);

    service.stopListening();
    const again = service.startListening();
    await vi.advanceTimersByTimeAsync(8_000);
    await again;
    expect(service.getSnapshot().queue).toEqual([]);
  });

  describe("catches a session that goes quiet while it says listening", () => {
    type Cb<T> = (event: { payload: T }) => void;
    let onLevel: Cb<{ level: number }>;
    let onStatus: Cb<{ status: string }>;
    let onTranscript: Cb<{ text: string; end_of_turn: boolean; audio_start: number; audio_end: number }>;

    const startConnected = async () => {
      listenMock.mockImplementation((event: string, cb: unknown) => {
        if (event === "assemblyai-audio-level") onLevel = cb as typeof onLevel;
        if (event === "assemblyai-status") onStatus = cb as typeof onStatus;
        if (event === "assemblyai-transcript") onTranscript = cb as typeof onTranscript;
        return Promise.resolve(() => {});
      });
      const startPromise = service.startListening();
      await vi.advanceTimersByTimeAsync(100);
      await startPromise;
      onStatus({ payload: { status: "connected" } });
      expect(service.getSnapshot().status).toBe("listening");
      invokeMock.mockClear();
    };
    const restarted = () =>
      invokeMock.mock.calls.some(([cmd]) => cmd === "stop_assemblyai_stream");

    it("reconnects when the microphone audio stops arriving", async () => {
      await startConnected();
      onLevel({ payload: { level: 0.3 } });
      await vi.advanceTimersByTimeAsync(5_000);
      expect(restarted()).toBe(false);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(restarted()).toBe(true);
    });

    it("reconnects when people speak but no words come back", async () => {
      await startConnected();
      for (let i = 0; i < 70; i += 1) {
        onLevel({ payload: { level: 0.4 } });
        await vi.advanceTimersByTimeAsync(1_000);
      }
      expect(restarted()).toBe(true);
    });

    it("keeps the session when words keep coming back", async () => {
      await startConnected();
      for (let i = 0; i < 90; i += 1) {
        onLevel({ payload: { level: 0.4 } });
        if (i % 10 === 0) {
          onTranscript({ payload: { text: "and Paul says", end_of_turn: false, audio_start: 0, audio_end: 0 } });
        }
        await vi.advanceTimersByTimeAsync(1_000);
      }
      expect(restarted()).toBe(false);
      expect(service.getSnapshot().status).toBe("listening");
    });

    it("does not reconnect during quiet moments", async () => {
      await startConnected();
      for (let i = 0; i < 90; i += 1) {
        onLevel({ payload: { level: 0.02 } });
        await vi.advanceTimersByTimeAsync(1_000);
      }
      expect(restarted()).toBe(false);
    });
  });

  it("a restart goes ahead even if stopping the old stream never finishes", async () => {
    const startPromise = service.startListening();
    await vi.advanceTimersByTimeAsync(100);
    await startPromise;
    invokeMock.mockImplementation((cmd: string) =>
      cmd === "stop_assemblyai_stream" ? new Promise(() => {}) : Promise.resolve(undefined),
    );
    invokeMock.mockClear();

    const restart = service.startListening(undefined, { reconnect: true });
    await vi.advanceTimersByTimeAsync(8_000);
    await restart;

    expect(invokeMock).toHaveBeenCalledWith("start_assemblyai_stream", expect.anything());
  });
});
