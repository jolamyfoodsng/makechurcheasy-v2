/**
 * sceneCollectionLooks.ts — remember the Dock's themes for each OBS scene collection.
 *
 * A "look" is a copy of the theme choices only: which theme each tab uses for
 * full screen and lower third, their quick style edits, and the chosen
 * backgrounds. Everything else (translation, open song, notes, layout) stays
 * shared across collections.
 *
 * When OBS opens a collection that has a saved look, the Dock writes that look
 * back into its settings. A collection without one keeps the themes that are
 * already in use until the operator saves them to it.
 */

import { saveDockPreference } from "../services/dockPreferenceStorage";
import {
  getNativeDockSettingsSnapshot,
  readNativeDockSetting,
  reloadNativeDockSettings,
  removeNativeDockSetting,
  writeNativeDockSetting,
} from "../services/localDockSettings";
import { MINISTRY_LT_TABS_STORAGE_KEY } from "./ministryLtTabs";

type ReadSetting = (key: string) => unknown;

type LookSpec =
  /** Only these fields of a settings object belong to the look. */
  | { kind: "fields"; key: string; fields: readonly string[]; dockPreference?: boolean }
  /** The whole setting belongs to the look. */
  | { kind: "whole"; key: string }
  /** Every setting whose key starts with this prefix (per-tab background choices). */
  | { kind: "prefix"; prefix: string };

const FULLSCREEN_AND_LOWER_THIRD_THEME_FIELDS = [
  "fullscreenThemeId",
  "lowerThirdThemeId",
  "backgroundPreset",
  "fullscreenQuickThemeSettings",
  "lowerThirdQuickThemeSettings",
  "lowerThirdQuickThemeSettingsLinkedToFullscreen",
] as const;

export const LOOK_SPECS: readonly LookSpec[] = [
  {
    kind: "fields",
    key: "ocs-dock-bible-preferences",
    fields: [...FULLSCREEN_AND_LOWER_THIRD_THEME_FIELDS, "sceneQuickThemeSettings"],
    dockPreference: true,
  },
  {
    kind: "fields",
    key: "ocs-dock-worship-preferences",
    fields: FULLSCREEN_AND_LOWER_THIRD_THEME_FIELDS,
    dockPreference: true,
  },
  {
    kind: "fields",
    key: "ocs-dock-notes-preferences",
    fields: ["fullscreenThemeId", "lowerThirdThemeId", "fullscreenQuickSettings", "lowerThirdQuickSettings"],
  },
  {
    kind: "fields",
    key: "ocs-dock-sermon-theme-settings-v1",
    fields: [
      "fullscreenThemeId",
      "fullscreenThemeName",
      "fullscreenThemeSettings",
      "lowerThirdThemeId",
      "lowerThirdThemeName",
      "lowerThirdThemeSettings",
    ],
  },
  { kind: "whole", key: "dock-ministry-lower-third-theme" },
  { kind: "prefix", prefix: "dtb-bg-picker-type" },
  { kind: "prefix", prefix: "dtb-bg-picker-bg-type" },
];

/** A saved look. `null` in `whole` means the setting was not set when the look was saved. */
export interface DockCollectionLook {
  version: 1;
  savedAt: string;
  /** Picked fields per settings object. */
  fields: Record<string, Record<string, unknown>>;
  /** Fields that were not set, so applying the look clears them. */
  cleared: Record<string, string[]>;
  whole: Record<string, unknown>;
  /** Theme and size per Ministry lower-third tab, by tab id. */
  ltTabs: Record<string, { themeKey: string | null; size?: string }>;
}

export interface DockLookWrite {
  key: string;
  /** undefined removes the setting. */
  value: unknown;
  dockPreference?: boolean;
}

