import { describe, expect, it } from "vitest";
import { ringOffset, tickIndexForRank, tickRank, ticksGone } from "./dial";

describe("dial helpers", () => {
  it("a full ring has no gap; cw gap is negative, ccw positive", () => {
    expect(Math.abs(ringOffset(1, "cw"))).toBeCloseTo(0);
    expect(ringOffset(0.25, "cw")).toBeCloseTo(-75);
    expect(ringOffset(0.25, "ccw")).toBeCloseTo(75);
  });
  it("12 o'clock tick goes last, both directions", () => {
    for (const dir of ["cw", "ccw"] as const) {
      expect(tickRank(0, 60, dir)).toBe(60);
      expect(tickIndexForRank(60, 60, dir)).toBe(0);
    }
  });
  it("cw removes index 1 first, ccw removes the last index first", () => {
    expect(tickRank(1, 60, "cw")).toBe(1);
    expect(tickRank(59, 60, "ccw")).toBe(1);
  });
  it("rank and index are inverse", () => {
    for (const dir of ["cw", "ccw"] as const)
      for (let i = 0; i < 60; i++) expect(tickIndexForRank(tickRank(i, 60, dir), 60, dir)).toBe(i);
  });
  it("counts ticks gone from elapsed", () => {
    expect(ticksGone(0, 60)).toBe(0);
    expect(ticksGone(1, 60)).toBe(60);
  });
});
