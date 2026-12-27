import { describe, expect, it } from "vitest";
import { lastDaysRange, lastWeekendRange, parseLastDaysAudience } from "./weekendAudience";

const range = (now: string) => {
  const { start, end } = lastWeekendRange(new Date(now));
  return [start.toISOString(), end.toISOString()];
};
const DEC_26_27 = ["2026-12-25T23:00:00.000Z", "2026-12-27T23:00:00.000Z"];

describe("lastWeekendRange", () => {
  it("covers Saturday and Sunday in Lagos time", () => {
    expect(range("2026-12-27T15:00:00Z")).toEqual(DEC_26_27); // Sunday
    expect(range("2026-12-26T00:00:00Z")).toEqual(DEC_26_27); // Saturday
    expect(range("2026-12-31T12:00:00Z")).toEqual(DEC_26_27); // the Thursday after
  });

  it("moves to the new weekend at Saturday midnight in Lagos", () => {
    expect(range("2027-01-01T22:59:00Z")).toEqual(DEC_26_27);
    expect(range("2027-01-01T23:00:00Z")[0]).toBe("2027-01-01T23:00:00.000Z");
  });
});

describe("last N days", () => {
  it("reads only a whole number of days in range", () => {
    expect(parseLastDaysAudience("last_4d")).toBe(4);
    expect(["last_d", "last_0d", "last_400d", "active_7d"].map(parseLastDaysAudience)).toEqual([null, null, null, null]);
  });

  it("counts back from now", () => {
    expect(lastDaysRange(4, new Date("2026-12-27T12:00:00Z")).start.toISOString()).toBe("2026-12-23T12:00:00.000Z");
  });
});
