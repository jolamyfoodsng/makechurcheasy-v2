import { knownText } from "../i18n/knownText";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { themeCardLooks } from "./themeCardLooks";
import { useTranslation } from "react-i18next";
import Icon from "../components/Icon";
import LoadingScreen from "../components/LoadingScreen";
import WatchTutorialButton from "../components/WatchTutorialButton";
import type { BibleTheme } from "../bible/types";
import { deleteCustomTheme, saveCustomTheme } from "../bible/bibleDb";
import ModalDialog from "../components/ModalDialog";
import { Copy } from "../components/icons/NativeIcons";
import ThemeCreatorModal from "./ThemeCreatorModal";
import ThemePreviewSurface from "../components/ThemePreviewSurface";
import ThemeLayoutPreview from "../themes/layout/ThemeLayoutPreview";
import { getThemeLayout } from "../themes/layout/presetThemes";
import { dockBridge } from "../services/dockBridge";
import {
  type ThemeLibrary,
  addThemeToLibrary,
  isThemeInLibrary,
  loadThemeLibrary,
  removeThemeFromLibrary,
} from "../services/themeLibrary";
import { NEW_USER_THEME_IDS } from "../themes/layout/presetThemes";
import {
  type DockThemeOptOuts,
  isThemeHiddenFromDock,
  loadDockThemeOptOuts,
  setThemeHiddenFromDock,
  withThemeHidden,
} from "../services/dockThemeAvailability";
import {
  type DockProductionSettingsPayload,
  type ProductionSettings,
  getDefaultProductionSettings,
  getProductionSettings,
  loadAvailableProductionThemes,
  resolveProductionSettings,
  saveProductionSettings,
  syncProductionSettingsToDock,
} from "../services/productionSettings";
import { useThemeCreateGate } from "../hooks/useThemeCreateGate";
import { lockedThemeMessage, planLockedThemeIds } from "../themes/planLocks";
import { fuzzyMatch } from "../services/fuzzySearch";
import { importThemeFile } from "../themes/themeBundle";
import { THEME_FILE_ACCEPT, pickThemeFile, themeFileFromPath, type ThemeFilePick } from "../themes/themeFileDrop";
import { useFileDropZone } from "../hooks/useFileDropZone";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type StatusTone = "success" | "error";

interface StatusMessage {
  tone: StatusTone;
  text: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sortThemesForDisplay(themes: BibleTheme[]): BibleTheme[] {
  return [...themes].sort((left, right) => {
    if (left.source === "custom" && right.source !== "custom") return -1;
    if (left.source !== "custom" && right.source === "custom") return 1;
    if (left.source === "custom" && right.source === "custom") {
      return (
        new Date(right.updatedAt || right.createdAt).getTime() -
        new Date(left.updatedAt || left.createdAt).getTime()
      );
    }
    return left.name.localeCompare(right.name);
  });
}

function toPlainSettings(payload: DockProductionSettingsPayload): ProductionSettings {
  return {
    updatedAt: payload.updatedAt,
    bible: {
      defaultMode: payload.bible.defaultMode,
      fullscreenThemeId: payload.bible.fullscreenTheme.id,
      lowerThirdThemeId: payload.bible.lowerThirdTheme.id,
    },
    worship: {
      defaultMode: payload.worship.defaultMode,
      fullscreenThemeId: payload.worship.fullscreenTheme.id,
      lowerThirdThemeId: payload.worship.lowerThirdTheme.id,
    },
    notes: {
      defaultMode: (payload.notes ?? payload.worship).defaultMode,
      fullscreenThemeId: (payload.notes ?? payload.worship).fullscreenTheme.id,
      lowerThirdThemeId: (payload.notes ?? payload.worship).lowerThirdTheme.id,
    },
  };
}

type ThemeTarget = "bible" | "worship" | "notes";
const THEME_TARGETS: ThemeTarget[] = ["bible", "worship", "notes"];
type ThemeSort = "newest" | "oldest" | "name" | "in-use";

function themeTime(theme: BibleTheme): number {
  const time = new Date(theme.createdAt || theme.updatedAt || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function matchesThemeSearch(theme: BibleTheme, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  return [theme.name, theme.description ?? "", ...(theme.categories ?? [])]
    .some((value) => fuzzyMatch(q, value));
}

function alignSettingsToThemes(
  settings: ProductionSettings,
  themes: BibleTheme[],
): ProductionSettings {
  return toPlainSettings(resolveProductionSettings(settings, themes));
}

/** Lower third or full screen, also for layout themes (their layout says which). */
function themeFormat(theme: BibleTheme): "lower-third" | "fullscreen" {
  const layout = getThemeLayout(theme);
  if (layout) return layout.format;
  return theme.templateType === "lower-third" ? "lower-third" : "fullscreen";
}

type ThemeLook = "lower-third" | "fullscreen";
type ThemeSlot = "lowerThirdThemeId" | "fullscreenThemeId";

/** True when the theme has both a full-screen and a lower-third look. */
function hasBothLooks(theme: BibleTheme): boolean {
  return Boolean(theme.variants?.fullscreen && theme.variants?.lowerThird);
}

/** Can this theme be shown in the given look? */
function themeHasLook(theme: BibleTheme, look: ThemeLook): boolean {
  return hasBothLooks(theme) || themeFormat(theme) === look;
}

/** The layout to preview for a look (layout themes only). */
function themeLayoutFor(theme: BibleTheme, look: ThemeLook) {
  const variant = look === "fullscreen" ? theme.variants?.fullscreen : theme.variants?.lowerThird;
  return variant?.settings?.layout ?? getThemeLayout(theme);
}

/** Settings slots a theme fills when picked: both looks when it has them. */
function themeSlots(theme: BibleTheme): ThemeSlot[] {
  if (hasBothLooks(theme)) return ["lowerThirdThemeId", "fullscreenThemeId"];
  return [themeFormat(theme) === "lower-third" ? "lowerThirdThemeId" : "fullscreenThemeId"];
}

function themePreviewBackground(theme: BibleTheme): string {
  const backgroundImage = theme.settings.backgroundImage?.trim();
  if (backgroundImage) {
    return `rgba(7, 12, 22, 0.4) url(${backgroundImage}) center/cover`;
  }
  return theme.settings.backgroundColor;
}

const HOWTO_COLLAPSED_KEY = "mce-themes-howto-collapsed";

function loadHowToOpen(): boolean {
  try {
    return localStorage.getItem(HOWTO_COLLAPSED_KEY) !== "true";
  } catch {
    return true;
  }
}

interface ImportNotice {
  tone: "warning" | "danger";
  title: string;
  text: string;
  lines?: string[];
  /** Imported with warnings: opens in the editor once the notice is closed. */
  theme?: BibleTheme;
}

export default function ProductionThemeSettingsPage() {
  const { t } = useTranslation();
  const themeGate = useThemeCreateGate();

  const [loading, setLoading] = useState(true);
  const [themes, setThemes] = useState<BibleTheme[]>([]);
  const [settings, setSettings] = useState<ProductionSettings>(getDefaultProductionSettings);
  const [editingTheme, setEditingTheme] = useState<BibleTheme | null>(null);
  const [showCreator, setShowCreator] = useState(false);
  const [pendingDeleteTheme, setPendingDeleteTheme] = useState<BibleTheme | null>(null);
  const [pendingDuplicateTheme, setPendingDuplicateTheme] = useState<BibleTheme | null>(null);
  const [duplicating, setDuplicating] = useState(false);
  const [status, setStatus] = useState<StatusMessage | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [storedSettings, availableThemes] = await Promise.all([
        getProductionSettings(),
        loadAvailableProductionThemes(),
      ]);

      setThemes(availableThemes);
      setSettings(alignSettingsToThemes(storedSettings, availableThemes));
    } catch (err) {
      console.error("[ProductionThemeSettingsPage] Failed to load production settings:", err);
      setStatus({
        tone: "error",
        text: t("themes.loadError", "Failed to load themes"),
      });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(null), 3500);
    return () => window.clearTimeout(timer);
  }, [status]);

