import { describe, it, expect, vi, beforeEach } from "vitest";
import { LmDockService } from "./lmDockService";

vi.mock("./dockBridge", () => ({ dockBridge: { sendState: vi.fn() } }));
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

const MINUTE = 60 * 1000;

/** Start on the wait a real session starts with (begin() sets it; these tests skip begin()). */
function useSessionStartThreshold(harness: any) {
  harness.currentInactivityThresholdMs = (LmDockService as any).INACTIVITY_STEPS_MIN[0] * MINUTE;
}

describe("LmDockService inactivity detection", () => {
  let service: LmDockService;
  let harness: any;

  beforeEach(() => {
    vi.useFakeTimers();
    service = new LmDockService();
    harness = service as any;
    useSessionStartThreshold(harness);
    harness.snapshot = {
      ...service.getSnapshot(),
      status: "listening",
      startedAt: Date.now(),
      lastSpeechAt: Date.now(),
    };
    vi.spyOn(harness, "pushStatus").mockImplementation(() => {});
    vi.spyOn(harness, "pushCandidates").mockImplementation(() => {});
  });

  it("does not trigger inactivity prompt before 20 minutes", () => {
    harness.startInactivityMonitor();
    vi.advanceTimersByTime(19 * MINUTE);
    expect(service.getSnapshot().inactivityPrompt).toBeNull();
  });

  it("triggers inactivity prompt after 20 minutes of no speech", () => {
    harness.startInactivityMonitor();
    vi.advanceTimersByTime(20 * MINUTE);
    const snap = service.getSnapshot();
    expect(snap.inactivityPrompt).not.toBeNull();
    expect(snap.inactivityPrompt?.active).toBe(true);
    expect(snap.inactivityPrompt?.remainingSeconds).toBeGreaterThanOrEqual(59);
    expect(snap.inactivityPrompt?.intervalMinutes).toBe(20);
  });

  it("resets inactivity prompt and increases next threshold to 30 minutes when confirmed", () => {
    harness.startInactivityMonitor();
    vi.advanceTimersByTime(20 * MINUTE + 1000);
    expect(service.getSnapshot().inactivityPrompt?.active).toBe(true);

    // User confirms "I'm still using it"
    service.confirmStillUsing();
    expect(service.getSnapshot().inactivityPrompt).toBeNull();
    expect(harness.currentInactivityThresholdMs).toBe(30 * MINUTE);

    // After another 20 minutes, prompt should NOT fire
    vi.advanceTimersByTime(20 * MINUTE);
    expect(service.getSnapshot().inactivityPrompt).toBeNull();

    // After reaching 30 minutes, prompt fires again
    vi.advanceTimersByTime(10 * MINUTE + 1000);
    expect(service.getSnapshot().inactivityPrompt?.active).toBe(true);
    expect(service.getSnapshot().inactivityPrompt?.intervalMinutes).toBe(30);
  });

  it("auto-stops transcription and sets inactivity notice when countdown expires", () => {
    harness.startInactivityMonitor();
    vi.advanceTimersByTime(20 * MINUTE + 1000);
    expect(service.getSnapshot().inactivityPrompt?.active).toBe(true);

    // Advance 60 seconds (grace period)
    vi.advanceTimersByTime(60 * 1000);
    const snap = service.getSnapshot();
    expect(snap.status).toBe("idle");
    expect(snap.inactivityNotice).toBe("Stopped due to inactivity");
    expect(snap.inactivityPrompt).toBeNull();
  });

  it("stopDueToInactivity immediately halts listening and sets notice", () => {
    service.stopDueToInactivity();
    const snap = service.getSnapshot();
    expect(snap.status).toBe("idle");
    expect(snap.inactivityNotice).toBe("Stopped due to inactivity");
  });

  it("clears inactivity notice on demand", () => {
    service.stopDueToInactivity();
    expect(service.getSnapshot().inactivityNotice).toBe("Stopped due to inactivity");
    service.clearInactivityNotice();
    expect(service.getSnapshot().inactivityNotice).toBeNull();
  });
});

describe("LmDockService inactivity escalation and native guard", () => {
  let service: LmDockService;
  let harness: any;

  beforeEach(() => {
    vi.useFakeTimers();
    service = new LmDockService();
    harness = service as any;
    useSessionStartThreshold(harness);
    harness.snapshot = { ...service.getSnapshot(), status: "listening", startedAt: Date.now(), lastSpeechAt: Date.now() };
    vi.spyOn(harness, "pushStatus").mockImplementation(() => {});
    vi.spyOn(harness, "pushCandidates").mockImplementation(() => {});
  });

  it("prompts after 20, then 30, then 45 minutes and stays at 45", () => {
    harness.startInactivityMonitor();
    for (const minutes of [20, 30, 45, 45]) {
      vi.advanceTimersByTime(minutes * MINUTE + 1000);
      expect(service.getSnapshot().inactivityPrompt?.intervalMinutes).toBe(minutes);
      service.confirmStillUsing();
    }
  });

  it("goes back to the normal wait when a live stream ends", () => {
    harness.refreshObsLive = vi.fn();
    harness.startInactivityMonitor();
    harness.obsLive = true;
    vi.advanceTimersByTime(MINUTE);
    expect(harness.currentInactivityThresholdMs).toBe(5 * MINUTE);

    harness.obsLive = false;
    vi.advanceTimersByTime(18 * MINUTE);
    expect(service.getSnapshot().inactivityPrompt).toBeNull();
    vi.advanceTimersByTime(MINUTE + 1000);
    expect(service.getSnapshot().inactivityPrompt?.intervalMinutes).toBe(20);
  });

  it("keeps the longer wait already earned when a live stream ends", () => {
    harness.refreshObsLive = vi.fn();
    harness.startInactivityMonitor();
    vi.advanceTimersByTime(20 * MINUTE + 1000);
    service.confirmStillUsing();
    harness.obsLive = true;
    vi.advanceTimersByTime(MINUTE);
    harness.obsLive = false;
    vi.advanceTimersByTime(MINUTE);
    expect(harness.currentInactivityThresholdMs).toBe(30 * MINUTE);
  });

  it("ignores empty or garbage transcripts when counting silence", () => {
    harness.startInactivityMonitor();
    vi.advanceTimersByTime(19 * MINUTE);
    service.handleTranscriptStream({ text: "   ", end_of_turn: true, audio_start: 0, audio_end: 0 });
    vi.advanceTimersByTime(MINUTE + 1000);
    expect(service.getSnapshot().inactivityPrompt?.active).toBe(true);
  });

  it("real speech while the prompt is open keeps listening", () => {
    harness.startInactivityMonitor();
    vi.advanceTimersByTime(20 * MINUTE + 1000);
    expect(service.getSnapshot().inactivityPrompt?.active).toBe(true);
    harness.onTranscriptFinal = vi.fn();
    service.handleTranscriptStream({ text: "Turn with me to John chapter three", end_of_turn: true, audio_start: 0, audio_end: 1 });
    expect(service.getSnapshot().inactivityPrompt).toBeNull();
  });

  it("stops without reconnecting when the native guard reports the screen turned off", () => {
    harness.shouldKeepListening = true;
    harness.handleNativeGuardStop("screen-off");
    const snap = service.getSnapshot();
    expect(snap.status).toBe("idle");
    expect(snap.inactivityNotice).toBe("Verse AI stopped because the screen turned off");
    expect(harness.shouldKeepListening).toBe(false);
  });
});
