import { describe, expect, it, vi } from "vitest";

vi.mock("../services/localDockSettings", () => ({
  getNativeDockSettingsSnapshot: () => ({}),
  readNativeDockSetting: () => undefined,
  reloadNativeDockSettings: () => Promise.resolve(),
  removeNativeDockSetting: () => Promise.resolve(),
  writeNativeDockSetting: () => Promise.resolve(),
}));
vi.mock("../services/dockPreferenceStorage", () => ({
  saveDockPreference: (_key: string, value: unknown) => Promise.resolve(value),
}));

import {
  captureLook,
  computeLookWrites,
  detectCollectionRename,
  emptyLooksStore,
  isCollectionAutoSaveOn,
  parseLooksStore,
  planCollectionSwitch,
  renameCollectionLook,
  type DockCollectionLooksStore,
} from "./sceneCollectionLooks";
import { MINISTRY_LT_TABS_STORAGE_KEY } from "./ministryLtTabs";

const BIBLE = "ocs-dock-bible-preferences";
const NOTES = "ocs-dock-notes-preferences";

function settingsReader(settings: Record<string, unknown>) {
  return (key: string) => settings[key];
}

function sundaySettings(): Record<string, unknown> {
  return {
    [BIBLE]: {
      translation: "KJV",
      fullscreenThemeId: "gold-frame",
      lowerThirdThemeId: "clean-bar",
      fullscreenQuickThemeSettings: { fontSize: 64 },
    },
    // Notes settings are sometimes stored as JSON text.
    [NOTES]: JSON.stringify({ fullscreenThemeId: "notes-dark", linesPerSlide: 3 }),
    "dock-ministry-lower-third-theme": "lt-blue",
    "dtb-bg-picker-type:bible:fullscreen": "image",
    [MINISTRY_LT_TABS_STORAGE_KEY]: {
      activeId: "main",
      tabs: [{ id: "main", themeKey: "lt-blue", size: "large", name: "Pastor" }],
    },
  };
}

describe("captureLook / computeLookWrites", () => {
  it("copies only theme choices and restores them later", () => {
    const sunday = sundaySettings();
    const look = captureLook(settingsReader(sunday), Object.keys(sunday));

    expect(look.fields[BIBLE]).toEqual({
      fullscreenThemeId: "gold-frame",
      lowerThirdThemeId: "clean-bar",
      fullscreenQuickThemeSettings: { fontSize: 64 },
    });
    expect(look.fields[BIBLE]).not.toHaveProperty("translation");
    expect(look.fields[NOTES]).toEqual({ fullscreenThemeId: "notes-dark" });
    expect(look.whole["dock-ministry-lower-third-theme"]).toBe("lt-blue");
    expect(look.whole["dtb-bg-picker-type:bible:fullscreen"]).toBe("image");
    expect(look.ltTabs.main).toEqual({ themeKey: "lt-blue", size: "large" });

    // The operator then changes themes (and their translation) for another collection.
    const changed: Record<string, unknown> = {
      [BIBLE]: {
        translation: "NIV",
        fullscreenThemeId: "plain",
        backgroundPreset: "dark",
      },
      [NOTES]: { fullscreenThemeId: "notes-light", linesPerSlide: 5 },
      "dock-ministry-lower-third-theme": "lt-red",
      "dtb-bg-picker-type:bible:fullscreen": "color",
      "dtb-bg-picker-type:worship:fullscreen": "video",
      [MINISTRY_LT_TABS_STORAGE_KEY]: {
        activeId: "main",
        tabs: [
          { id: "main", themeKey: "lt-red", name: "Pastor" },
          { id: "t2", themeKey: "lt-green" },
        ],
      },
    };

    const writes = computeLookWrites(look, settingsReader(changed), Object.keys(changed));
    const byKey = Object.fromEntries(writes.map((write) => [write.key, write]));

    expect(byKey[BIBLE].value).toEqual({
      translation: "NIV", // not part of the look, so it is kept
      fullscreenThemeId: "gold-frame",
      lowerThirdThemeId: "clean-bar",
      fullscreenQuickThemeSettings: { fontSize: 64 },
      // backgroundPreset was not set when the look was saved, so it is cleared
    });
    expect(byKey[BIBLE].dockPreference).toBe(true);
    expect(byKey[NOTES].value).toEqual({ fullscreenThemeId: "notes-dark", linesPerSlide: 5 });
    expect(byKey["dock-ministry-lower-third-theme"].value).toBe("lt-blue");
    expect(byKey["dtb-bg-picker-type:bible:fullscreen"].value).toBe("image");
    // A background chosen after the look was saved goes back to the default.
    expect(byKey["dtb-bg-picker-type:worship:fullscreen"].value).toBeUndefined();
    expect(byKey[MINISTRY_LT_TABS_STORAGE_KEY].value).toEqual({
      activeId: "main",
      tabs: [
        { id: "main", themeKey: "lt-blue", size: "large", name: "Pastor" },
        { id: "t2", themeKey: "lt-green" }, // a tab the look doesn't know is left alone
      ],
    });
  });

  it("returns no writes when the Dock already shows the look", () => {
    const sunday = sundaySettings();
    const look = captureLook(settingsReader(sunday), Object.keys(sunday));
    expect(computeLookWrites(look, settingsReader(sunday), Object.keys(sunday))).toEqual([]);
  });

  it("removes a whole setting that was not set when the look was saved", () => {
    const look = captureLook(settingsReader({}), []);
    const writes = computeLookWrites(look, settingsReader({ "dock-ministry-lower-third-theme": "lt-red" }), [
      "dock-ministry-lower-third-theme",
    ]);
    expect(writes).toEqual([{ key: "dock-ministry-lower-third-theme", value: undefined }]);
  });
});

