/**
 * dockSettingsBackup.ts
 *
 * Which of the Dock's saved settings go into the cloud backup, and how they come back.
 * The backup already carries songs, notes, broadcast profiles, branding and themes; this adds
 * the Dock's own settings (scene routing, quick settings, preferences, looks).
 *
 * Left out on purpose:
 *  - what the backup already holds another way (notes, broadcast profiles and their keys),
 *  - things tied to this computer or this OBS (OBS connection, microphone, zoom, usage counters),
 *  - the place the operator was (last verse, song, tab) and recent searches: they change all the
 *    time and would make every backup look "changed",
 *  - anything over MAX_VALUE_BYTES (the per-song defaults can be megabytes).
 */

import { getNativeDockSettingsSnapshot, writeNativeDockSetting } from "./localDockSettings";

export const MAX_DOCK_SETTING_BYTES = 200_000;

const EXCLUDED_KEYS = new Set<string>([
  "__mce_native_dock_settings_migration_v1",
  "ocs-dock-notes-v1",
  "ocs-dock-notes-v1-saved-at",
  "ocs-dock-notes-preferences",
  "ocs-dock-notes-translations-v1",
  "ocs-dock-broadcast-profiles-v2",
  "ocs-dock-staged-item",
  "ocs-dock-obs-params",
  "ocs-dock-presentation-active-module-v1",
  "ocs-dock-program-background-last-scene-v1",
  "ocs-dock-last-view-v1",
  "ocs-dock-worship-ui-preferences",
  "ocs-dock-bible-ui-preferences",
  "ocs-dock-shell-preferences",
  "ocs-dock-bible-recent-searches-v1",
  "ocs-dock-worship-recent-searches-v1",
  "ocs-speech-to-scripture-mic-id",
  "mce-dock-browser-zoom-baseline-v1",
]);

const EXCLUDED_PREFIXES = [
  "ocs-dock-multistream-",
  "dtb-bg-picker-scroll-top:",
  "dtb-bg-picker-tab:",
  "dtb-bg-picker-layout-subtab:",
  "dtb-bg-picker-text-subtab:",
];

export function isBackedUpDockSetting(key: string): boolean {
  if (EXCLUDED_KEYS.has(key)) return false;
  return !EXCLUDED_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/** The Dock settings a backup should carry, from the saved settings of the signed-in account. */
export function collectDockSettingsForBackup(
  all: Record<string, unknown> = getNativeDockSettingsSnapshot(),
): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const key of Object.keys(all).sort()) {
    if (!isBackedUpDockSetting(key)) continue;
    const value = all[key];
    if (value === undefined) continue;
    let size = 0;
    try { size = JSON.stringify(value).length; } catch { continue; }
    if (size > MAX_DOCK_SETTING_BYTES) continue;
    picked[key] = value;
  }
  return picked;
}

/** Puts backed-up Dock settings back. Only keys a backup may hold are written. Returns how many. */
export function restoreDockSettingsFromBackup(saved: unknown): number {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return 0;
  let count = 0;
  for (const [key, value] of Object.entries(saved as Record<string, unknown>)) {
    if (!isBackedUpDockSetting(key) || value === undefined) continue;
    void writeNativeDockSetting(key, value);
    count += 1;
  }
  return count;
}
