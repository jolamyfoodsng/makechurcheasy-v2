import { describe, expect, it } from "vitest";
import { collectDockSettingsForBackup, isBackedUpDockSetting, MAX_DOCK_SETTING_BYTES } from "./dockSettingsBackup";

describe("dock settings in the cloud backup", () => {
  it("keeps the settings a church would want on a new laptop", () => {
    const picked = collectDockSettingsForBackup({
      "dock-scene-routing-v1": { bible: { enabled: true } },
      "ocs-dock-projection-settings": { sceneMode: "auto-duplicate" },
      "ocs-dock-bible-preferences": { overlayMode: "fullscreen" },
      "dock-scene-collection-looks-v1": [{ id: "a" }],
    });
    expect(Object.keys(picked).sort()).toEqual([
      "dock-scene-collection-looks-v1",
      "dock-scene-routing-v1",
      "ocs-dock-bible-preferences",
      "ocs-dock-projection-settings",
    ]);
  });

  it("leaves out OBS details, this computer's choices, the last place and what is saved elsewhere", () => {
    for (const key of [
      "ocs-dock-obs-params",
      "ocs-speech-to-scripture-mic-id",
      "ocs-dock-last-view-v1",
      "ocs-dock-worship-ui-preferences",
      "ocs-dock-notes-v1",
      "ocs-dock-broadcast-profiles-v2",
      "ocs-dock-multistream-usage-v2",
      "dtb-bg-picker-scroll-top:bible:fullscreen",
    ]) {
      expect(isBackedUpDockSetting(key)).toBe(false);
    }
  });

  it("skips a value that is too big", () => {
    const picked = collectDockSettingsForBackup({
      "ocs-dock-worship-song-defaults-v1": { text: "x".repeat(MAX_DOCK_SETTING_BYTES + 1) },
      "dock-ticker-settings": { speed: 3 },
    });
    expect(Object.keys(picked)).toEqual(["dock-ticker-settings"]);
  });
});
