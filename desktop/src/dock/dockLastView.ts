/**
 * dockLastView.ts
 *
 * Remembers where the operator was in each Dock tab (the open note, the media folder, the active
 * countdown, ...) so a refresh or an OBS reload puts everything back. Only the place is saved, never
 * anything sent to the output. Saved with the Dock's other settings, so it is written straight away
 * and is also sent when the page is refreshed (see flushNativeDockSettings).
 */

import { readNativeDockSetting, writeNativeDockSetting } from "../services/localDockSettings";

const DOCK_LAST_VIEW_KEY = "ocs-dock-last-view-v1";

type LastViewMap = Record<string, unknown>;

function readAll(): LastViewMap {
  const raw = readNativeDockSetting<unknown>(DOCK_LAST_VIEW_KEY);
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? { ...(parsed as LastViewMap) } : {};
  } catch {
    return {};
  }
}

/** What was saved for one area, or `undefined`. The caller checks the shape. */
export function readDockLastView<T extends object>(area: string): Partial<T> | undefined {
  const value = readAll()[area];
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Partial<T>) : undefined;
}

/** Saves one area. Nothing is written when it is unchanged. */
export function writeDockLastView(area: string, value: object): void {
  const all = readAll();
  if (JSON.stringify(all[area]) === JSON.stringify(value)) return;
  all[area] = value;
  void writeNativeDockSetting(DOCK_LAST_VIEW_KEY, all);
}
