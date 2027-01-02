import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, unknown>();
vi.mock("../../services/localDockSettings", () => ({
  readNativeDockSetting: (key: string) => store.get(key),
  writeNativeDockSetting: async (key: string, value: unknown) => { store.set(key, value); },
}));

import { readSavedSyncScope, readSyncPanelOpen } from "./DockThemeSettingsModal";

describe("Apply changes to: reopens on the last saved choice", () => {
  beforeEach(() => store.clear());

  it("is Current Only until something else is saved", () => {
    expect(readSavedSyncScope().mode).toBe("current");
  });

  it("returns the saved Current only / Custom choice", () => {
    store.set("dtb-theme-sync-scope", { mode: "current", tabs: { bible: true, worship: true, notes: true }, modes: { fullscreen: true, "lower-third": true } });
    expect(readSavedSyncScope().mode).toBe("current");
    store.set("dtb-theme-sync-scope", { mode: "custom", tabs: { bible: false, worship: true, notes: false }, modes: { fullscreen: false, "lower-third": true } });
    expect(readSavedSyncScope()).toEqual({ mode: "custom", tabs: { bible: false, worship: true, notes: false }, modes: { fullscreen: false, "lower-third": true } });
  });

  it("ignores a broken saved value", () => {
    store.set("dtb-theme-sync-scope-v2", { mode: "everything" });
    expect(readSavedSyncScope().mode).toBe("current");
  });

  it("keeps All Tabs & Scenes once it is chosen and saved", () => {
    store.set("dtb-theme-sync-scope-v2", { mode: "all" });
    expect(readSavedSyncScope().mode).toBe("all");
  });

  it("does not carry over the All that older versions saved by default", () => {
    store.set("dtb-theme-sync-scope", { mode: "all" });
    expect(readSavedSyncScope().mode).toBe("current");
  });
});

describe("Apply changes to: the box opens and closes", () => {
  beforeEach(() => store.clear());

  it("starts closed and remembers being opened", () => {
    expect(readSyncPanelOpen()).toBe(false);
    store.set("dtb-theme-sync-panel-open", true);
    expect(readSyncPanelOpen()).toBe(true);
  });
});
