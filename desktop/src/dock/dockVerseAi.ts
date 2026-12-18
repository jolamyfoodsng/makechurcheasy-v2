/**
 * Verse AI inside the main Dock.
 *
 * Verse AI (speech-to-scripture) used to be its own OBS dock ("Scripture
 * Assistant"). It now lives in the Dock's Bible tab: a "Verse AI" button at the
 * right of the chapter bar opens it at the top of the tab, and it can be
 * enlarged to fill the Bible tab. Listening is started and stopped in the
 * MakeChurchEazy app.
 */

export const VERSE_AI_TAB_HIDDEN_STORAGE_KEY = "ocs-dock-verse-ai-tab-hidden-v1";
export const VERSE_AI_OPEN_STORAGE_KEY = "ocs-dock-verse-ai-open-v1";

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

/** Churches that don't use Verse AI can hide it from the Bible tab in the Dock menu. */
export function readVerseAiTabHidden(): boolean {
  return readFlag(VERSE_AI_TAB_HIDDEN_STORAGE_KEY);
}

export function writeVerseAiTabHidden(hidden: boolean): void {
  writeFlag(VERSE_AI_TAB_HIDDEN_STORAGE_KEY, hidden);
}

/** True when Verse AI is open at the top of the Bible tab. It starts closed. */
export function readVerseAiOpen(): boolean {
  return readFlag(VERSE_AI_OPEN_STORAGE_KEY);
}

export function writeVerseAiOpen(open: boolean): void {
  writeFlag(VERSE_AI_OPEN_STORAGE_KEY, open);
}

export const VERSE_AI_SUGGESTIONS_OPEN_STORAGE_KEY = "ocs-dock-verse-ai-suggestions-open-v1";
export const VERSE_AI_BAR_COLLAPSED_STORAGE_KEY = "ocs-dock-verse-ai-bar-collapsed-v1";

/** The suggested-verses panel under the Verse AI bar. It starts closed and is remembered. */
export function readVerseAiSuggestionsOpen(): boolean {
  return readFlag(VERSE_AI_SUGGESTIONS_OPEN_STORAGE_KEY);
}

export function writeVerseAiSuggestionsOpen(open: boolean): void {
  writeFlag(VERSE_AI_SUGGESTIONS_OPEN_STORAGE_KEY, open);
}

/** The Verse AI bar shrunk to its title row. Remembered between sessions. */
export function readVerseAiBarCollapsed(): boolean {
  return readFlag(VERSE_AI_BAR_COLLAPSED_STORAGE_KEY);
}

export function writeVerseAiBarCollapsed(collapsed: boolean): void {
  writeFlag(VERSE_AI_BAR_COLLAPSED_STORAGE_KEY, collapsed);
}

export const VERSE_AI_DRAWER_SIDE_STORAGE_KEY = "ocs-dock-verse-ai-drawer-side-v1";
export type VerseAiDrawerSide = "left" | "right";

/** Which edge the full Verse AI panel slides in from. Remembered between sessions. */
export function readVerseAiDrawerSide(): VerseAiDrawerSide {
  try {
    return localStorage.getItem(VERSE_AI_DRAWER_SIDE_STORAGE_KEY) === "right" ? "right" : "left";
  } catch {
    return "left";
  }
}

export function writeVerseAiDrawerSide(side: VerseAiDrawerSide): void {
  try {
    localStorage.setItem(VERSE_AI_DRAWER_SIDE_STORAGE_KEY, side);
  } catch {
    /* storage unavailable */
  }
}

/** Suggested verses shown in the panel: few, so the verse list keeps its room. */
export const VERSE_AI_PANEL_CHIP_LIMIT = 3;

export interface VerseAiChipVerse {
  key: string;
  label: string;
  snippet: string;
  suggestion: boolean;
}

/** The chips to show under the chapter bar: newest first, minus what the operator cleared, capped at `limit`. */
export function pickVerseAiChips<T extends { key: string }>(
  recent: readonly T[],
  cleared: ReadonlySet<string>,
  limit = 6,
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const verse of recent) {
    if (!verse.key || cleared.has(verse.key) || seen.has(verse.key)) continue;
    seen.add(verse.key);
    out.push(verse);
    if (out.length >= limit) break;
  }
  return out;
}
