import i18n from "../i18n";
 /**
 * shortcuts.ts — Centralized Keyboard Shortcut Registry
 *
 * Single source of truth for every keyboard shortcut in the app.
 * Provides:
 *   - Platform detection (⌘ on macOS, Ctrl on Windows/Linux)
 *   - Human-readable labels for tooltips ("⌘Z", "Ctrl+Z")
 *   - Categorized shortcut list for the shortcuts reference page
 *   - Matcher function for keydown handlers
 */

// ---------------------------------------------------------------------------
// Platform detection
// ---------------------------------------------------------------------------

export const isMac =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform ?? navigator.userAgent);

/** Modifier key name for display */
export const MOD_KEY = isMac ? "⌘" : "Ctrl";
export const SHIFT = "⇧";
export const ALT_KEY = isMac ? "⌥" : "Alt";

// ---------------------------------------------------------------------------
// Shortcut categories
// ---------------------------------------------------------------------------

export type ShortcutCategory =
  | "file"
  | "edit"
  | "selection"
  | "view"
  | "canvas"
  | "slots"
  | "alignment"
  | "navigation"
  | "bible"
  | "worship"
  | "quickmerge";

export const CATEGORY_LABELS: Record<ShortcutCategory, string> = {
  file: "File",
  edit: "Edit",
  selection: "Selection",
  get view() { return i18n.t("ui.viewZoom"); },
  get canvas() { return i18n.t("ui.canvasGrid"); },
  slots: "Slots",
  get alignment() { return i18n.t("ui.alignmentDistribution"); },
  navigation: "Navigation",
  bible: "Bible",
  worship: "Worship",
  get quickmerge() { return i18n.t("ui.quickMerge"); },
};

// ---------------------------------------------------------------------------
// Shortcut definition
// ---------------------------------------------------------------------------

export interface ShortcutDef {
  /** Unique action ID */
  id: string;
  /** Human label shown in menus / shortcuts page */
  label: string;
  /** Category for grouping */
  category: ShortcutCategory;
  /** Keyboard binding */
  keys: ShortcutKeys;
  /** Short description for the shortcuts page */
  description?: string;
  /** Only active in the editor (not on dashboard, settings, etc.) */
  editorOnly?: boolean;
}

export interface ShortcutKeys {
  /** Requires Cmd/Ctrl */
  meta?: boolean;
  /** Requires Shift */
  shift?: boolean;
  /** Requires Alt/Option */
  alt?: boolean;
  /** The key value (e.g. "z", "Delete", "ArrowUp", "Escape", "=", "-", "0") */
  key: string;
}

// ---------------------------------------------------------------------------
// Helper: human-readable label for a shortcut key combo
// ---------------------------------------------------------------------------

export function shortcutLabel(keys: ShortcutKeys): string {
  const parts: string[] = [];
  if (keys.meta) parts.push(MOD_KEY);
  if (keys.alt) parts.push(ALT_KEY);
  if (keys.shift) parts.push(SHIFT);

  // Pretty-print the key
  const k = keys.key;
  const pretty: Record<string, string> = {
    Delete: "⌫",
    Backspace: "⌫",
    Escape: "Esc",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    " ": "Space",
    Enter: "↵",
    "=": "+",
    "-": "−",
    "[": "[",
    "]": "]",
  };
  parts.push(pretty[k] ?? k.toUpperCase());

  return isMac ? parts.join("") : parts.join("+");
}

// ---------------------------------------------------------------------------
// Helper: does a KeyboardEvent match a ShortcutKeys binding?
// ---------------------------------------------------------------------------

export function matchesShortcut(e: KeyboardEvent, keys: ShortcutKeys): boolean {
  const meta = e.metaKey || e.ctrlKey;
  if (!!keys.meta !== meta) return false;
  if (!!keys.shift !== e.shiftKey) return false;
  if (!!keys.alt !== e.altKey) return false;
  return e.key.toLowerCase() === keys.key.toLowerCase();
}

// ---------------------------------------------------------------------------
// Tooltip helper: "Action Name (⌘Z)"
// ---------------------------------------------------------------------------

export function tooltipWithShortcut(label: string, shortcutId: string): string {
  const def = SHORTCUT_MAP.get(shortcutId);
  if (!def) return label;
  return `${label} (${shortcutLabel(def.keys)})`;
}