function parseObject(raw: unknown): Record<string, unknown> | null {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function prefixedKeys(keys: readonly string[], prefix: string): string[] {
  return keys.filter((key) => key === prefix || key.startsWith(`${prefix}:`));
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Copy the current theme choices. `keys` lists every saved setting key (for prefix specs). */
export function captureLook(read: ReadSetting, keys: readonly string[], now = new Date()): DockCollectionLook {
  const look: DockCollectionLook = {
    version: 1,
    savedAt: now.toISOString(),
    fields: {},
    cleared: {},
    whole: {},
    ltTabs: {},
  };

  for (const spec of LOOK_SPECS) {
    if (spec.kind === "fields") {
      const current = parseObject(read(spec.key)) ?? {};
      const picked: Record<string, unknown> = {};
      const cleared: string[] = [];
      for (const field of spec.fields) {
        if (Object.prototype.hasOwnProperty.call(current, field) && current[field] !== undefined) {
          picked[field] = current[field];
        } else {
          cleared.push(field);
        }
      }
      look.fields[spec.key] = picked;
      look.cleared[spec.key] = cleared;
    } else if (spec.kind === "whole") {
      const value = read(spec.key);
      look.whole[spec.key] = value === undefined ? null : value;
    } else {
      for (const key of prefixedKeys(keys, spec.prefix)) {
        const value = read(key);
        if (value !== undefined) look.whole[key] = value;
      }
    }
  }

  const ltTabs = parseObject(read(MINISTRY_LT_TABS_STORAGE_KEY));
  if (ltTabs && Array.isArray(ltTabs.tabs)) {
    for (const tab of ltTabs.tabs) {
      if (!tab || typeof tab !== "object") continue;
      const { id, themeKey, size } = tab as Record<string, unknown>;
      if (typeof id !== "string" || !id) continue;
      look.ltTabs[id] = {
        themeKey: typeof themeKey === "string" ? themeKey : null,
        ...(typeof size === "string" ? { size } : {}),
      };
    }
  }

  return look;
}

/**
 * The settings writes that turn the current settings into `look`. Only
 * settings that would actually change are returned, so an empty list means
 * the Dock already shows this look.
 */
export function computeLookWrites(look: DockCollectionLook, read: ReadSetting, keys: readonly string[]): DockLookWrite[] {
  const writes: DockLookWrite[] = [];

  for (const spec of LOOK_SPECS) {
    if (spec.kind === "fields") {
      const raw = read(spec.key);
      const current = parseObject(raw) ?? {};
      const next: Record<string, unknown> = { ...current };
      for (const field of look.cleared[spec.key] ?? []) delete next[field];
      Object.assign(next, look.fields[spec.key] ?? {});
      const changed = spec.fields.some((field) => !sameValue(current[field], next[field]));
      if (changed) writes.push({ key: spec.key, value: next, dockPreference: spec.dockPreference });
    } else if (spec.kind === "whole") {
      const wanted = look.whole[spec.key];
      const value = wanted === null ? undefined : wanted;
      if (!sameValue(read(spec.key), value)) writes.push({ key: spec.key, value });
    } else {
      const lookKeys = Object.keys(look.whole).filter((key) => prefixedKeys([key], spec.prefix).length > 0);
      for (const key of lookKeys) {
        if (!sameValue(read(key), look.whole[key])) writes.push({ key, value: look.whole[key] });
      }
      // Background choices made after the look was saved go back to the default.
      for (const key of prefixedKeys(keys, spec.prefix)) {
        if (!lookKeys.includes(key) && read(key) !== undefined) writes.push({ key, value: undefined });
      }
    }
  }

  const ltTabs = parseObject(read(MINISTRY_LT_TABS_STORAGE_KEY));
  if (ltTabs && Array.isArray(ltTabs.tabs)) {
    let changed = false;
    const tabs = ltTabs.tabs.map((tab) => {
      if (!tab || typeof tab !== "object") return tab;
      const record = tab as Record<string, unknown>;
      const saved = typeof record.id === "string" ? look.ltTabs[record.id] : undefined;
      if (!saved) return tab;
      const next: Record<string, unknown> = { ...record, themeKey: saved.themeKey };
      if (saved.size) next.size = saved.size;
      else delete next.size;
      if (!sameValue(record.themeKey, next.themeKey) || !sameValue(record.size, next.size)) changed = true;
      return next;
    });
    if (changed) writes.push({ key: MINISTRY_LT_TABS_STORAGE_KEY, value: { ...ltTabs, tabs } });
  }

  return writes;
}

// ── Stored looks per collection ──

export const COLLECTION_LOOKS_STORAGE_KEY = "dock-scene-collection-looks-v1";

export interface DockCollectionLooksStore {
  looks: Record<string, DockCollectionLook>;
  /**
   * Per-collection choice made in the Dock menu. A collection that is not
   * listed follows the app-wide setting (off unless the user turned it on).
   */
  autoSave: Record<string, boolean>;
  /** The collection whose look the Dock's settings currently hold. */
  active: string | null;
}

/** App-wide: save themes to each scene collection automatically. Off unless turned on in Settings. */
export const COLLECTION_THEMES_AUTO_SAVE_KEY = "dock-scene-collection-themes-auto-save";

export function isCollectionAutoSaveOn(
  store: DockCollectionLooksStore,
  collection: string,
  appWide: boolean,
): boolean {
  return store.autoSave[collection] ?? appWide;
}

export function emptyLooksStore(): DockCollectionLooksStore {
  return { looks: {}, autoSave: {}, active: null };
}

export function parseLooksStore(raw: unknown): DockCollectionLooksStore {
  const data = parseObject(raw);
  if (!data) return emptyLooksStore();
  const looks: Record<string, DockCollectionLook> = {};
  const rawLooks = parseObject(data.looks) ?? {};
  for (const [name, look] of Object.entries(rawLooks)) {
    const parsed = parseObject(look);
    if (parsed && parsed.version === 1) looks[name] = parsed as unknown as DockCollectionLook;
  }
  const autoSave: Record<string, boolean> = {};
  for (const [name, value] of Object.entries(parseObject(data.autoSave) ?? {})) {
    if (typeof value === "boolean") autoSave[name] = value;
  }
  return {
    looks,
    autoSave,
    active: typeof data.active === "string" && data.active ? data.active : null,
  };
}

export interface CollectionSwitchPlan {
  /** Nothing to do: the Dock already holds this collection's look. */
  unchanged: boolean;
  /** Save the Dock's current themes to the collection being left (auto-save). */
  saveCurrentAs: string | null;
  /** The look to apply, or null to keep the current themes. */
  apply: DockCollectionLook | null;
  /** A collection with no saved themes: save the themes it carries over to it (auto-save). */
  saveCarriedOverAs: string | null;
}

export function planCollectionSwitch(
  store: DockCollectionLooksStore,
  next: string,
  appWideAutoSave = false,
): CollectionSwitchPlan {
  const apply = store.looks[next] ?? null;
  const saveCarriedOverAs = !apply && isCollectionAutoSaveOn(store, next, appWideAutoSave) ? next : null;
  if (store.active === next) {
    return { unchanged: !saveCarriedOverAs, saveCurrentAs: null, apply: null, saveCarriedOverAs };
  }
  const previous = store.active;
  const saveCurrentAs = previous && isCollectionAutoSaveOn(store, previous, appWideAutoSave) ? previous : null;
  return { unchanged: false, saveCurrentAs, apply, saveCarriedOverAs };
}

/**
 * OBS has no rename event for scene collections: a rename shows up as the list
 * losing one name and gaining another. Returns [oldName, newName] when that is
 * what happened to a collection with a saved look.
 */
export function detectCollectionRename(
  store: DockCollectionLooksStore,
  previousNames: readonly string[],
  nextNames: readonly string[],
): [string, string] | null {
  const removed = previousNames.filter((name) => !nextNames.includes(name));
  const added = nextNames.filter((name) => !previousNames.includes(name));
  if (removed.length !== 1 || added.length !== 1) return null;
  const [oldName] = removed;
  const [newName] = added;
  if (!store.looks[oldName] || store.looks[newName]) return null;
  return [oldName, newName];
}

export function renameCollectionLook(
  store: DockCollectionLooksStore,
  oldName: string,
  newName: string,
): DockCollectionLooksStore {
  const looks = { ...store.looks };
  const autoSave = { ...store.autoSave };
  if (looks[oldName]) {
    looks[newName] = looks[oldName];
    delete looks[oldName];
  }
  if (oldName in autoSave) {
    autoSave[newName] = autoSave[oldName];
    delete autoSave[oldName];
  }
  return { looks, autoSave, active: store.active === oldName ? newName : store.active };
}

// ── Dock settings I/O ──

export function readLooksStore(): DockCollectionLooksStore {
  return parseLooksStore(readNativeDockSetting(COLLECTION_LOOKS_STORAGE_KEY));
}

export function writeLooksStore(store: DockCollectionLooksStore): Promise<void> {
  return writeNativeDockSetting(COLLECTION_LOOKS_STORAGE_KEY, store);
}

/** The app may have changed these while the Dock was open. */
export async function refreshCollectionThemesSettings(): Promise<void> {
  try {
    await reloadNativeDockSettings([COLLECTION_THEMES_AUTO_SAVE_KEY, COLLECTION_LOOKS_STORAGE_KEY]);
  } catch {
    // Keep what the Dock already has.
  }
}

export function readCollectionThemesAutoSave(): boolean {
  return readNativeDockSetting(COLLECTION_THEMES_AUTO_SAVE_KEY) === true;
}

export function writeCollectionThemesAutoSave(enabled: boolean): Promise<void> {
  return writeNativeDockSetting(COLLECTION_THEMES_AUTO_SAVE_KEY, enabled);
}

export function captureCurrentDockLook(): DockCollectionLook {
  return captureLook(readNativeDockSetting, Object.keys(getNativeDockSettingsSnapshot()));
}

export function computeDockLookWrites(look: DockCollectionLook): DockLookWrite[] {
  return computeLookWrites(look, readNativeDockSetting, Object.keys(getNativeDockSettingsSnapshot()));
}

/** Write the look into the Dock's settings and wait until they are saved. */
export async function applyDockLookWrites(writes: readonly DockLookWrite[]): Promise<void> {
  await Promise.all(writes.map((write) => {
    if (write.value === undefined) return removeNativeDockSetting(write.key);
    if (write.dockPreference && write.value && typeof write.value === "object") {
      return saveDockPreference(write.key, write.value as Record<string, unknown>);
    }
    return writeNativeDockSetting(write.key, write.value);
  }));
}
