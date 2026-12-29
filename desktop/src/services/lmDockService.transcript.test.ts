import { beforeEach, describe, expect, it, vi } from "vitest";

const saveVerseAiSession = vi.hoisted(() => vi.fn(async (_record: any) => ({ id: "t1", synced: true })));
vi.mock("./verseAiTranscript", async (original) => ({ ...(await original<object>()), saveVerseAiSession }));
vi.mock("./transcriptionMeter", () => ({ transcriptionMeter: {
  beginSession: vi.fn(), recordElapsed: vi.fn(), endSession: vi.fn(async () => ({})), onExhausted: vi.fn(() => () => {}), getChargedCredits: () => 0,
} }));
vi.mock("./dockBridge", () => ({ dockBridge: { sendState: vi.fn(), onCommand: vi.fn(() => () => {}) } }));
vi.mock("./overlayUrl", () => ({ getOverlayBaseUrl: async () => "http://localhost" }));
vi.mock("../multiview/mvStore", () => ({ getSettings: () => ({ inputGain: 100 }) }));
vi.mock("./tauriSafe", () => ({ hasTauriInvoke: () => false, safeTauriInvoke: vi.fn().mockResolvedValue(undefined), safeTauriListen: vi.fn() }));
vi.mock("../bible/bibleEmbeddings", () => ({ hasEmbeddings: () => false, loadBibleEmbeddings: async () => false, searchByEmbedding: async () => [] }));

import { LmDockService } from "./lmDockService";

const verse = (label: string, number: number) => ({
  book: "John", chapter: 3, verse: number, label, translation: "KJV", snippet: "text", confidence: 1, source: "keyword" as const,
});

describe("saving a Verse AI session", () => {
  let service: LmDockService;
  let harness: any;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new LmDockService();
    harness = service as any;
    vi.spyOn(harness, "pushStatus").mockImplementation(() => {});
    vi.spyOn(harness, "cleanup").mockResolvedValue(undefined);
    harness.snapshot = { ...service.getSnapshot(), status: "listening", startedAt: Date.now() - 60_000 };
  });

  const say = (id: string, text: string) => harness.archiveLine({ id, text, finalized: true, startTime: 5 });

  it.each([
    ["the operator stops", () => service.stopListening()],
    ["nobody answers the still-there question", () => (service as any).stopDueToInactivity()],
  ])("saves once when %s", async (_name, stop) => {
    say("a", "For God so loved the world");
    stop();
    service.stopListening();
    await service.whenTranscriptSaved(1000);

    expect(saveVerseAiSession).toHaveBeenCalledTimes(1);
    expect(saveVerseAiSession.mock.calls[0][0].lines).toHaveLength(1);
    expect(service.getSnapshot().savedTranscript).toEqual({ id: "t1", synced: true });
  });

  it("keeps the beginning of a long message", () => {
    for (let i = 0; i < 450; i += 1) say(`l${i}`, `line ${i}`);
    expect(service.getSessionLines()).toHaveLength(450);
    service.stopListening();
    expect(saveVerseAiSession.mock.calls[0][0].lines[0].text).toBe("line 0");
  });

  it("saves nothing when nothing was said", () => {
    service.stopListening();
    expect(saveVerseAiSession).not.toHaveBeenCalled();
  });

  it("drops a removed verse everywhere", () => {
    const wrong = verse("John 3:15", 15);
    const right = verse("John 3:16", 16);
    harness.snapshot = { ...harness.snapshot, queue: [wrong, right], candidates: [wrong], suggestions: [wrong], latestMatch: wrong };
    service.dismissCandidate(wrong);
    expect(service.getSnapshot()).toMatchObject({ queue: [right], candidates: [], suggestions: [], latestMatch: null });
  });
});
