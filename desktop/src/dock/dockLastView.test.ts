import { describe, expect, it } from "vitest";
import { readDockLastView, writeDockLastView } from "./dockLastView";
import { readNativeDockSetting } from "../services/localDockSettings";

describe("dockLastView", () => {
  it("keeps each area apart and reads it back", () => {
    writeDockLastView("notes", { noteId: "n1", slideIdx: 3 });
    writeDockLastView("media", { folder: "Easter" });
    expect(readDockLastView("notes")).toEqual({ noteId: "n1", slideIdx: 3 });
    expect(readDockLastView("media")).toEqual({ folder: "Easter" });
    expect(readDockLastView("missing")).toBeUndefined();
  });

  it("stores everything under one setting", () => {
    writeDockLastView("notes", { noteId: "n2", slideIdx: 0 });
    const stored = readNativeDockSetting<Record<string, unknown>>("ocs-dock-last-view-v1");
    expect(Object.keys(stored ?? {}).sort()).toEqual(["media", "notes"]);
  });
});
