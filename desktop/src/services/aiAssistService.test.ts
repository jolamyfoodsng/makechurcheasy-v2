import { afterEach, describe, expect, it, vi } from "vitest";
import { AiAssistError, runAiAssist } from "./aiAssistService";

function mockFetch(status: number, body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
}

describe("runAiAssist", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the answer and the credits left", async () => {
    mockFetch(200, { answer: "A song about grace.", balance: { totalAvailableCredits: 41.7 } });
    await expect(runAiAssist("summarize-song", "Grace", "lyrics lyrics lyrics lyrics")).resolves.toEqual({
      answer: "A song about grace.",
      creditsLeft: 41,
    });
  });

  it("says nothing is left when unlimited", async () => {
    mockFetch(200, { answer: "ok", balance: { unlimited: true, totalAvailableCredits: 0 } });
    expect((await runAiAssist("summarize-note", "N", "text text text text text")).creditsLeft).toBeNull();
  });

  it("marks running out of Verse AI time", async () => {
    mockFetch(402, { reason: "TRANSCRIPTION_CREDITS_EXHAUSTED" });
    await expect(runAiAssist("summarize-note", "N", "text text text text text")).rejects.toMatchObject({
      name: "AiAssistError",
      outOfTime: true,
    });
  });

  it("explains a server that does not have it yet", async () => {
    mockFetch(404, {});
    await expect(runAiAssist("summarize-note", "N", "text text text text text")).rejects.toBeInstanceOf(AiAssistError);
  });
});
