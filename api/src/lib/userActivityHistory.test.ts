import { describe, expect, it } from "vitest";
import { summarizeHistory, type HistoryRow } from "./userActivityHistory";

const row = (over: Partial<HistoryRow>): HistoryRow => ({
  userId: "a", use: true, day: "2026-12-01", count: 1,
  first: "2026-12-01T09:00:00.000Z", last: "2026-12-01T10:00:00.000Z", seen: "2026-12-01T10:00:00.000Z", ...over,
});

describe("summarizeHistory", () => {
  it("adds up days of real use and keeps the first and last use", () => {
    const h = summarizeHistory([
      row({ count: 3 }),
      row({ day: "2026-12-05", count: 2, first: "2026-12-05T08:00:00.000Z", last: "2026-12-05T08:30:00.000Z", seen: "2026-12-05T08:30:00.000Z" }),
    ], [], ["a"]);
    expect(h.overall.get("a")).toEqual({ activeDays: 2, actions: 5, firstUseAt: "2026-12-01" });
    expect(h.realUse.get("a")).toEqual({ firstUseAt: "2026-12-01T09:00:00.000Z", lastUseAt: "2026-12-05T08:30:00.000Z" });
  });

  it("counts opening the app as seen, never as use", () => {
    const h = summarizeHistory([row({ use: false, day: null, count: 9, seen: "2026-12-20T00:00:00.000Z" })], [], ["a"]);
    expect(h.lastSeen.get("a")).toBe("2026-12-20T00:00:00.000Z");
    expect(h.realUse.has("a")).toBe(false);
    expect(h.overall.get("a")).toEqual({ activeDays: 0, actions: 0, firstUseAt: null });
  });

  it("joins the two ways a user id was stored, and ignores strangers", () => {
    const h = summarizeHistory([
      row({}),
      row({ userId: { toString: () => "a" }, count: 4 }),
      row({ userId: null }),
      row({ userId: "gone" }),
    ], [{ userId: "gone", startedAt: new Date("2026-12-02"), usedSeconds: 60 }], ["a", "b"]);
    expect(h.overall.get("a")).toEqual({ activeDays: 1, actions: 5, firstUseAt: "2026-12-01" });
    expect([...h.overall.keys()]).toEqual(["a", "b"]);
    expect(h.realUse.size).toBe(1);
  });
});