describe("planCollectionSwitch", () => {
  const look = captureLook(settingsReader(sundaySettings()), Object.keys(sundaySettings()));

  it("does nothing when the collection's look is already active", () => {
    const store: DockCollectionLooksStore = { looks: { Sunday: look }, autoSave: {}, active: "Sunday" };
    expect(planCollectionSwitch(store, "Sunday").unchanged).toBe(true);
  });

  it("applies the saved look of the new collection and saves nothing by default", () => {
    const store: DockCollectionLooksStore = { looks: { Sunday: look }, autoSave: {}, active: "Midweek" };
    expect(planCollectionSwitch(store, "Sunday")).toEqual({
      unchanged: false,
      saveCurrentAs: null,
      apply: look,
      saveCarriedOverAs: null,
    });
  });

  it("with auto-save on, saves the collection being left before applying the next", () => {
    const store: DockCollectionLooksStore = { looks: { Sunday: look }, autoSave: {}, active: "Midweek" };
    expect(planCollectionSwitch(store, "Sunday", true)).toEqual({
      unchanged: false,
      saveCurrentAs: "Midweek",
      apply: look,
      saveCarriedOverAs: null,
    });
  });

  it("with auto-save on, carries the current themes into a new collection and saves them to it", () => {
    const store: DockCollectionLooksStore = { looks: { Sunday: look }, autoSave: {}, active: "Sunday" };
    expect(planCollectionSwitch(store, "New collection", true)).toEqual({
      unchanged: false,
      saveCurrentAs: "Sunday",
      apply: null,
      saveCarriedOverAs: "New collection",
    });
  });

  it("with auto-save on, saves a collection that is open but has no look yet", () => {
    const store: DockCollectionLooksStore = { looks: {}, autoSave: {}, active: "Sunday" };
    expect(planCollectionSwitch(store, "Sunday")).toMatchObject({ unchanged: true, saveCarriedOverAs: null });
    expect(planCollectionSwitch(store, "Sunday", true)).toMatchObject({ unchanged: false, saveCarriedOverAs: "Sunday" });
  });

  it("a new collection just uses the open themes when auto-save is off (default)", () => {
    const store: DockCollectionLooksStore = { looks: { Sunday: look }, autoSave: {}, active: "Sunday" };
    expect(planCollectionSwitch(store, "New collection")).toEqual({
      unchanged: false,
      saveCurrentAs: null,
      apply: null,
      saveCarriedOverAs: null,
    });
  });

  it("lets one collection differ from the Settings choice", () => {
    const store: DockCollectionLooksStore = {
      looks: { Sunday: look },
      autoSave: { Sunday: false, Youth: true },
      active: "Sunday",
    };
    expect(planCollectionSwitch(store, "Youth", true).saveCurrentAs).toBeNull();
    expect(planCollectionSwitch(store, "Youth", false).saveCarriedOverAs).toBe("Youth");
    expect(isCollectionAutoSaveOn(store, "Other", true)).toBe(true);
    expect(isCollectionAutoSaveOn(store, "Sunday", true)).toBe(false);
  });
});

describe("collection renames", () => {
  const look = captureLook(settingsReader({}), []);

  it("spots a rename of a collection with a saved look", () => {
    const store: DockCollectionLooksStore = { looks: { Sunday: look }, autoSave: {}, active: "Sunday" };
    expect(detectCollectionRename(store, ["Sunday", "Midweek"], ["Midweek", "Sunday Service"])).toEqual([
      "Sunday",
      "Sunday Service",
    ]);
    // A new collection added alongside is not a rename.
    expect(detectCollectionRename(store, ["Sunday"], ["Sunday", "Other"])).toBeNull();
    // Nothing to carry over for collections without a look.
    expect(detectCollectionRename(emptyLooksStore(), ["Sunday"], ["Renamed"])).toBeNull();
  });

  it("moves the look, auto-save and active collection to the new name", () => {
    const store: DockCollectionLooksStore = { looks: { Sunday: look }, autoSave: { Sunday: true }, active: "Sunday" };
    expect(renameCollectionLook(store, "Sunday", "Sunday Service")).toEqual({
      looks: { "Sunday Service": look },
      autoSave: { "Sunday Service": true },
      active: "Sunday Service",
    });
  });
});

describe("parseLooksStore", () => {
  it("ignores bad data", () => {
    expect(parseLooksStore(undefined)).toEqual(emptyLooksStore());
    expect(parseLooksStore("not json")).toEqual(emptyLooksStore());
    expect(parseLooksStore({ looks: { A: { version: 2 } }, autoSave: { A: "yes", B: false }, active: 4 })).toEqual({
      ...emptyLooksStore(),
      autoSave: { B: false },
    });
  });
});
