import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./authService", () => ({
  getDeviceApiBaseCandidates: () => ["https://one.test", "https://two.test"],
  getDeviceId: () => "device",
  getDeviceSecret: () => "secret",
}));

import { fetchStreamHistory, StreamHistoryUnavailableError } from "./multistreamHistoryService";

afterEach(() => vi.unstubAllGlobals());

describe("fetchStreamHistory", () => {
  it("tries the next address and returns the streams", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ streams: [] }))));
    expect(await fetchStreamHistory("2026-12")).toEqual([]);
  });

  it("tells a server that has no history apart from no internet", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    await expect(fetchStreamHistory("2026-12")).rejects.toBeInstanceOf(StreamHistoryUnavailableError);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await expect(fetchStreamHistory("2026-12")).rejects.not.toBeInstanceOf(StreamHistoryUnavailableError);
  });
});