// ---------------------------------------------------------------------------
// The Registry
// ---------------------------------------------------------------------------

export const SHORTCUTS: readonly ShortcutDef[] = [
  // ── File ──
  { id: "save", get label() { return i18n.t("ui.save"); }, category: "file", keys: { meta: true, key: "s" }, editorOnly: true },
  { id: "push-to-obs", get label() { return i18n.t("ui.pushToObs"); }, category: "file", keys: { meta: true, shift: true, key: "p" }, editorOnly: true, get description() { return i18n.t("ui.pushLayoutToObs"); } },
  { id: "export-layout", get label() { return i18n.t("ui.exportLayout"); }, category: "file", keys: { meta: true, key: "e" }, editorOnly: true, get description() { return i18n.t("ui.exportCurrentLayoutAsJson"); } },
  { id: "import-layout", get label() { return i18n.t("ui.importLayout"); }, category: "file", keys: { meta: true, key: "i" }, get description() { return i18n.t("ui.importALayoutFromJsonFile"); } },
  { id: "new-layout", get label() { return i18n.t("ui.newLayout"); }, category: "file", keys: { meta: true, key: "n" }, get description() { return i18n.t("ui.createANewBlankLayout"); } },
  { id: "close-editor", get label() { return i18n.t("ui.closeEditor"); }, category: "file", keys: { meta: true, key: "w" }, editorOnly: true, get description() { return i18n.t("ui.saveAndReturnToDashboard"); } },

  // ── Edit ──
  { id: "undo", get label() { return i18n.t("ui.undo"); }, category: "edit", keys: { meta: true, key: "z" }, editorOnly: true },
  { id: "redo", get label() { return i18n.t("ui.redo"); }, category: "edit", keys: { meta: true, shift: true, key: "z" }, editorOnly: true },
  { id: "cut", get label() { return i18n.t("ui.cut"); }, category: "edit", keys: { meta: true, key: "x" }, editorOnly: true, get description() { return i18n.t("ui.cutSelectedRegionsToClipboard"); } },
  { id: "copy", get label() { return i18n.t("ui.copy2"); }, category: "edit", keys: { meta: true, key: "c" }, editorOnly: true, get description() { return i18n.t("ui.copySelectedRegionsToClipboard"); } },
  { id: "paste", get label() { return i18n.t("ui.paste"); }, category: "edit", keys: { meta: true, key: "v" }, editorOnly: true, get description() { return i18n.t("ui.pasteRegionsFromClipboard"); } },
  { id: "duplicate", get label() { return i18n.t("ui.duplicate"); }, category: "edit", keys: { meta: true, key: "d" }, editorOnly: true, get description() { return i18n.t("ui.duplicateSelectedRegions"); } },
  { id: "delete", get label() { return i18n.t("ui.delete4"); }, category: "edit", keys: { key: "Delete" }, editorOnly: true, get description() { return i18n.t("ui.deleteSelectedRegions"); } },
  { id: "delete-backspace", get label() { return i18n.t("ui.deleteBackspace"); }, category: "edit", keys: { key: "Backspace" }, editorOnly: true, get description() { return i18n.t("ui.deleteSelectedRegions"); } },
  { id: "rename-region", get label() { return i18n.t("ui.renameRegion"); }, category: "edit", keys: { key: "F2" }, editorOnly: true, get description() { return i18n.t("ui.renameSelectedRegion"); } },

  // ── Selection ──
  { id: "select-all", get label() { return i18n.t("ui.selectAll2"); }, category: "selection", keys: { meta: true, key: "a" }, editorOnly: true },
  { id: "deselect", get label() { return i18n.t("ui.deselectAll"); }, category: "selection", keys: { key: "Escape" }, editorOnly: true },
  { id: "cycle-next", get label() { return i18n.t("ui.selectNextRegion"); }, category: "selection", keys: { key: "Tab" }, editorOnly: true, get description() { return i18n.t("ui.cycleSelectionToNextRegion"); } },
  { id: "cycle-prev", get label() { return i18n.t("ui.selectPreviousRegion"); }, category: "selection", keys: { shift: true, key: "Tab" }, editorOnly: true, get description() { return i18n.t("ui.cycleSelectionToPreviousRegion"); } },

  // ── View & Zoom ──
  { id: "zoom-in", get label() { return i18n.t("ui.zoomIn"); }, category: "view", keys: { meta: true, key: "=" }, editorOnly: true },
  { id: "zoom-out", get label() { return i18n.t("ui.zoomOut"); }, category: "view", keys: { meta: true, key: "-" }, editorOnly: true },
  { id: "zoom-fit", get label() { return i18n.t("ui.zoomToFit"); }, category: "view", keys: { meta: true, key: "0" }, editorOnly: true },

  // ── Canvas & Grid ──
  { id: "toggle-grid", get label() { return i18n.t("ui.toggleGrid"); }, category: "canvas", keys: { meta: true, key: "g" }, editorOnly: true },
  { id: "toggle-snap", get label() { return i18n.t("ui.toggleSnap"); }, category: "canvas", keys: { meta: true, shift: true, key: "s" }, editorOnly: true, get description() { return i18n.t("ui.toggleSnapToGrid"); } },
  { id: "toggle-safe-frame", get label() { return i18n.t("ui.toggleSafeFrame"); }, category: "canvas", keys: { meta: true, key: "'" }, editorOnly: true },
  { id: "reset-canvas", get label() { return i18n.t("ui.resetCanvas"); }, category: "canvas", keys: { meta: true, shift: true, key: "r" }, editorOnly: true, get description() { return i18n.t("ui.unassignAllScenesAndResetBackground"); } },
  { id: "toggle-background", get label() { return i18n.t("ui.backgroundSettings"); }, category: "canvas", keys: { meta: true, key: "b" }, editorOnly: true, get description() { return i18n.t("ui.openBackgroundPicker"); } },

  // ── Slots ──
  { id: "bring-forward", get label() { return i18n.t("ui.bringForward2"); }, category: "slots", keys: { meta: true, key: "]" }, editorOnly: true },
  { id: "send-backward", get label() { return i18n.t("ui.sendBackward2"); }, category: "slots", keys: { meta: true, key: "[" }, editorOnly: true },
  { id: "bring-to-front", get label() { return i18n.t("ui.bringToFront"); }, category: "slots", keys: { meta: true, shift: true, key: "]" }, editorOnly: true },
  { id: "send-to-back", get label() { return i18n.t("ui.sendToBack"); }, category: "slots", keys: { meta: true, shift: true, key: "[" }, editorOnly: true },
  { id: "lock-region", get label() { return i18n.t("ui.lockUnlock"); }, category: "slots", keys: { meta: true, key: "l" }, editorOnly: true },
  { id: "lock-all", get label() { return i18n.t("ui.lockAllRegions"); }, category: "slots", keys: { meta: true, shift: true, key: "l" }, editorOnly: true, get description() { return i18n.t("ui.lockEveryRegionOnTheCanvas"); } },
  { id: "unlock-all", get label() { return i18n.t("ui.unlockAllRegions"); }, category: "slots", keys: { meta: true, shift: true, key: "u" }, editorOnly: true, get description() { return i18n.t("ui.unlockEveryRegionOnTheCanvas"); } },

  // ── Alignment & Distribution ──
  { id: "align-left", get label() { return i18n.t("ui.alignLeft2"); }, category: "alignment", keys: { meta: true, alt: true, key: "ArrowLeft" }, editorOnly: true, get description() { return i18n.t("ui.alignSelectedRegionsToTheLeft"); } },
  { id: "align-right", get label() { return i18n.t("ui.alignRight2"); }, category: "alignment", keys: { meta: true, alt: true, key: "ArrowRight" }, editorOnly: true, get description() { return i18n.t("ui.alignSelectedRegionsToTheRight"); } },
  { id: "align-top", get label() { return i18n.t("ui.alignTop"); }, category: "alignment", keys: { meta: true, alt: true, key: "ArrowUp" }, editorOnly: true, get description() { return i18n.t("ui.alignSelectedRegionsToTheTop"); } },
  { id: "align-bottom", get label() { return i18n.t("ui.alignBottom"); }, category: "alignment", keys: { meta: true, alt: true, key: "ArrowDown" }, editorOnly: true, get description() { return i18n.t("ui.alignSelectedRegionsToTheBottom"); } },
  { id: "align-center-h", get label() { return i18n.t("ui.alignCenterHorizontally"); }, category: "alignment", keys: { meta: true, alt: true, key: "h" }, editorOnly: true, get description() { return i18n.t("ui.alignCentersHorizontally"); } },
  { id: "align-center-v", get label() { return i18n.t("ui.alignCenterVertically"); }, category: "alignment", keys: { meta: true, alt: true, key: "v" }, editorOnly: true, get description() { return i18n.t("ui.alignCentersVertically"); } },
  { id: "distribute-h", get label() { return i18n.t("ui.distributeHorizontally"); }, category: "alignment", keys: { meta: true, shift: true, alt: true, key: "h" }, editorOnly: true, get description() { return i18n.t("ui.evenlyDistributeHorizontally"); } },
  { id: "distribute-v", get label() { return i18n.t("ui.distributeVertically"); }, category: "alignment", keys: { meta: true, shift: true, alt: true, key: "v" }, editorOnly: true, get description() { return i18n.t("ui.evenlyDistributeVertically"); } },

  // ── Nudge (arrow keys) ──
  { id: "nudge-left", get label() { return i18n.t("ui.moveLeft"); }, category: "edit", keys: { key: "ArrowLeft" }, editorOnly: true, get description() { return i18n.t("ui.nudgeSelection1pxLeft"); } },
  { id: "nudge-right", get label() { return i18n.t("ui.moveRight"); }, category: "edit", keys: { key: "ArrowRight" }, editorOnly: true, get description() { return i18n.t("ui.nudgeSelection1pxRight"); } },
  { id: "nudge-up", get label() { return i18n.t("ui.moveUp2"); }, category: "edit", keys: { key: "ArrowUp" }, editorOnly: true, get description() { return i18n.t("ui.nudgeSelection1pxUp"); } },
  { id: "nudge-down", get label() { return i18n.t("ui.moveDown2"); }, category: "edit", keys: { key: "ArrowDown" }, editorOnly: true, get description() { return i18n.t("ui.nudgeSelection1pxDown"); } },
  { id: "nudge-left-big", get label() { return i18n.t("ui.moveLeft10"); }, category: "edit", keys: { shift: true, key: "ArrowLeft" }, editorOnly: true, get description() { return i18n.t("ui.nudgeSelection10pxLeft"); } },
  { id: "nudge-right-big", get label() { return i18n.t("ui.moveRight10"); }, category: "edit", keys: { shift: true, key: "ArrowRight" }, editorOnly: true, get description() { return i18n.t("ui.nudgeSelection10pxRight"); } },
  { id: "nudge-up-big", get label() { return i18n.t("ui.moveUp10"); }, category: "edit", keys: { shift: true, key: "ArrowUp" }, editorOnly: true, get description() { return i18n.t("ui.nudgeSelection10pxUp"); } },
  { id: "nudge-down-big", get label() { return i18n.t("ui.moveDown10"); }, category: "edit", keys: { shift: true, key: "ArrowDown" }, editorOnly: true, get description() { return i18n.t("ui.nudgeSelection10pxDown"); } },

  // ── Navigation ──
  { id: "go-back", get label() { return i18n.t("ui.backToDashboard"); }, category: "navigation", keys: { key: "Escape" }, get description() { return i18n.t("ui.returnToDashboardWhenNothingSelected"); } },
  { id: "open-settings", get label() { return i18n.t("ui.openSettings"); }, category: "navigation", keys: { meta: true, key: "," }, get description() { return i18n.t("ui.openApplicationSettings"); } },
  { id: "global-search", get label() { return i18n.t("ui.globalSearch"); }, category: "navigation", keys: { meta: true, key: "k" }, get description() { return i18n.t("ui.openGlobalSearchModal"); } },

  // ── Bible ──
  { id: "bible-next-verse", get label() { return i18n.t("ui.nextVerse"); }, category: "bible", keys: { key: "ArrowRight" }, get description() { return i18n.t("ui.navigateToTheNextVerse"); } },
  { id: "bible-prev-verse", get label() { return i18n.t("ui.previousVerse"); }, category: "bible", keys: { key: "ArrowLeft" }, get description() { return i18n.t("ui.navigateToThePreviousVerse"); } },
  { id: "bible-next-chapter", get label() { return i18n.t("ui.nextChapter2"); }, category: "bible", keys: { shift: true, key: "ArrowRight" }, get description() { return i18n.t("ui.jumpToNextChapter"); } },
  { id: "bible-prev-chapter", get label() { return i18n.t("ui.previousChapter2"); }, category: "bible", keys: { shift: true, key: "ArrowLeft" }, get description() { return i18n.t("ui.jumpToPreviousChapter"); } },
  { id: "bible-send-verse", get label() { return i18n.t("ui.sendVerseToObs"); }, category: "bible", keys: { key: "Enter" }, get description() { return i18n.t("ui.doubleClickOrClickAndPressEnter"); } },
  { id: "bible-switch-theme", get label() { return i18n.t("ui.switchTheme19"); }, category: "bible", keys: { meta: true, key: "1" }, get description() { return i18n.t("ui.switchToNthBibleTheme19"); } },
  { id: "bible-toggle-fav", get label() { return i18n.t("ui.toggleFavourite"); }, category: "bible", keys: { meta: true, key: "d" }, get description() { return i18n.t("ui.addRemoveCurrentVerseFromFavourites"); } },
  { id: "bible-blank", get label() { return i18n.t("ui.blankUnblank"); }, category: "bible", keys: { key: "b" }, get description() { return i18n.t("ui.blankOrUnblankTheScreen"); } },
  { id: "bible-clear", get label() { return i18n.t("ui.clearObsOutput"); }, category: "bible", keys: { key: "Escape" }, get description() { return i18n.t("ui.clearCurrentBibleOutputFromObs"); } },
  { id: "bible-smart-search", get label() { return i18n.t("ui.smartSearch"); }, category: "bible", keys: { meta: true, key: "k" }, get description() { return i18n.t("ui.openBibleSmartSearch"); } },

  // ── Worship ──
  { id: "worship-next-slide", get label() { return i18n.t("ui.nextSlide2"); }, category: "worship", keys: { key: "ArrowRight" }, get description() { return i18n.t("ui.advanceToNextLyricsSlide"); } },
  { id: "worship-prev-slide", get label() { return i18n.t("ui.previousSlide2"); }, category: "worship", keys: { key: "ArrowLeft" }, get description() { return i18n.t("ui.goBackToPreviousSlide"); } },
  { id: "worship-blackout", get label() { return i18n.t("ui.blackout"); }, category: "worship", keys: { key: "b" }, get description() { return i18n.t("ui.toggleBlackoutOnWorshipDisplay"); } },
  { id: "worship-clear", get label() { return i18n.t("ui.clearDisplay"); }, category: "worship", keys: { key: "c" }, get description() { return i18n.t("ui.clearLyricsFromDisplay"); } },
  { id: "worship-theme-cycle", get label() { return i18n.t("ui.switchTheme14"); }, category: "worship", keys: { key: "1" }, get description() { return i18n.t("ui.quickSwitchWorshipTheme"); } },

  // ── Quick Merge ──
  { id: "qm-apply-preview", get label() { return i18n.t("ui.applyToPreview"); }, category: "quickmerge", keys: { meta: true, shift: true, key: "p" }, get description() { return i18n.t("ui.buildCompositionAndLoadIntoPreview"); } },
  { id: "qm-take-live", get label() { return i18n.t("ui.takeLive"); }, category: "quickmerge", keys: { meta: true, key: "Enter" }, get description() { return i18n.t("ui.buildCompositionAndGoLive"); } },
] as const;

// ---------------------------------------------------------------------------
// Fast lookup map
// ---------------------------------------------------------------------------

export const SHORTCUT_MAP: ReadonlyMap<string, ShortcutDef> = new Map(
  SHORTCUTS.map((s) => [s.id, s])
);

// ---------------------------------------------------------------------------
// Grouped by category (for shortcuts reference page)
// ---------------------------------------------------------------------------

export function getShortcutsByCategory(): Map<ShortcutCategory, ShortcutDef[]> {
  const map = new Map<ShortcutCategory, ShortcutDef[]>();
  for (const s of SHORTCUTS) {
    if (!map.has(s.category)) map.set(s.category, []);
    map.get(s.category)!.push(s);
  }
  return map;
}