  const customThemes = useMemo(
    () => themes.filter((theme) => theme.source === "custom"),
    [themes],
  );

  // Every built-in theme: the layout lower thirds (Chapter Number, Caption Rule,
  // Scripture Tab…) first, then the classic ones.
  const builtinThemes = useMemo(() => {
    const builtins = themes.filter((theme) => theme.source !== "custom");
    const layout = builtins.filter((theme) => Boolean(getThemeLayout(theme)));
    const classic = builtins.filter((theme) => !getThemeLayout(theme));
    return [...layout, ...classic];
  }, [themes]);

  // Every ready-made theme has both looks; this only picks which one the cards show.
  const [previewLook, setPreviewLook] = useState<ThemeLook>("lower-third");

  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<ThemeSort>("newest");
  // Your own themes are in the Dock's Bible, Worship and Notes tabs from the moment they exist.
  // Nothing to switch on: this only holds the ones someone chose to hide.
  const [dockOptOuts, setDockOptOuts] = useState<DockThemeOptOuts>({});
  useEffect(() => {
    let cancelled = false;
    void loadDockThemeOptOuts().then((stored) => {
      if (!cancelled) setDockOptOuts(stored);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // New accounts start with three ready-made themes; the rest wait in the Theme Library until added.
  // `null` = nothing stored yet (everything is shown, as before the library existed).
  const [library, setLibrary] = useState<ThemeLibrary | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void loadThemeLibrary().then((stored) => {
      if (!cancelled) setLibrary(stored);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const changeLibrary = useCallback(
    async (themeId: string, add: boolean) => {
      try {
        setLibrary(await (add ? addThemeToLibrary(themeId) : removeThemeFromLibrary(themeId)));
      } catch (err) {
        console.error("[ProductionThemeSettingsPage] Failed to change the theme library:", err);
        setLibrary(await loadThemeLibrary());
        setStatus({
          tone: "error",
          text: t("themes.libraryChangeFailed", "Could not change your themes"),
        });
      }
    },
    [t],
  );

  const setHiddenFromDock = useCallback(
    async (themeId: string, hidden: boolean) => {
      // Show the change at once; the saved list replaces it when the write finishes.
      setDockOptOuts((current) => withThemeHidden(current, themeId, hidden));
      try {
        setDockOptOuts(await setThemeHiddenFromDock(themeId, hidden));
      } catch (err) {
        console.error("[ProductionThemeSettingsPage] Failed to save Dock theme visibility:", err);
        setDockOptOuts(await loadDockThemeOptOuts());
        setStatus({
          tone: "error",
          text: t("themes.dockVisibilityFailed", "Could not change whether this theme shows in the Dock"),
        });
      }
    },
    [t],
  );

  const isThemeInUse = (theme: BibleTheme, target: ThemeTarget): boolean =>
    themeSlots(theme).every((slot) => settings[target]?.[slot] === theme.id);

  // Ready-made themes past the plan's allowance are locked (the first N stay open); a theme that is
  // already in use stays usable. Your own themes are never locked.
  const lockedThemeIds = planLockedThemeIds(
    themes,
    themeGate.themeLimit,
    themes.filter((theme) => THEME_TARGETS.some((target) => isThemeInUse(theme, target))).map((theme) => theme.id),
  );

  const sortThemes = (list: BibleTheme[]): BibleTheme[] => {
    // Array.sort is stable, so ties keep the curated order.
    const sorted = [...list];
    if (sortBy === "newest") sorted.sort((a, b) => themeTime(b) - themeTime(a));
    else if (sortBy === "oldest") sorted.sort((a, b) => themeTime(a) - themeTime(b));
    else if (sortBy === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    else {
      const used = (theme: BibleTheme) => THEME_TARGETS.some((target) => isThemeInUse(theme, target)) ? 0 : 1;
      sorted.sort((a, b) => used(a) - used(b));
    }
    return sorted;
  };

  // A theme that is selected for Bible, Worship or Notes always stays in My Themes.
  const isThemeUsedAnywhere = (theme: BibleTheme): boolean => THEME_TARGETS.some((target) => isThemeInUse(theme, target));
  const isInMyThemes = (theme: BibleTheme): boolean => isThemeInLibrary(library, theme.id) || isThemeUsedAnywhere(theme);
  const libraryActive = library?.mode === "curated";
  const visibleBuiltinThemes = sortThemes(
    builtinThemes.filter((theme) => isInMyThemes(theme) && themeHasLook(theme, previewLook) && matchesThemeSearch(theme, searchQuery)),
  );
  const libraryThemes = sortThemes(
    builtinThemes.filter((theme) => !isInMyThemes(theme) && themeHasLook(theme, previewLook) && matchesThemeSearch(theme, searchQuery)),
  );
  const visibleCustomThemes = sortThemes(
    customThemes.filter((theme) => matchesThemeSearch(theme, searchQuery)),
  );

  // ---------------------------------------------------------------------------
  // Settings persistence
  // ---------------------------------------------------------------------------

  const persistSettings = useCallback(
    async (nextSettings: ProductionSettings, successText: string, themePool = themes) => {
      const aligned = alignSettingsToThemes(nextSettings, themePool);
      const saved = await saveProductionSettings(aligned);
      const dockPayload = await syncProductionSettingsToDock(saved);
      dockBridge.sendFullState({ productionSettings: dockPayload });
      setSettings(saved);
      setStatus({ tone: "success", text: successText });
    },
    [themes],
  );

  const handleThemeSaved = useCallback(
    async (theme: BibleTheme) => {
      const isEditing = Boolean(editingTheme);
      const nextThemes = sortThemesForDisplay([
        ...themes.filter((item) => item.id !== theme.id),
        theme,
      ]);

      setThemes(nextThemes);
      setShowCreator(false);
      setEditingTheme(null);

      try {
        const nextSettings = alignSettingsToThemes(settings, nextThemes);
        await persistSettings(
          nextSettings,
          isEditing
            ? t("themes.themeUpdated", { name: theme.name })
            : t("themes.themeCreated", { name: theme.name }),
          nextThemes,
        );
      } catch (err) {
        console.error(
          "[ProductionThemeSettingsPage] Failed to sync production settings after theme save:",
          err,
        );
        setSettings((current) => alignSettingsToThemes(current, nextThemes));
        setStatus({
          tone: "error",
          text: t("themes.themeSavedSyncFailed", "Theme saved, but failed to sync"),
        });
      }
    },
    [editingTheme, persistSettings, settings, themes, t],
  );

  const handleDeleteTheme = useCallback((theme: BibleTheme) => {
    setPendingDeleteTheme(theme);
  }, []);

  const confirmDeleteTheme = useCallback(async () => {
    const theme = pendingDeleteTheme;
    if (!theme) return;

    try {
      await deleteCustomTheme(theme.id);
      const nextThemes = themes.filter((item) => item.id !== theme.id);
      setThemes(nextThemes);
      const nextSettings = alignSettingsToThemes(settings, nextThemes);
      await persistSettings(
        nextSettings,
        t("themes.themeDeleted", { name: theme.name }),
        nextThemes,
      );
    } catch (err) {
      console.error("[ProductionThemeSettingsPage] Failed to delete custom theme:", err);
      setStatus({
        tone: "error",
        text: err instanceof Error ? err.message : t("themes.deleteFailed", "Failed to delete theme"),
      });
    } finally {
      setPendingDeleteTheme(null);
    }
  }, [pendingDeleteTheme, persistSettings, settings, themes, t]);

  /** Ask first, but only if the plan still has room for one more custom theme. */
  const handleDuplicateTheme = useCallback(
    async (theme: BibleTheme) => {
      if (!(await themeGate.guard())) return;
      setPendingDuplicateTheme(theme);
    },
    [themeGate],
  );

  const confirmDuplicateTheme = useCallback(async () => {
    const source = pendingDuplicateTheme;
    if (!source || duplicating) return;
    setDuplicating(true);
    try {
      // The plan may have filled up while the dialog was open.
      if (!(await themeGate.guard())) return;
      const now = new Date().toISOString();
      const copy: BibleTheme = {
        ...structuredClone(source),
        id: `custom-copy-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        name: t("themes.copyName", { name: source.name, defaultValue: `${source.name} (copy)` }),
        source: "custom",
        createdAt: now,
        updatedAt: now,
      };
      await saveCustomTheme(copy);
      const nextThemes = sortThemesForDisplay([...themes, copy]);
      setThemes(nextThemes);
      await persistSettings(
        alignSettingsToThemes(settings, nextThemes),
        t("themes.themeDuplicated", { name: copy.name, defaultValue: `Created ${copy.name}` }),
        nextThemes,
      );
    } catch (err) {
      console.error("[ProductionThemeSettingsPage] Failed to duplicate theme:", err);
      setStatus({
        tone: "error",
        text: err instanceof Error ? err.message : t("themes.duplicateFailed", "Failed to duplicate theme"),
      });
    } finally {
      setDuplicating(false);
      setPendingDuplicateTheme(null);
    }
  }, [duplicating, pendingDuplicateTheme, persistSettings, settings, themeGate, themes, t]);

  // ---------------------------------------------------------------------------
  // Import a theme (button, or a file dropped anywhere on the page)
  // ---------------------------------------------------------------------------

  const [importing, setImporting] = useState(false);
  const importBusyRef = useRef(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [importNotice, setImportNotice] = useState<ImportNotice | null>(null);

  const openInEditor = (theme: BibleTheme) => {
    setEditingTheme(theme);
    setShowCreator(true);
  };

  const importTheme = async <T,>(pick: ThemeFilePick<T>, toFile: (item: T) => File | Promise<File>) => {
    if (importBusyRef.current) return;
    const failedTitle = t("themes.importFailedTitle", "Couldn't import the theme");
    if (pick.status !== "ok") {
      setImportNotice({
        tone: "danger",
        title: failedTitle,
        text: pick.status === "too-many"
          ? t("themes.importOneAtATime", "Import one theme at a time.")
          : t("themes.importNotATheme", "This is not a theme file. Choose a .zip or .json theme exported from MakeChurchEazy."),
      });
      return;
    }
    importBusyRef.current = true;
    setImporting(true);
    try {
      if (!(await themeGate.guard())) return;
      const { theme, warnings } = await importThemeFile(await toFile(pick.item));
      // Saved before the editor opens, so closing the editor doesn't lose the theme.
      await saveCustomTheme(theme);
      const nextThemes = sortThemesForDisplay([...themes, theme]);
      setThemes(nextThemes);
      try {
        await persistSettings(
          alignSettingsToThemes(settings, nextThemes),
          t("themes.themeImported", { name: theme.name, defaultValue: `Imported ${theme.name}` }),
          nextThemes,
        );
      } catch (err) {
        console.error("[ProductionThemeSettingsPage] Failed to sync production settings after theme import:", err);
        setStatus({ tone: "error", text: t("themes.themeSavedSyncFailed", "Theme saved, but failed to sync") });
      }
      if (warnings.length > 0) {
        setImportNotice({
          tone: "warning",
          title: t("themes.importProblemTitle", "Theme imported, with a problem"),
          text: t("themes.importProblemText", { name: theme.name, defaultValue: `${theme.name} is in My Themes, but something is missing:` }),
          lines: warnings,
          theme,
        });
      } else {
        openInEditor(theme);
      }
    } catch (err) {
      console.error("[ProductionThemeSettingsPage] Failed to import theme:", err);
      setImportNotice({
        tone: "danger",
        title: failedTitle,
        text: err instanceof Error ? err.message : t("themes.importUnreadable", "This file could not be read."),
      });
    } finally {
      importBusyRef.current = false;
      setImporting(false);
    }
  };

  const importFiles = (files: File[]) => void importTheme(pickThemeFile(files, (file) => file.name), (file) => file);

  const closeImportNotice = () => {
    const theme = importNotice?.theme;
    setImportNotice(null);
    if (theme) openInEditor(theme);
  };

  const { dragging: draggingTheme, dropProps } = useFileDropZone({
    enabled: !loading && !showCreator,
    onFiles: importFiles,
    onPaths: (paths) => void importTheme(pickThemeFile(paths, (path) => path), themeFileFromPath),
  });

  const [howToOpen, setHowToOpen] = useState(loadHowToOpen);
  const toggleHowTo = () => {
    const open = !howToOpen;
    setHowToOpen(open);
    try {
      localStorage.setItem(HOWTO_COLLAPSED_KEY, open ? "false" : "true");
    } catch {
      // Only a convenience; ignore blocked storage.
    }
  };

  const startCustomising = async (theme: BibleTheme) => {
    if (lockedThemeIds.has(theme.id)) {
      themeGate.promptLocked(lockedThemeMessage(themeGate.themeLimit));
      return;
    }
    if (!(await themeGate.guard())) return;
    setEditingTheme({
      ...theme,
      id: `custom-${theme.id}-${Date.now().toString(36)}`,
      name: t("themes.myCopyName", { name: theme.name, defaultValue: `${theme.name} (my copy)` }),
      source: "custom",
    });
    setShowCreator(true);
  };

  // Long lists start short: 25 themes at once made the page very tall.
  const GRID_PREVIEW_COUNT = 8;
  const [showAllBuiltin, setShowAllBuiltin] = useState(false);
  const [showAllCustom, setShowAllCustom] = useState(false);

  /** One look of a theme (full screen or lower third), as the card shows it. */
  const renderThemePreview = (theme: BibleTheme, look: ThemeLook) => {
    const layout = themeLayoutFor(theme, look);
    const variant = look === "fullscreen" ? theme.variants?.fullscreen : theme.variants?.lowerThird;
    // Classic themes keep each look's colours and fonts in its variant.
    const view: BibleTheme = variant?.settings ? { ...theme, settings: variant.settings } : theme;
    return (
      <ThemePreviewSurface
        className="production-theme-card__preview"
        videoSrc={view.settings.backgroundVideo}
        posterSrc={view.settings.backgroundImage}
        style={{
          background: layout
            ? "linear-gradient(135deg, #273246 0%, #10151f 100%)"
            : themePreviewBackground(view),
          color: view.settings.fontColor,
          fontFamily: view.settings.fontFamily,
        }}
      >
        {layout ? (
          <ThemeLayoutPreview layout={layout} style={{ position: "absolute", inset: 0 }} />
        ) : (
          <>
            <div className="production-theme-card__preview-overlay" />
            <div className="production-theme-card__preview-copy">
              <span
                className="production-theme-card__preview-text"
                style={{
                  fontWeight: view.settings.fontWeight,
                  textTransform: view.settings.textTransform,
                  textShadow: view.settings.textShadow,
                }}
              >
                {t("themes.sampleScripture", "For God so loved the world...")}
              </span>
              <span
                className="production-theme-card__preview-ref"
                style={{
                  color: view.settings.refFontColor,
                  fontWeight: view.settings.refFontWeight,
                }}
              >
                {t("themes.sampleRef", "John 3:16")}
              </span>
            </div>
          </>
        )}
      </ThemePreviewSurface>
    );
  };

  const renderThemeCard = (theme: BibleTheme, fromLibrary = false) => {
    const look: ThemeLook = themeHasLook(theme, previewLook) ? previewLook : themeFormat(theme);
    const looks = themeCardLooks(theme, look);
    const inUse = THEME_TARGETS.filter((target) => isThemeInUse(theme, target));
    const planLocked = lockedThemeIds.has(theme.id);
    return (
      <article key={theme.id} className={`production-theme-card${planLocked ? " production-theme-card--locked" : ""}`}>
        {looks.length > 1 ? (
          <div className="production-theme-card__previews">
            {looks.map((each) => (
              <div key={each} className="production-theme-card__preview-slot">
                {renderThemePreview(theme, each)}
                <span className="production-theme-card__preview-label">
                  {each === "fullscreen" ? t("themes.fullscreen", "Full Screen") : t("themes.lowerThird", "Lower Third")}
                </span>
              </div>
            ))}
          </div>
        ) : (
          renderThemePreview(theme, looks[0] ?? look)
        )}

        <div className="production-theme-card__body">
          <div className="production-theme-card__head">
            <div className="production-theme-card__copy">
              <strong>{theme.name}</strong>
              <span>
                {knownText(theme.description?.trim() ?? "") ||
                  t("themes.customProductionTheme", "Bible & Worship Theme")}
              </span>
            </div>
            <span className="production-theme-card__type">
              {hasBothLooks(theme)
                ? t("themes.bothLooks", "Full Screen + Lower Third")
                : themeFormat(theme) === "lower-third"
                ? t("themes.lowerThird", "Lower Third")
                : t("themes.fullscreen", "Full Screen")}
            </span>
          </div>

          <div className="production-theme-card__meta">
            {inUse.map((target) => (
              <span key={target} className="production-theme-card__meta-pill production-theme-card__meta-pill--inuse">
                <Icon name="check" size={14} />{" "}
                {target === "bible"
                  ? t("themes.inUseBible", "Bible")
                  : target === "worship"
                  ? t("themes.inUseWorship", "Worship")
                  : t("themes.inUseNotes", "Notes")}
              </span>
            ))}
            {isThemeHiddenFromDock(dockOptOuts, theme.id) && (
              <span className="production-theme-card__meta-pill production-theme-card__meta-pill--hidden">
                <Icon name="visibility_off" size={14} />{" "}
                {t("themes.hiddenFromDock", "Hidden from Dock")}
              </span>
            )}
            {planLocked && (
              <span
                className="production-theme-card__meta-pill production-theme-card__meta-pill--locked"
                title={t("themes.upgradeToUnlock", "Upgrade your plan to unlock this theme")}
              >
                <Icon name="lock" size={14} />{" "}
                {t("themes.locked", "Locked")}
              </span>
            )}
            <span className="production-theme-card__meta-pill production-theme-card__meta-pill--muted">
              {theme.source === "custom"
                ? t("themes.sourceCustom", "Custom")
                : t("themes.sourceBuiltin", "Built-in")}
            </span>
          </div>

          {fromLibrary ? (
          <div className="production-theme-card__actions production-theme-card__actions--wrap">
            <button
              className="production-btn production-btn--primary"
              onClick={() => void changeLibrary(theme.id, true)}
              title={t("themes.addToMyThemesHint", "Add this theme to your themes and the Dock")}
            >
              <Icon name="add" size={16} />
              {t("themes.addToMyThemes", "Add to my themes")}
            </button>
          </div>
          ) : (
          <div className="production-theme-card__actions production-theme-card__actions--wrap">
            <button
              className="production-btn production-btn--ghost production-btn--icon"
              aria-label={isThemeHiddenFromDock(dockOptOuts, theme.id)
                ? t("themes.unhideFromDock", "Unhide")
                : t("themes.hideFromDock", "Hide from Dock")}
              onClick={() => void setHiddenFromDock(theme.id, !isThemeHiddenFromDock(dockOptOuts, theme.id))}
              title={
                isThemeHiddenFromDock(dockOptOuts, theme.id)
                  ? t("themes.unhideFromDockHint", "This theme is hidden from the Dock. Click to show it there again.")
                  : t("themes.hideFromDockHint", "Every theme shows in the Dock (Bible, Worship, Notes). Click to hide this one from the Dock.")
              }
            >
              <Icon name={isThemeHiddenFromDock(dockOptOuts, theme.id) ? "visibility" : "visibility_off"} size={16} />
            </button>
            {theme.source === "custom" ? (
              <>
                <button
                  className="production-btn production-btn--ghost"
                  onClick={() => {
                    setEditingTheme(theme);
                    setShowCreator(true);
                  }}
                  title={t("themes.edit", "Edit")}
                >
                  <Icon name="edit" size={16} />
                  {t("themes.edit", "Edit")}
                </button>
                <button
                  className="production-btn production-btn--ghost production-btn--icon"
                  aria-label={t("themes.duplicate", "Duplicate")}
                  onClick={() => void handleDuplicateTheme(theme)}
                  title={t("themes.duplicateHint", "Make a copy of this theme")}
                >
                  <Copy size={16} />
                </button>
                <button
                  className="production-btn production-btn--danger production-btn--icon"
                  aria-label={t("themes.delete", "Delete")}
                  onClick={() => handleDeleteTheme(theme)}
                  title={t("themes.delete", "Delete")}
                >
                  <Icon name="delete" size={16} />
                </button>
              </>
            ) : (
              <button
                className="production-btn production-btn--ghost"
                onClick={() => startCustomising(theme)}
                title={planLocked
                  ? t("themes.upgradeToUnlock", "Upgrade your plan to unlock this theme")
                  : t("themes.customizeHint", "Make your own copy of this theme to edit")}
              >
                <Icon name={planLocked ? "lock" : "tune"} size={16} />
                {planLocked ? t("themes.unlock", "Unlock") : t("themes.customize", "Customize")}
              </button>
            )}
            {libraryActive && theme.source !== "custom" && library?.added.includes(theme.id) && !NEW_USER_THEME_IDS.includes(theme.id) && (
              <button
                className="production-btn production-btn--ghost"
                onClick={() => void changeLibrary(theme.id, false)}
                title={t("themes.removeFromMyThemesHint", "Move this theme back to the Theme Library")}
              >
                <Icon name="remove_circle_outline" size={16} />
                {t("themes.removeFromMyThemes", "Remove")}
              </button>
            )}
          </div>
          )}
        </div>
      </article>
    );
  };

  if (loading) {
    return <LoadingScreen variant="page" label={t("themes.loading", "Loading themes...")} />;
  }

  return (
    <div className="app-page production-page" {...dropProps}>
      <div className="app-page__inner">
        <header className="app-page__header production-theme-header">
          <div className="app-page__header-copy">
            <h1 className="app-page__title">{t("themes.pageEyebrow", "Themes")}</h1>
            <p className="app-page__subtitle">
              {t(
                "themes.pageDescription",
                "Design how Bible verses, worship lyrics and notes look on screen. Every theme here appears in the Dock.",
              )}
            </p>
          </div>

          <div className="app-page__actions production-theme-actions">
            <WatchTutorialButton page="themes" size="tight" />
            <label className="production-theme-search">
              <Icon name="search" size={16} />
              <input
                type="search"
                className="production-input"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t("themes.searchPlaceholder", "Search themes…")}
                aria-label={t("themes.searchPlaceholder", "Search themes…")}
              />
            </label>

              <label className="production-theme-sort">
              <span>{t("themes.sortLabel", "Sort")}</span>
              <select
                className="production-input"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as ThemeSort)}
              >
                <option value="newest">{t("themes.sortNewest", "Just created")}</option>
                <option value="oldest">{t("themes.sortOldest", "Oldest first")}</option>
                <option value="name">{t("themes.sortName", "Name A–Z")}</option>
                <option value="in-use">{t("themes.sortInUse", "In use first")}</option>
              </select>
            </label>
            <button
              className="production-btn production-btn--primary"
              onClick={() => {
                void themeGate.guard().then((ok) => {
                  if (!ok) return;
                  setEditingTheme(null);
                  setShowCreator(true);
                });
              }}
              title={t("themes.createTheme", "+ Create Theme")}
            >
              <Icon name="add" size={16} />
              <span>{t("themes.createTheme", "+ Create Theme")}</span>
            </button>
          </div>
        </header>

        {status && (
          <div className={`production-status-banner production-status-banner--${status.tone}`}>
            <Icon
              name={status.tone === "success" ? "check_circle" : "error_outline"}
              size={16}
            />
            <span>{status.text}</span>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* Ready-made themes — every built-in, so people can go live without   */}
        {/* designing anything, then My Themes (their own and customised ones). */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        <section className="production-panel production-theme-import" aria-labelledby="theme-import-title">
          <div>
            <h2 id="theme-import-title" className="production-theme-howto__title">
              {t("themes.importTitle", "Import a theme")}
            </h2>
            <p className="production-theme-import__text">
              {t("themes.importText", "Drag a theme file (.zip or .json) anywhere onto this page, or choose one from your computer. It opens ready to edit.")}
            </p>
          </div>
          <input
            ref={importInputRef}
            type="file"
            accept={THEME_FILE_ACCEPT}
            hidden
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = ""; // so the same file can be chosen again
              if (files.length > 0) importFiles(files);
            }}
          />
          <button
            type="button"
            className="production-btn production-btn--ghost"
            disabled={importing}
            onClick={() => importInputRef.current?.click()}
          >
            <Icon name="upload_file" size={16} />
            {importing ? t("themes.importing", "Importing…") : t("themes.importChooseFile", "Choose file")}
          </button>
        </section>

        {/* How a theme gets from this page to the Dock. */}
        <section className="production-panel production-theme-howto" aria-labelledby="theme-howto-title">
          <h2 id="theme-howto-title" className="production-theme-howto__title">
            <button
              type="button"
              className="production-theme-howto__toggle"
              aria-expanded={howToOpen}
              aria-controls="theme-howto-steps"
              onClick={toggleHowTo}
            >
              {t("themes.howToTitle", "How themes reach the Dock")}
              <Icon name={howToOpen ? "expand_less" : "expand_more"} size={16} />
            </button>
          </h2>
          <ol id="theme-howto-steps" className="production-theme-howto__steps" hidden={!howToOpen}>
            <li className="production-theme-howto__step">
              <span className="production-theme-howto__num" aria-hidden="true">1</span>
              <span>
                <strong>{t("themes.howToStep1Title", "Make or add a theme")}</strong>
                {t("themes.howToStep1Text", "Create one, customise a ready-made theme, or add one to My Themes.")}
              </span>
            </li>
            <li className="production-theme-howto__step">
              <span className="production-theme-howto__num" aria-hidden="true">2</span>
              <span>
                <strong>{t("themes.howToStep2Title", "It shows up in the Dock")}</strong>
                {t("themes.howToStep2Text", "Every theme here is in the theme menu of the Dock's Bible, Worship and Notes tabs. Use the eye button to hide one you don't need.")}
              </span>
            </li>
            <li className="production-theme-howto__step">
              <span className="production-theme-howto__num" aria-hidden="true">3</span>
              <span>
                <strong>{t("themes.howToStep3Title", "Pick it while you present")}</strong>
                {t("themes.howToStep3Text", "Choose a theme in the Dock to use it on screen. A ✓ Bible, Worship or Notes tag on a theme here shows which tab is using it now.")}
              </span>
            </li>
          </ol>
        </section>

        <section className="production-panel">
          <div className="production-card-head">
            <div>
              <h2>{t("themes.myThemesTitle", "My Themes")}</h2>
              <p>
                {t(
                  "themes.myThemesDescription",
                  "Themes you created or customised. Edit them any time.",
                )}
              </p>
            </div>
            <span className="production-count-pill">
              {t("themes.customCount", {
                count: customThemes.length,
                defaultValue: `${customThemes.length} Themes`,
              })}
            </span>
          </div>

          {customThemes.length > 0 && visibleCustomThemes.length === 0 ? (
            <div className="production-empty">
              <Icon name="search_off" size={18} />
              <div>
                <strong>{t("themes.noSearchMatches", "No themes match your search")}</strong>
              </div>
            </div>
          ) : customThemes.length === 0 ? (
            <div className="production-empty">
              <Icon name="palette" size={18} />
              <div>
                <strong>{t("themes.startFromReadyMade", "Start from one of the ready-made themes")}</strong>
                <p>
                  {t(
                    "themes.startFromReadyMadeHint",
                    "Click Customise on any ready-made theme below to make your own copy, or + Create Theme to start from scratch.",
                  )}
                </p>
              </div>
            </div>
          ) : (
            <>
            <div className="production-theme-card-grid production-theme-card-grid--pairs">
              {(showAllCustom ? visibleCustomThemes : visibleCustomThemes.slice(0, GRID_PREVIEW_COUNT)).map((theme) => renderThemeCard(theme))}
            </div>
              {visibleCustomThemes.length > GRID_PREVIEW_COUNT && (
                <button
                  type="button"
                  className="production-btn production-btn--ghost production-theme-more"
                  onClick={() => setShowAllCustom((open) => !open)}
                >
                  <Icon name={showAllCustom ? "expand_less" : "expand_more"} size={16} />
                  {showAllCustom
                    ? t("themes.showFewer", "Show fewer")
                    : t("themes.showAllThemes", { count: visibleCustomThemes.length, defaultValue: `Show all ${visibleCustomThemes.length}` })}
                </button>
              )}
            </>
          )}
        </section>

        <section className="production-panel">
          <div className="production-card-head">
            <div>
              <h2>{t("themes.readyMadeTitle", "Ready-made themes")}</h2>
              <p>
                {libraryActive
                  ? t("themes.readyMadeLibraryDescription", "These themes show in the Dock (Bible, Worship, Notes). Open the Theme Library below to add more, Hide from Dock on any you don't want there, or Customize to make your own copy.")
                  : t("themes.readyMadeDescription", "Every theme here shows in the Dock (Bible, Worship, Notes). Click Hide from Dock on any you don't want there, or Customize to make your own copy.")}
              </p>
            </div>
            <span className="production-count-pill">
              {t("themes.customCount", {
                count: visibleBuiltinThemes.length,
                defaultValue: `${visibleBuiltinThemes.length} Themes`,
              })}
            </span>
          </div>

          <div className="production-filter-chips" role="group" aria-label={t("themes.previewLookLabel", "Preview look")}>
            {(["lower-third", "fullscreen"] as const).map((key) => (
              <button
                key={key}
                type="button"
                className={`production-filter-chip${previewLook === key ? " production-filter-chip--active" : ""}`}
                aria-pressed={previewLook === key}
                onClick={() => setPreviewLook(key)}
              >
                {key === "lower-third"
                  ? t("themes.previewLowerThird", "Preview lower third")
                  : t("themes.previewFullscreen", "Preview full screen")}
              </button>
            ))}
          </div>

          {visibleBuiltinThemes.length === 0 ? (
            <div className="production-empty">
              <Icon name="search_off" size={18} />
              <div>
                <strong>{t("themes.noSearchMatches", "No themes match your search")}</strong>
              </div>
            </div>
          ) : (
            <>
            <div className="production-theme-card-grid production-theme-card-grid--pairs">
              {(showAllBuiltin ? visibleBuiltinThemes : visibleBuiltinThemes.slice(0, GRID_PREVIEW_COUNT)).map((theme) => renderThemeCard(theme))}
            </div>
              {visibleBuiltinThemes.length > GRID_PREVIEW_COUNT && (
                <button
                  type="button"
                  className="production-btn production-btn--ghost production-theme-more"
                  onClick={() => setShowAllBuiltin((open) => !open)}
                >
                  <Icon name={showAllBuiltin ? "expand_less" : "expand_more"} size={16} />
                  {showAllBuiltin
                    ? t("themes.showFewer", "Show fewer")
                    : t("themes.showAllThemes", { count: visibleBuiltinThemes.length, defaultValue: `Show all ${visibleBuiltinThemes.length}` })}
                </button>
              )}
            </>
          )}
        </section>

        {libraryActive && (
          <section className="production-panel">
            <div className="production-card-head">
              <div>
                <h2>{t("themes.libraryTitle", "Theme Library")}</h2>
                <p>
                  {t(
                    "themes.libraryDescription",
                    "More ready-made themes. Add one and it shows here and in the Dock (Bible, Worship, Notes).",
                  )}
                </p>
              </div>
              <button
                type="button"
                className="production-btn production-btn--ghost"
                aria-expanded={showLibrary}
                onClick={() => setShowLibrary((open) => !open)}
              >
                <Icon name={showLibrary ? "expand_less" : "expand_more"} size={16} />
                {showLibrary
                  ? t("themes.hideLibrary", "Hide library")
                  : t("themes.browseLibrary", { count: libraryThemes.length, defaultValue: `Browse ${libraryThemes.length} more themes` })}
              </button>
            </div>

            {showLibrary &&
              (libraryThemes.length === 0 ? (
                <div className="production-empty">
                  <Icon name="search_off" size={18} />
                  <div>
                    <strong>{t("themes.libraryEmpty", "No more themes to add")}</strong>
                  </div>
                </div>
              ) : (
                <div className="production-theme-card-grid production-theme-card-grid--pairs">
                  {libraryThemes.map((theme) => renderThemeCard(theme, true))}
                </div>
              ))}
          </section>
        )}

        {draggingTheme && (
          <div className="production-theme-drop" role="status">
            <div className="production-theme-drop__message">
              <Icon name="upload_file" size={24} />
              {t("themes.importDrop", "Drop the theme to import it")}
            </div>
          </div>
        )}

        {/* ── Modals ── */}
        <ModalDialog
          open={importNotice !== null}
          tone={importNotice?.tone}
          icon={<Icon name="warning" size={26} />}
          title={importNotice?.title ?? ""}
          onClose={closeImportNotice}
          extra={importNotice?.lines?.length ? (
            <ul className="production-theme-import__problems">
              {importNotice.lines.map((line) => <li key={line}>{line}</li>)}
            </ul>
          ) : undefined}
          actions={[{
            label: importNotice?.theme ? t("themes.importOpenEditor", "Open editor") : t("themes.importOk", "OK"),
            variant: "primary",
            autoFocus: true,
            onClick: closeImportNotice,
          }]}
        >
          {importNotice?.text}
        </ModalDialog>

        {themeGate.modal}
        {showCreator && (
          <ThemeCreatorModal
            editTheme={editingTheme}
            onClose={() => {
              setShowCreator(false);
              setEditingTheme(null);
            }}
            onSaved={(theme) => void handleThemeSaved(theme)}
          />
        )}

        <ModalDialog
          open={pendingDuplicateTheme !== null}
          tone="brand"
          icon={<Copy size={26} />}
          title={t("themes.duplicateThemeTitle", "Duplicate theme?")}
          onClose={() => {
            if (!duplicating) setPendingDuplicateTheme(null);
          }}
          actions={[
            {
              label: t("themes.cancel", "Cancel"),
              variant: "ghost",
              disabled: duplicating,
              onClick: () => setPendingDuplicateTheme(null),
            },
            {
              label: t("themes.duplicate", "Duplicate"),
              variant: "primary",
              autoFocus: true,
              disabled: duplicating,
              onClick: () => void confirmDuplicateTheme(),
            },
          ]}
          hint={t("themes.duplicateThemeHint", "The copy counts toward your plan's custom theme limit.")}
        >
          {t("themes.duplicateThemeConfirm", {
            name: pendingDuplicateTheme?.name ?? "",
            defaultValue: `Make a copy of ${pendingDuplicateTheme?.name ?? ""}? You can edit the copy without changing the original.`,
          })}
        </ModalDialog>

        {pendingDeleteTheme && (
          <div
            className="production-confirm-overlay"
            onClick={() => setPendingDeleteTheme(null)}
          >
            <div className="production-confirm-modal" onClick={(e) => e.stopPropagation()}>
              <div className="production-confirm-header">
                <Icon name="warning" size={20} style={{ color: "#ff5050" }} />
                <h3>{t("themes.deleteThemeTitle", "Delete Theme")}</h3>
              </div>
              <p className="production-confirm-text">
                {t("themes.deleteThemeConfirm", "Are you sure you want to delete")}{" "}
                <strong>{pendingDeleteTheme.name}</strong>?{" "}
                {t(
                  "themes.deleteThemeCannotUndo",
                  "This action cannot be undone.",
                )}
              </p>
              <div className="production-confirm-actions">
                <button
                  className="production-btn production-btn--ghost"
                  onClick={() => setPendingDeleteTheme(null)}
                  title={t("themes.cancel", "Cancel")}
                >
                  {t("themes.cancel", "Cancel")}
                </button>
                <button
                  className="production-btn production-btn--danger"
                  onClick={() => void confirmDeleteTheme()}
                  title={t("themes.delete", "Delete")}
                >
                  <Icon name="delete" size={16} />
                  {t("themes.delete", "Delete")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
