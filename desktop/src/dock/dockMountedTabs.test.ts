import { describe, expect, it } from "vitest";
import { nextVisitedDockTabs, isTransientDockTab, isLowMemoryDockDevice } from "./dockMountedTabs";
import type { DockTab } from "./dockTypes";

const set = (...tabs: DockTab[]) => new Set<DockTab>(tabs);
const list = (s: ReadonlySet<DockTab>) => [...s];

describe("which Dock tabs stay mounted", () => {
  it("keeps the two most recent tabs, evicting the oldest", () => {
    let visited: ReadonlySet<DockTab> = set("bible");
    visited = nextVisitedDockTabs(visited, "worship", false);
    expect(list(visited)).toEqual(["bible", "worship"]);
    visited = nextVisitedDockTabs(visited, "media", false);
    expect(list(visited)).toEqual(["worship", "media"]);
  });

  it("keeps only one when memory is tight", () => {
    const visited = nextVisitedDockTabs(set("bible"), "worship", true);
    expect(list(visited)).toEqual(["worship"]);
  });

  it("does not unmount the tab you were working in when you open the live stream tab", () => {
    // The bug: on a low-memory machine this evicted the Bible, so opening Live
    // stream tore the Bible tab down and lost the chapter the operator was on.
    const working = set("bible");
    expect(nextVisitedDockTabs(working, "broadcast", true)).toBe(working);
    expect(nextVisitedDockTabs(working, "broadcast", false)).toBe(working);
    expect(isTransientDockTab("broadcast")).toBe(true);
  });

  it("still has the tab you came from after a trip to the live stream tab and back", () => {
    let visited: ReadonlySet<DockTab> = set("bible");
    visited = nextVisitedDockTabs(visited, "broadcast", true);
    visited = nextVisitedDockTabs(visited, "bible", true);
    expect(list(visited)).toEqual(["bible"]);
  });

  it("returns the same set when nothing moves, so React can skip the render", () => {
    const visited = set("bible");
    expect(nextVisitedDockTabs(visited, "bible", true)).toBe(visited);
  });

  it("treats every working tab as one that holds a slot", () => {
    for (const tab of ["bible", "worship", "media", "ministry", "multiview"] as DockTab[]) {
      expect(isTransientDockTab(tab)).toBe(false);
    }
  });
});

describe("deciding a Dock is low on memory", () => {
  const profile = (ramMB: number) => () => JSON.stringify({ hardware: { totalRAMMB: ramMB } });
  const noProfile = () => null;

  it("does not call a big machine small just because the browser caps its report at 8", () => {
    // The bug: browsers never report more than 8, so "deviceMemory <= 8" was true
    // on every machine and the Dock ran one-tab-mounted on a 64GB workstation.
    expect(isLowMemoryDockDevice(undefined, profile(64 * 1024), 8)).toBe(false);
    expect(isLowMemoryDockDevice(64 * 1024, noProfile, 8)).toBe(false);
  });

  it("believes the browser when it reports below the cap", () => {
    expect(isLowMemoryDockDevice(undefined, profile(64 * 1024), 4)).toBe(true);
    expect(isLowMemoryDockDevice(undefined, noProfile, 2)).toBe(true);
  });

  it("still treats a real 8GB laptop as low memory", () => {
    expect(isLowMemoryDockDevice(undefined, profile(8 * 1024), 8)).toBe(true);
    expect(isLowMemoryDockDevice(8 * 1024, noProfile, 8)).toBe(true);
    expect(isLowMemoryDockDevice(6 * 1024, noProfile, 8)).toBe(true);
  });

  it("prefers the hardware profile over the figure passed in", () => {
    expect(isLowMemoryDockDevice(4 * 1024, profile(32 * 1024), 8)).toBe(false);
  });

  it("assumes small when nothing says otherwise, and when the profile is corrupt", () => {
    expect(isLowMemoryDockDevice(undefined, noProfile, undefined)).toBe(true);
    expect(isLowMemoryDockDevice(undefined, () => "{not json", 8)).toBe(true);
    expect(isLowMemoryDockDevice(0, () => JSON.stringify({ hardware: {} }), 8)).toBe(true);
  });
});
