import { describe, expect, it } from "vitest";
import { graphicsWithinPlan } from "./dockPlanSlots";

const ids = (limit: number) => {
  const kept = graphicsWithinPlan({ savedInDock: ["s1", "s2"], templatesInDock: ["t1", "t2"], savedOnly: ["s3"] }, limit);
  return [...kept.saved, ...kept.templates];
};

describe("graphicsWithinPlan", () => {
  it("keeps the first ones the Dock lists: saved graphics, then library graphics", () => {
    expect(ids(3)).toEqual(["s1", "s2", "t1"]);
  });
  it("gives what is left to saved graphics that are not in the Dock", () => {
    expect(ids(5)).toEqual(["s1", "s2", "s3", "t1", "t2"]);
  });
  it("keeps everything without a limit and nothing on a plan with none", () => {
    expect(ids(-1)).toHaveLength(5);
    expect(ids(0)).toHaveLength(0);
  });
});
