/**
 * BroadcastGraphicsPage.tsx — the graphics a church shows over its livestream: speaker names,
 * giving details, welcome messages, announcements, countdowns and tickers.
 *
 * Three tabs: the Template Library (ready-made designs), My Graphics (customised ones) and Tickers.
 * Anything added to the Dock can be sent live from there, with OBS or vMix.
 */
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import ActionMenu, { type ActionMenuItem } from "../components/ActionMenu";
import LazyPreviewFrame from "../components/LazyPreviewFrame";
import ModalDialog from "../components/ModalDialog";
import PlanLimitModal from "../components/PlanLimitModal";
import WatchTutorialButton from "../components/WatchTutorialButton";
import {
  AlertTriangle, Check, Copy, Edit2, Eye, HelpCircle, MoreVertical, Plus, RefreshCw, Sliders, Trash2, X,
} from "../components/icons/NativeIcons";
import { TICKER_THEMES as DOCK_TICKER_THEMES, type TickerThemeConfig } from "../components/modules/tickerThemes";
import { useAuth } from "../contexts/AuthContext";
import { defaultTickerThemes, type TickerTheme } from "../data/tickerThemes";
import {
  buildDockTickerPreviewHtml, buildThemePreviewHtml, buildTickerPreviewHtml, obsPreviewSandbox, stillPreviewHtml, type BroadcastTheme,
} from "../lowerthirds/broadcastPreviewHtml";
import { applyChurchDefaults, type ChurchThemeLike } from "../lowerthirds/churchDefaults";
import { firstWithinPlan, graphicsWithinPlan } from "../lowerthirds/dockPlanSlots";
import { isNewGraphic } from "../lowerthirds/graphicCategory";
import { KINETIC_LOWER_THIRD_THEMES } from "../lowerthirds/kineticThemes";
import {
  BROADCAST_GRAPHICS_CATALOG_UPDATED_EVENT, describeGraphicTiers, getBroadcastGraphicsCatalog, getGraphicAvailability,
  getPackageThemes, getPackageTickers, isGraphicInLibrary, refreshBroadcastGraphicsCatalog, startBroadcastGraphicsCatalog,
  type BroadcastGraphicsCatalog, type GraphicAvailability,
} from "../services/broadcastGraphicsCatalog";
import {
  BROADCAST_GRAPHICS_UPDATED_EVENT, deleteBroadcastGraphic, duplicateBroadcastGraphic, getSavedGraphicsLoadState,
  hydrateSavedBroadcastGraphics, loadSavedBroadcastGraphics, offloadSavedGraphicImages, saveBroadcastGraphic,
  syncSavedGraphicsToDock, toggleGraphicObsAvailability, updateBroadcastGraphic, whenSavedGraphicsWritten,
  type SavedBroadcastGraphic,
} from "../services/broadcastGraphicsStorage";
import { checkEntitlementSync } from "../services/entitlementClient";
import {
  FAVORITE_THEMES_UPDATED_EVENT, getObsFavorites, getTickerFavorites, getWorshipLTFavorites, hydrateFavoriteThemes,
  isWorshipLTFavorite, setObsFavorite, setTickerFavorite, toggleWorshipLTFavorite,
} from "../services/favoriteThemes";
import { getEffectivePlan } from "../services/licenseService";
import { getMinistryData, getMinistryHistory, refreshMinistry } from "../services/ministryStore";
import {
  fetchRemoteProductionThemes, getCachedRemoteProductionThemes, REMOTE_PRODUCTION_THEMES_UPDATED_EVENT, remoteThemeToLowerThird,
  remoteThemeToPermanentTickerTheme, remoteThemeToTickerConfig, type RemoteProductionTheme,
} from "../services/remoteProductionThemes";
import { openDashboardSubscriptionPlans } from "../services/subscriptionNavigation";
import { trackGraphicUsage } from "../services/tracking";
import GraphicCard, { type DockState } from "./broadcastGraphics/GraphicCard";
import { CreateGraphicDialog, GraphicPreviewDialog, HowItWorksDialog, TickerPreviewDialog } from "./broadcastGraphics/GraphicDialogs";
import GraphicEditorDialog, { type GraphicDraft } from "./broadcastGraphics/GraphicEditorDialog";
import {
  arrangeTemplates, CATEGORY_TABS, categoryLabel, getTemplateCategory, type CategoryFilter, type LibrarySort, type SavedSort,
} from "./broadcastGraphics/graphicLibrary";
import "./BroadcastGraphicsPage.css";

type MainTab = "library" | "my-graphics" | "tickers";
const TABS: { id: MainTab; label: string }[] = [
  { id: "library", get label() { return i18n.t("ui.templateLibrary"); } },
  { id: "my-graphics", get label() { return i18n.t("ui.myGraphics"); } },
  { id: "tickers", get label() { return i18n.t("ui.tickers"); } },
];

interface DockTickerPreview {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  source: "dock" | "permanent" | "remote";
  dockTheme?: TickerThemeConfig;
  permanentTheme?: TickerTheme;
}

interface Toast {
  message: string;
  type: "success" | "error";
  undo?: () => void;
}

interface UpgradePrompt {
  title: string;
  message: string;
  reason: string;
  requiredPlan: string;
  benefit?: string;
}

const SAMPLE_TICKER_LINES = () => [
  i18n.t("ui.welcomeToChurchWeReGladYou"),
  i18n.t("ui.sundayService1000Am"),
  i18n.t("ui.followUsOnlineMakechurcheazy"),
];

function tickerHtml(ticker: DockTickerPreview): string {
  if (ticker.source !== "permanent" && ticker.dockTheme) return buildDockTickerPreviewHtml(ticker.dockTheme, SAMPLE_TICKER_LINES());
  return ticker.permanentTheme ? buildTickerPreviewHtml(ticker.permanentTheme) : "";
}

const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);
const TICKER_KEYS = { feature: "tickerThemes", get noun() { return i18n.t("ui.nounTickers"); } } as const;
const GRAPHIC_KEYS = { feature: "lowerThirds", get noun() { return i18n.t("ui.nounGraphics"); } } as const;

export default function BroadcastGraphicsPage() {
  const { t: tr } = useTranslation();
  const [activeTab, setActiveTab] = useState<MainTab>("library");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [librarySort, setLibrarySort] = useState<LibrarySort>("mixed");
  const [savedSort, setSavedSort] = useState<SavedSort>("recent");
  // New mix each time the page opens; stable while it stays open.
  const [mixSeed] = useState(() => Math.floor(Math.random() * 2 ** 31));

  const [showHow, setShowHow] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SavedBroadcastGraphic | null>(null);
  const [previewing, setPreviewing] = useState<{ theme: BroadcastTheme; saved?: SavedBroadcastGraphic } | null>(null);
  const [previewTicker, setPreviewTicker] = useState<DockTickerPreview | null>(null);
  const [editing, setEditing] = useState<GraphicDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [upgradePrompt, setUpgradePrompt] = useState<UpgradePrompt | null>(null);

  // ── Messages ──
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef(0);
  const showToast = useCallback((message: string, type: Toast["type"] = "success", undo?: () => void) => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, type, undo });
    toastTimer.current = window.setTimeout(() => setToast(null), type === "error" || undo ? 8000 : 4000);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // ── Data ──
  const [remoteProductionThemes, setRemoteProductionThemes] = useState<RemoteProductionTheme[]>(() => getCachedRemoteProductionThemes());
  const [savedGraphics, setSavedGraphics] = useState<SavedBroadcastGraphic[]>(() => loadSavedBroadcastGraphics());
  const [loadState, setLoadState] = useState(getSavedGraphicsLoadState);
  const [dockFavorites, setDockFavorites] = useState<string[]>(readDockFavorites);
  const [tickerFavorites, setTickerFavorites] = useState<Set<string>>(() => getTickerFavorites());

  const reloadData = useCallback(() => {
    setSavedGraphics([...loadSavedBroadcastGraphics()]);
    setLoadState(getSavedGraphicsLoadState());
    setDockFavorites(readDockFavorites());
    setTickerFavorites(getTickerFavorites());
  }, []);

  const loadSaved = useCallback(() => {
    setLoadState("loading");
    // Pictures stored inside saved graphics fill browser storage; they move to files once.
    void hydrateSavedBroadcastGraphics()
      .then(() => offloadSavedGraphicImages())
      .catch(() => undefined)
      .then(reloadData);
  }, [reloadData]);

  useEffect(() => {
    void hydrateFavoriteThemes().then(reloadData);
    loadSaved();
    void syncSavedGraphicsToDock();
    const events = [FAVORITE_THEMES_UPDATED_EVENT, BROADCAST_GRAPHICS_UPDATED_EVENT, "storage"];
    for (const name of events) window.addEventListener(name, reloadData);
    return () => { for (const name of events) window.removeEventListener(name, reloadData); };
  }, [loadSaved, reloadData]);

  useEffect(() => {
    const syncRemote = () => setRemoteProductionThemes(getCachedRemoteProductionThemes());
    void fetchRemoteProductionThemes().then(setRemoteProductionThemes);
    window.addEventListener(REMOTE_PRODUCTION_THEMES_UPDATED_EVENT, syncRemote);
    return () => window.removeEventListener(REMOTE_PRODUCTION_THEMES_UPDATED_EVENT, syncRemote);
  }, []);

  // Admin catalog: what is listed, paused, or limited to a plan (kept for offline use).
  const [graphicsCatalog, setGraphicsCatalog] = useState<BroadcastGraphicsCatalog | null>(() => getBroadcastGraphicsCatalog());
  useEffect(() => {
    startBroadcastGraphicsCatalog();
    const sync = () => setGraphicsCatalog(getBroadcastGraphicsCatalog());
    void refreshBroadcastGraphicsCatalog().then(sync);
    window.addEventListener(BROADCAST_GRAPHICS_CATALOG_UPDATED_EVENT, sync);
    return () => window.removeEventListener(BROADCAST_GRAPHICS_CATALOG_UPDATED_EVENT, sync);
  }, []);
  const catalogAvailabilityOf = useCallback(
    (themeId: string): GraphicAvailability => getGraphicAvailability(themeId, graphicsCatalog),
    [graphicsCatalog],
  );

  // Combine built-in templates
  const allTemplates: BroadcastTheme[] = useMemo(() => {
    const remoteLowerThirds = remoteProductionThemes
      .map(remoteThemeToLowerThird)
      .filter((t): t is NonNullable<typeof t> => t !== null) as unknown as BroadcastTheme[];

    const kineticThemes = KINETIC_LOWER_THIRD_THEMES as unknown as BroadcastTheme[];
    // Graphics published from Admin → Broadcast Graphics (no app update needed).
    const packageThemes = getPackageThemes(graphicsCatalog) as unknown as BroadcastTheme[];
    const map = new Map<string, BroadcastTheme>();
    for (const theme of kineticThemes) map.set(theme.id, theme);
    for (const theme of remoteLowerThirds) map.set(theme.id, theme);
    for (const theme of packageThemes) map.set(theme.id, theme);
    return [...map.values()].filter(
      (theme) =>
        theme.id !== "lt-sub-05-sub-7" &&
        theme.id !== "lt-sub-02-sub-2" &&
        theme.id !== "lt-ch-text-give" &&
        getGraphicAvailability(theme.id, graphicsCatalog).visible,
    );
  }, [remoteProductionThemes, graphicsCatalog]);
  const templateById = useMemo(() => new Map(allTemplates.map((t) => [t.id, t])), [allTemplates]);
  // What the library offers. Saved graphics still find a design the library no longer lists in templateById.
  const libraryTemplates = useMemo(() => allTemplates.filter((t) => isGraphicInLibrary(t.id, dockFavorites)), [allTemplates, dockFavorites]);

  // Combine tickers
  const allTickers: DockTickerPreview[] = useMemo(() => {
    const dockTickers: DockTickerPreview[] = DOCK_TICKER_THEMES.map((dt) => ({
      id: dt.id,
      name: dt.name,
      description: dt.description,
      accentColor: dt.defaultColors.accent,
      source: "dock" as const,
      dockTheme: dt,
    }));
    const permanentTickers: DockTickerPreview[] = defaultTickerThemes.map((pt) => ({
      id: pt.id,
      name: pt.name,
      description: pt.description,
      accentColor: pt.accentColor,
      source: "permanent" as const,
      permanentTheme: pt,
    }));
    const remoteTickers: DockTickerPreview[] = [];
    for (const remoteTheme of remoteProductionThemes) {
      const permanentTheme = remoteThemeToPermanentTickerTheme(remoteTheme);
      if (permanentTheme) {
        remoteTickers.push({
          id: permanentTheme.id,
          name: permanentTheme.name,
          description: permanentTheme.description,
          accentColor: permanentTheme.accentColor,
          source: "remote" as const,
          permanentTheme,
        });
        continue;
      }
      const theme = remoteThemeToTickerConfig(remoteTheme);
      if (!theme) continue;
      remoteTickers.push({
        id: theme.id,
        name: theme.name,
        description: theme.description,
        accentColor: theme.defaultColors.accent,
        source: "remote" as const,
        dockTheme: theme,
      });
    }
    // Tickers uploaded in Admin → Broadcast Graphics → Tickers (no app update needed).
    const packageTickers: DockTickerPreview[] = getPackageTickers(graphicsCatalog).map((pt) => ({
      id: pt.id,
      name: pt.name,
      description: pt.description,
      accentColor: pt.accentColor,
      source: "permanent" as const,
      permanentTheme: pt,
    }));
    const map = new Map<string, DockTickerPreview>();
    for (const t of [...packageTickers, ...dockTickers, ...permanentTickers, ...remoteTickers]) {
      map.set(t.id, t);
    }
    // Tickers the admin made unavailable are not listed.
    return [...map.values()].filter((t) => catalogAvailabilityOf(t.id).visible);
  }, [catalogAvailabilityOf, graphicsCatalog, remoteProductionThemes]);

  // ── Plan: how many graphics and tickers a church may keep ──
  // Paused, unavailable and other-plan graphics don't count: the Dock can't show them. The same
  // rule (dockPlanSlots) decides here and in the Dock which ones fit after a move to a lower plan.
  const { user: authUser } = useAuth();
  const effectivePlan = authUser ? getEffectivePlan(authUser) : "free";
  const isOpen = useCallback((id: string) => templateById.has(id) && catalogAvailabilityOf(id).usable, [catalogAvailabilityOf, templateById]);
  const countedSaved = useMemo(() => savedGraphics.filter((g) => isOpen(g.templateId)), [isOpen, savedGraphics]);
  const countedFavorites = useMemo(() => dockFavorites.filter(isOpen), [dockFavorites, isOpen]);
  const savedInDock = useMemo(() => countedSaved.filter((g) => g.isAddedToObs), [countedSaved]);
  const graphicsUsed = countedFavorites.length + countedSaved.length;
  const graphicsLimit = checkEntitlementSync("lowerThirds", effectivePlan, graphicsUsed);
  const kept = useMemo(
    () => graphicsWithinPlan({
      savedInDock: savedInDock.map((g) => g.id),
      templatesInDock: countedFavorites,
      savedOnly: countedSaved.filter((g) => !g.isAddedToObs).map((g) => g.id),
    }, graphicsLimit.limit),
    [countedFavorites, countedSaved, graphicsLimit.limit, savedInDock],
  );
  const dockHasRoom = graphicsLimit.limit < 0 || savedInDock.length + countedFavorites.length < graphicsLimit.limit;
  const planFull = !graphicsLimit.allowed;

  const tickersFeature = checkEntitlementSync("tickers", effectivePlan);
  const tickerIds = useMemo(() => new Set(allTickers.map((t) => t.id)), [allTickers]);
  const countedTickers = useMemo(
    () => [...tickerFavorites].filter((id) => tickerIds.has(id) && catalogAvailabilityOf(id).usable),
    [catalogAvailabilityOf, tickerFavorites, tickerIds],
  );
  const tickersLimit = checkEntitlementSync("tickerThemes", effectivePlan, countedTickers.length);
  const keptTickers = useMemo(
    () => new Set(tickersFeature.allowed ? firstWithinPlan(countedTickers, tickersLimit.limit) : []),
    [countedTickers, tickersFeature.allowed, tickersLimit.limit],
  );

  /** A design that would need another place on the plan. */
  const isClosed = useCallback(
    (templateId: string) => !catalogAvailabilityOf(templateId).usable || (planFull && !kept.templates.has(templateId)),
    [catalogAvailabilityOf, kept, planFull],
  );

  const promptUpgrade = useCallback((kind: "graphic" | "ticker") => {
    const { feature, noun } = kind === "ticker" ? TICKER_KEYS : GRAPHIC_KEYS;
    const result = kind === "ticker" ? tickersLimit : graphicsLimit;
    const excluded = result.limit === 0 || (kind === "ticker" && !tickersFeature.allowed);
    const requiredPlan = (excluded && kind === "ticker" && tickersFeature.requiredPlan) || result.requiredPlan || "basic";
    const next = checkEntitlementSync(feature, requiredPlan, 0).limit;
    setUpgradePrompt({
      title: excluded ? tr("ui.upgradeToUse", { noun }) : kind === "ticker" ? tr("ui.tickerLimitReached") : tr("ui.broadcastGraphicsLimitReached"),
      message: excluded
        ? tr("ui.yourPlanDoesnTIncludeUpgradeTo", { noun })
        : tr("ui.yourPlanIncludesAndYouHaveRemove", { limit: result.limit, noun, value: result.current ?? result.limit }),
      reason: `${feature}_limit`,
      requiredPlan,
      benefit: next < 0 || next === Infinity ? i18n.t("ui.unlimited2", { noun }) : next > 0 ? `${next} ${noun}` : undefined,
    });
  }, [graphicsLimit, tickersFeature, tickersLimit]);

  /** True when the design itself can be used; otherwise says why not. */
  const ensureUsable = useCallback((themeId: string, kind: "graphic" | "ticker"): boolean => {
    const noun = kind === "ticker" ? i18n.t("ui.nounTicker") : i18n.t("ui.nounGraphic");
    const availability = catalogAvailabilityOf(themeId);
    if (availability.usable) return true;
    if (availability.reason === "locked" && availability.tiers.paid) {
      setUpgradePrompt({
        title: tr("ui.upgradeToUseThis", { noun }),
        message: tr("ui.thisIsForUpgradeToUseIt", { noun, value: describeGraphicTiers(availability.tiers).toLowerCase() }),
        reason: `${kind}_tier`,
        requiredPlan: "basic",
      });
    } else {
      showToast(availability.reason === "paused" ? tr("ui.thisIsPausedForNowPleasePick", { noun }) : tr("ui.thisIsnTAvailableOnYourAccount", { noun }), "error");
    }
    return false;
  }, [catalogAvailabilityOf, showToast]);

  const badgeFor = useCallback((templateId: string): { text: string; title: string } | null => {
    const availability = catalogAvailabilityOf(templateId);
    if (availability.reason === "paused") return { text: i18n.t("ui.paused"), title: tr("ui.pausedByMakechurcheazyForNow") };
    if (!availability.usable) return { text: i18n.t("ui.locked"), title: tr("ui.for", { value: describeGraphicTiers(availability.tiers).toLowerCase() }) };
    if (!isClosed(templateId)) return null;
    return { text: i18n.t("ui.locked"), title: graphicsLimit.limit === 0 ? tr("ui.upgradeToUse", { noun: tr("ui.nounGraphics") }) : tr("ui.yourPlanIsFullRemoveAGraphic") };
  }, [catalogAvailabilityOf, graphicsLimit.limit, isClosed]);

  // ── Lists ──
  const filteredTemplates = useMemo(
    () => arrangeTemplates(libraryTemplates, { category: selectedCategory, query: searchQuery, sort: librarySort, seed: mixSeed, closed: isClosed }),
    [libraryTemplates, isClosed, librarySort, mixSeed, searchQuery, selectedCategory],
  );

  const filteredSaved = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const editedAt = (g: SavedBroadcastGraphic) => Date.parse(g.updatedAt || g.createdAt) || 0;
    return savedGraphics
      .filter((g) => selectedCategory === "all" || g.category === selectedCategory)
      .filter((g) => !q || g.name.toLowerCase().includes(q) || Object.values(g.variables).some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (savedSort === "name-asc") return a.name.localeCompare(b.name);
        if (savedSort === "name-desc") return b.name.localeCompare(a.name);
        return savedSort === "stale" ? editedAt(a) - editedAt(b) : editedAt(b) - editedAt(a);
      });
  }, [savedGraphics, savedSort, searchQuery, selectedCategory]);

  const filteredTickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTickers.filter((t) => !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));
  }, [allTickers, searchQuery]);

  // "All" plus only the categories that have something in them on this tab.
  const categories = useMemo(() => {
    const used = new Set<string>(activeTab === "my-graphics" ? savedGraphics.map((g) => g.category) : libraryTemplates.map(getTemplateCategory));
    return CATEGORY_TABS.filter((c) => c.key === "all" || used.has(c.key));
  }, [activeTab, libraryTemplates, savedGraphics]);
  useEffect(() => {
    if (!categories.some((c) => c.key === selectedCategory)) setSelectedCategory("all");
  }, [categories, selectedCategory]);

  const clearFilters = useCallback(() => { setSearchQuery(""); setSelectedCategory("all"); }, []);
  const openTab = useCallback((tab: MainTab) => { setActiveTab(tab); clearFilters(); }, [clearFilters]);

  // ── Dock ──
  /** Tells the person when a change to the list did not reach the disk. */
  const watchWrite = useCallback(() => {
    whenSavedGraphicsWritten().catch((err) => showToast(messageOf(err, i18n.t("ui.couldnTSaveToThisComputer")), "error"));
  }, [showToast]);

  const removedMessage = (name: string, wasLast: boolean, shownInstead: string) =>
    wasLast ? i18n.t("ui.removedWithNothingAddedTheDockShows", { name, shownInstead }) : i18n.t("ui.removedFromTheDock", { name });

  /** Each returns whether the change happened, so a preview only closes when it did. */
  const toggleTemplate = useCallback((templateId: string): boolean => {
    const name = templateById.get(templateId)?.name ?? i18n.t("ui.graphic");
    if (dockFavorites.includes(templateId)) {
      setObsFavorite(templateId, false);
      if (isWorshipLTFavorite(templateId)) toggleWorshipLTFavorite(templateId);
      reloadData();
      showToast(removedMessage(name, savedInDock.length + countedFavorites.length === 1, "starter graphics"), "success", () => {
        setObsFavorite(templateId, true);
        reloadData();
        setToast(null);
      });
      return true;
    }
    if (!ensureUsable(templateId, "graphic")) return false;
    if (planFull) { promptUpgrade("graphic"); return false; }
    setObsFavorite(templateId, true);
    reloadData();
    trackGraphicUsage("added_to_obs", templateId, name);
    showToast(tr("ui.addedToTheDock", { name }));
    return true;
  }, [countedFavorites, dockFavorites, ensureUsable, planFull, promptUpgrade, reloadData, savedInDock, showToast, templateById]);

  const toggleSaved = useCallback((graphic: SavedBroadcastGraphic): boolean => {
    if (!graphic.isAddedToObs) {
      if (!ensureUsable(graphic.templateId, "graphic")) return false;
      if (!dockHasRoom) { promptUpgrade("graphic"); return false; }
    }
    const flip = () => {
      try {
        toggleGraphicObsAvailability(graphic.id);
      } catch (err) {
        showToast(messageOf(err, i18n.t("ui.couldnTChangeThatGraphic")), "error");
        return false;
      }
      reloadData();
      return true;
    };
    if (!flip()) return false;
    if (graphic.isAddedToObs) {
      showToast(removedMessage(graphic.name, savedInDock.length + countedFavorites.length === 1, "starter graphics"), "success", () => { if (flip()) setToast(null); });
    } else {
      trackGraphicUsage("added_to_obs", graphic.templateId, graphic.name);
      showToast(tr("ui.addedToTheDock", { name: graphic.name }));
    }
    watchWrite();
    return true;
  }, [countedFavorites, dockHasRoom, ensureUsable, promptUpgrade, reloadData, savedInDock, showToast, watchWrite]);

  const toggleTicker = useCallback((ticker: DockTickerPreview): boolean => {
    if (tickerFavorites.has(ticker.id)) {
      setTickerFavorites(setTickerFavorite(ticker.id, false));
      showToast(removedMessage(ticker.name, countedTickers.length === 1, "the standard tickers"), "success", () => {
        setTickerFavorites(setTickerFavorite(ticker.id, true));
        setToast(null);
      });
      return true;
    }
    if (!ensureUsable(ticker.id, "ticker")) return false;
    if (!tickersFeature.allowed || !tickersLimit.allowed) { promptUpgrade("ticker"); return false; }
    setTickerFavorites(setTickerFavorite(ticker.id, true));
    showToast(tr("ui.addedToTheDock", { name: ticker.name }));
    return true;
  }, [countedTickers, ensureUsable, promptUpgrade, showToast, tickerFavorites, tickersFeature, tickersLimit]);

  // ── Create, edit, copy, delete ──
  const openCustomize = useCallback((template: BroadcastTheme): boolean => {
    if (!ensureUsable(template.id, "graphic")) return false;
    if (planFull) { promptUpgrade("graphic"); return false; }
    const values: Record<string, string> = {};
    for (const v of (template.variables ?? []) as unknown as { key?: unknown; defaultValue?: unknown }[]) {
      if (typeof v.key === "string") values[v.key] = String(v.defaultValue ?? "");
    }
    refreshMinistry();
    setEditing({
      template,
      name: template.name,
      category: getTemplateCategory(template),
      displayType: "lower-third",
      variables: applyChurchDefaults(template as unknown as ChurchThemeLike, values, getMinistryData()),
      accentColor: values.kxColor || template.accentColor || "#0067C0",
      backgroundColor: "transparent",
      fontScale: 1,
      position: "bottom-left",
      speed: "normal",
    });
    return true;
  }, [ensureUsable, planFull, promptUpgrade]);

  const openEdit = useCallback((saved: SavedBroadcastGraphic): boolean => {
    const template = templateById.get(saved.templateId);
    if (!template || !ensureUsable(saved.templateId, "graphic")) return false;
    if (!kept.saved.has(saved.id)) { promptUpgrade("graphic"); return false; }
    setEditing({
      template,
      savedId: saved.id,
      name: saved.name,
      category: saved.category,
      displayType: saved.displayType,
      // Boxes that still hold what the church profile said before it changed follow the new profile.
      variables: applyChurchDefaults(template as unknown as ChurchThemeLike, { ...saved.variables }, getMinistryData(), {
        history: getMinistryHistory(), keepCleared: true,
      }),
      accentColor: saved.variables.kxColor || saved.design?.accentColor || template.accentColor || "#0067C0",
      backgroundColor: saved.design?.bgColor || "transparent",
      fontScale: saved.design?.fontSizeScale || 1,
      position: saved.animation?.position || "bottom-left",
      speed: saved.animation?.speed || "normal",
    });
    return true;
  }, [ensureUsable, kept, promptUpgrade, templateById]);

  /** Bring a graphic that was just saved or copied into view. */
  const reveal = useCallback((id: string) => {
    openTab("my-graphics");
    setHighlightedId(id);
  }, [openTab]);
  useEffect(() => {
    if (!highlightedId) return;
    document.getElementById(`graphic-${highlightedId}`)?.scrollIntoView({ block: "nearest" });
    const timer = window.setTimeout(() => setHighlightedId(null), 3000);
    return () => window.clearTimeout(timer);
  }, [highlightedId]);

  const saveDraft = useCallback(async (draft: GraphicDraft, addToDock: boolean) => {
    const before = draft.savedId ? savedGraphics.find((g) => g.id === draft.savedId) : undefined;
    const wasInDock = Boolean(before?.isAddedToObs);
    if (!draft.savedId && planFull) { promptUpgrade("graphic"); return; }
    if (addToDock && !wasInDock && !dockHasRoom) { promptUpgrade("graphic"); return; }
    const payload = {
      name: draft.name.trim() || draft.template.name,
      templateId: draft.template.id,
      category: draft.category,
      displayType: draft.displayType,
      variables: draft.variables,
      design: { accentColor: draft.accentColor, bgColor: draft.backgroundColor, fontSizeScale: draft.fontScale },
      animation: { position: draft.position, speed: draft.speed },
      // Saving an edit never takes a graphic out of the Dock.
      isAddedToObs: wasInDock || addToDock,
    };
    setSaving(true);
    let savedId = draft.savedId;
    try {
      if (savedId) {
        if (!updateBroadcastGraphic(savedId, payload)) throw new Error(i18n.t("ui.thisGraphicWasDeletedCloseThisWindow"));
      } else {
        savedId = saveBroadcastGraphic(payload).id;
      }
      await whenSavedGraphicsWritten();
    } catch (err) {
      // It may be in the list already: pressing Save again must update it, not add a second one.
      if (savedId && !draft.savedId) setEditing({ ...draft, savedId });
      showToast(messageOf(err, i18n.t("ui.couldnTSaveTheGraphic")), "error");
      return;
    } finally {
      setSaving(false);
      reloadData();
    }
    if (payload.isAddedToObs && !wasInDock) trackGraphicUsage("added_to_obs", draft.template.id, draft.template.name);
    setEditing(null);
    reveal(savedId);
    showToast(!payload.isAddedToObs ? tr("ui.savedToMyGraphics", { name: payload.name })
      : wasInDock ? tr("ui.savedTheDockHasTheNewVersion", { name: payload.name }) : tr("ui.savedAndAddedToTheDock", { name: payload.name }));
  }, [dockHasRoom, planFull, promptUpgrade, reloadData, reveal, savedGraphics, showToast]);

  const duplicateSaved = useCallback((graphic: SavedBroadcastGraphic) => {
    if (planFull) { promptUpgrade("graphic"); return; }
    try {
      const copy = duplicateBroadcastGraphic(graphic.id);
      if (!copy) return;
      reloadData();
      reveal(copy.id);
      showToast(tr("ui.copiedAs", { name: copy.name }));
      watchWrite();
    } catch (err) {
      showToast(messageOf(err, i18n.t("ui.couldnTCopyTheGraphic")), "error");
    }
  }, [planFull, promptUpgrade, reloadData, reveal, showToast, watchWrite]);

  const confirmDelete = useCallback(() => {
    if (!deleteTarget) return;
    try {
      deleteBroadcastGraphic(deleteTarget.id);
      showToast(tr("ui.deleted", { name: deleteTarget.name }));
      watchWrite();
    } catch (err) {
      showToast(messageOf(err, i18n.t("ui.couldnTDeleteTheGraphic")), "error");
    }
    setDeleteTarget(null);
    reloadData();
  }, [deleteTarget, reloadData, showToast, watchWrite]);

  // ── Dock state of each kind ──
  const templateDockState = (id: string): DockState => (!dockFavorites.includes(id) ? "out" : kept.templates.has(id) ? "in" : "over");
  const savedDockState = (g: SavedBroadcastGraphic): DockState => (!g.isAddedToObs ? "out" : kept.saved.has(g.id) ? "in" : "over");
  const tickerDockState = (id: string): DockState => (!tickerFavorites.has(id) ? "out" : keptTickers.has(id) ? "in" : "over");

  const dockButton = (state: DockState, toggle: () => boolean, close: () => void) => (
    <button type="button" className={`app-btn${state === "out" ? " app-btn--primary" : ""}`} onClick={() => { if (toggle()) close(); }}>
      {state === "out" ? <Plus size={14} /> : <X size={14} />}
      {state === "out" ? tr("ui.addToDock") : tr("ui.removeFromDock")}
    </button>
  );

  const renderTemplate = (template: BroadcastTheme) => {
    const availability = catalogAvailabilityOf(template.id);
    const state = templateDockState(template.id);
    return (
      <GraphicCard
        key={template.id}
        name={template.name}
        meta={<>{categoryLabel(getTemplateCategory(template))}{isNewGraphic(template) && <span className="bg-new">{tr("ui.new")}</span>}</>}
        badge={badgeFor(template.id)}
        // A paused design can still be taken out of the Dock.
        dock={availability.usable || state !== "out" ? { state: availability.usable ? state : "over", onToggle: () => toggleTemplate(template.id) } : null}
        preview={
          <LazyPreviewFrame
            className="bg-frame"
            cacheKey={template.id}
            buildHtml={() => buildThemePreviewHtml(template, { hover: true, crop: true })}
            sandbox={obsPreviewSandbox(template)}
            title={template.name}
          />
        }
      >
        <button type="button" className="app-btn" onClick={() => setPreviewing({ theme: template })} aria-label={tr("ui.preview2", { name: template.name })}><Eye size={14} />{tr("ui.preview")}</button>
        {availability.reason !== "paused" && (
          <button type="button" className="app-btn" onClick={() => openCustomize(template)} aria-label={tr("ui.customize2", { name: template.name })}><Sliders size={14} />{tr("ui.customize")}</button>
        )}
      </GraphicCard>
    );
  };

  const renderSaved = (graphic: SavedBroadcastGraphic) => {
    const template = templateById.get(graphic.templateId);
    const availability = catalogAvailabilityOf(graphic.templateId);
    const usable = Boolean(template) && availability.usable;
    const state = savedDockState(graphic);
    const badge = !template
      ? { text: i18n.t("ui.unavailable"), title: tr("ui.theDesignThisWasMadeFromIs") }
      : !availability.usable ? badgeFor(graphic.templateId)
        : kept.saved.has(graphic.id) ? null : { text: i18n.t("ui.locked"), title: tr("ui.pastWhatYourPlanIncludesRemoveAnother") };
    const remove: ActionMenuItem = { label: i18n.t("ui.delete4"), icon: <Trash2 size={14} />, danger: true, onSelect: () => setDeleteTarget(graphic) };
    return (
      <GraphicCard
        key={graphic.id}
        id={`graphic-${graphic.id}`}
        name={graphic.name}
        highlighted={highlightedId === graphic.id}
        meta={template ? `${categoryLabel(graphic.category)} · ${template.name}` : i18n.t("ui.originalDesignNoLongerAvailable")}
        badge={badge}
        dock={usable || graphic.isAddedToObs ? { state: usable ? state : "over", onToggle: () => toggleSaved(graphic) } : null}
        preview={template ? (
          <LazyPreviewFrame
            className="bg-frame"
            cacheKey={JSON.stringify([graphic.id, graphic.variables, graphic.design?.bgColor])}
            buildHtml={() => buildThemePreviewHtml(template, {
              hover: true,
              crop: true,
              customVariables: graphic.variables,
              backdrop: graphic.design?.bgColor === "transparent" ? undefined : graphic.design?.bgColor,
            })}
            sandbox={obsPreviewSandbox(template)}
            title={graphic.name}
          />
        ) : null}
      >
        {template && <button type="button" className="app-btn" onClick={() => setPreviewing({ theme: template, saved: graphic })} aria-label={tr("ui.preview2", { name: graphic.name })}><Eye size={14} />{tr("ui.preview")}</button>}
        {usable && <button type="button" className="app-btn" onClick={() => openEdit(graphic)} aria-label={tr("ui.edit2", { name: graphic.name })}><Edit2 size={14} />{tr("ui.edit3")}</button>}
        <ActionMenu
          className="app-btn bg-card__more"
          ariaLabel={tr("ui.moreActionsFor", { name: graphic.name })}
          title={tr("ui.moreActions")}
          items={usable ? [{ label: tr("ui.duplicate"), icon: <Copy size={14} />, onSelect: () => duplicateSaved(graphic) }, remove] : [remove]}
        >
          <MoreVertical size={16} />
        </ActionMenu>
      </GraphicCard>
    );
  };

  const renderTicker = (ticker: DockTickerPreview) => {
    const availability = catalogAvailabilityOf(ticker.id);
    const state = tickerDockState(ticker.id);
    const planLocked = !tickersFeature.allowed || (!tickersLimit.allowed && !keptTickers.has(ticker.id));
    return (
      <GraphicCard
        key={ticker.id}
        name={ticker.name}
        meta={ticker.permanentTheme ? i18n.t("ui.tickerSpeed", { speed: ticker.permanentTheme.speed }) : i18n.t("ui.ticker")}
        badge={availability.reason === "paused" ? { text: i18n.t("ui.paused"), title: tr("ui.pausedByMakechurcheazyForNow") }
          : !availability.usable ? { text: i18n.t("ui.locked"), title: tr("ui.for", { value: describeGraphicTiers(availability.tiers).toLowerCase() }) }
            : planLocked ? { text: i18n.t("ui.locked"), title: tickersFeature.allowed ? tr("ui.yourPlanIsFullRemoveATicker") : tr("ui.upgradeToUseTickers") } : null}
        dock={availability.usable || state !== "out" ? { state: availability.usable ? state : "over", onToggle: () => toggleTicker(ticker) } : null}
        preview={
          <LazyPreviewFrame
            className="bg-frame"
            cacheKey={ticker.id}
            buildHtml={() => stillPreviewHtml(tickerHtml(ticker))}
            sandbox="allow-same-origin allow-scripts"
            title={ticker.name}
          />
        }
      >
        <button type="button" className="app-btn" onClick={() => setPreviewTicker(ticker)} aria-label={tr("ui.preview2", { name: ticker.name })}><Eye size={14} />{tr("ui.preview")}</button>
      </GraphicCard>
    );
  };

  const emptyState = (title: string, text: string, action?: { label: string; onClick: () => void; icon?: ReactNode }) => (
    <div className="bg-empty">
      <h2>{title}</h2>
      <p>{text}</p>
      {action && <button type="button" className="app-btn" onClick={action.onClick}>{action.icon}{action.label}</button>}
    </div>
  );
  const clearAction = { label: tr("ui.clearFilters"), onClick: clearFilters };

  const renderList = () => {
    if (activeTab === "library") {
      return filteredTemplates.length
        ? <div className="bg-grid">{filteredTemplates.map(renderTemplate)}</div>
        : emptyState(i18n.t("ui.noDesignsFound"), i18n.t("ui.tryAnotherWordOrCategory"), clearAction);
    }
    if (activeTab === "tickers") {
      return filteredTickers.length
        ? <div className="bg-grid">{filteredTickers.map(renderTicker)}</div>
        : emptyState(i18n.t("ui.noTickersFound"), i18n.t("ui.tryAnotherWord"), clearAction);
    }
    if (loadState === "failed") {
      return emptyState(i18n.t("ui.couldnTOpenYourGraphics"), i18n.t("ui.theyAreStillOnThisComputerBut"),
        { label: tr("ui.tryAgain"), onClick: loadSaved, icon: <RefreshCw size={14} /> });
    }
    if (loadState === "loading" && savedGraphics.length === 0) return <div className="bg-empty" role="status"><p>{tr("ui.openingYourGraphics")}</p></div>;
    if (savedGraphics.length === 0) {
      return emptyState(i18n.t("ui.noGraphicsYet"), i18n.t("ui.customizeADesignFromTheLibraryAnd"),
        { label: tr("ui.browseTheTemplateLibrary"), onClick: () => openTab("library") });
    }
    return filteredSaved.length
      ? <div className="bg-grid">{filteredSaved.map(renderSaved)}</div>
      : emptyState(i18n.t("ui.noGraphicsFound"), i18n.t("ui.tryAnotherWordOrCategory"), clearAction);
  };

  const onTabKey = (event: KeyboardEvent) => {
    const at = TABS.findIndex((t) => t.id === activeTab);
    const next = event.key === "ArrowRight" ? (at + 1) % TABS.length
      : event.key === "ArrowLeft" ? (at + TABS.length - 1) % TABS.length
        : event.key === "Home" ? 0 : event.key === "End" ? TABS.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    openTab(TABS[next].id);
    document.getElementById(`bg-tab-${TABS[next].id}`)?.focus();
  };

  const counts: Record<MainTab, number> = { library: libraryTemplates.length, "my-graphics": savedGraphics.length, tickers: allTickers.length };
  const previewSaved = previewing?.saved ? savedGraphics.find((g) => g.id === previewing.saved?.id) : undefined;
  const planLine = (() => {
    const onTickers = activeTab === "tickers";
    if (onTickers && !tickersFeature.allowed) return { full: true, text: tr("ui.yourPlanDoesnTIncludeTickers") };
    const { limit } = onTickers ? tickersLimit : graphicsLimit;
    if (limit < 0 || limit === Infinity) return null;
    const used = onTickers ? countedTickers.length : graphicsUsed;
    const noun = onTickers ? tr("ui.nounTickers") : tr("ui.nounGraphics");
    if (limit === 0) return { full: true, text: tr("ui.yourPlanDoesnTIncludeUpgradeTo", { noun }) };
    if (used > limit) return { full: true, text: tr("ui.yourPlanIncludesAndYouHaveThe", { limit, noun, used, limit2: limit }) };
    if (used === limit) return { full: true, text: tr("ui.youVeUsedAllOnYourPlan", { limit, noun }) };
    return { full: false, text: tr("ui.ofUsedAnyFromTheLibraryOr", { used, limit, noun, limit2: limit }) };
  })();
  const dockEmpty = activeTab === "tickers"
    ? tickersFeature.allowed && countedTickers.length === 0
    : graphicsLimit.limit !== 0 && savedInDock.length + countedFavorites.length === 0;

  return (
    <div className="broadcast-graphics-page">
      <div className="app-page__inner app-page__inner--wide">
        <header className="app-page__header bg-header">
          <div className="app-page__header-copy">
            <h1 className="app-page__title">{tr("ui.broadcastGraphics2")}</h1>
            <p className="app-page__subtitle">{tr("ui.speakerNamesGivingDetailsWelcomeMessagesAnd")}</p>
          </div>
          <div className="app-page__actions">
            <WatchTutorialButton page="broadcast-graphics" size="compact" />
            <button type="button" className="app-btn" onClick={() => setShowHow(true)}><HelpCircle size={16} />{tr("ui.howItWorks")}</button>
            <button type="button" className="app-btn app-btn--primary" onClick={() => setShowCreate(true)}><Plus size={16} />{tr("ui.createGraphic")}</button>
          </div>
        </header>

        {planLine && (
          <div className={`app-banner bg-plan${planLine.full ? " app-banner--warning" : ""}`}>
            <span>{planLine.text}</span>
            <button type="button" className="app-btn" onClick={() => void openDashboardSubscriptionPlans()}>{tr("ui.upgrade")}</button>
          </div>
        )}

        <div className="bg-tabs" role="tablist" aria-label={tr("ui.broadcastGraphics")} onKeyDown={onTabKey}>
          {TABS.map((tab) => (
            <button
              key={tab.id}
              id={`bg-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls="bg-panel"
              tabIndex={activeTab === tab.id ? 0 : -1}
              className={`app-topnav-tab bg-tab${activeTab === tab.id ? " is-active" : ""}`}
              onClick={() => openTab(tab.id)}
            >
              {tab.label}<span className="bg-tab__count">{counts[tab.id]}</span>
            </button>
          ))}
        </div>

        <div id="bg-panel" role="tabpanel" aria-labelledby={`bg-tab-${activeTab}`} className="bg-panel">
          <div className="bg-toolbar">
            <div className="bg-search">
              <input
                type="text"
                className="bg-search__input"
                aria-label={activeTab === "tickers" ? tr("ui.searchTickers") : tr("ui.searchGraphics")}
                placeholder={activeTab === "tickers" ? tr("ui.searchTickers") : tr("ui.searchGraphics")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button type="button" className="bg-search__clear" onClick={() => setSearchQuery("")} aria-label={tr("ui.clearSearch")}><X size={14} /></button>
              )}
            </div>
            {activeTab === "library" && (
              <label className="bg-sort">{tr("ui.sort")}
                <select className="bg-select" value={librarySort} onChange={(e) => setLibrarySort(e.target.value as LibrarySort)}>
                  <option value="mixed">{tr("ui.suggested")}</option>
                  <option value="newest">{tr("ui.newestFirst")}</option>
                  <option value="oldest">{tr("ui.oldestFirst")}</option>
                  <option value="name-asc">{tr("ui.nameAZ")}</option>
                  <option value="name-desc">{tr("ui.nameZA")}</option>
                </select>
              </label>
            )}
            {activeTab === "my-graphics" && (
              <label className="bg-sort">{tr("ui.sort")}
                <select className="bg-select" value={savedSort} onChange={(e) => setSavedSort(e.target.value as SavedSort)}>
                  <option value="recent">{tr("ui.recentlyEdited")}</option>
                  <option value="stale">{tr("ui.leastRecentlyEdited")}</option>
                  <option value="name-asc">{tr("ui.nameAZ")}</option>
                  <option value="name-desc">{tr("ui.nameZA")}</option>
                </select>
              </label>
            )}
          </div>

          {activeTab !== "tickers" && categories.length > 2 && (
            <div className="bg-chips" role="group" aria-label={tr("ui.category")}>
              {categories.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`bg-chip${selectedCategory === c.key ? " bg-chip--on" : ""}`}
                  aria-pressed={selectedCategory === c.key}
                  onClick={() => setSelectedCategory(c.key)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {dockEmpty && (
            <p className="bg-note">{tr("ui.nothingIsInYourDockYetSo")} {activeTab === "tickers" ? tr("ui.theStandardTickers") : tr("ui.aFewStarterGraphics")}{tr("ui.pressAddToDockToChooseYour")}</p>
          )}

          {renderList()}
        </div>
      </div>

      {showHow && <HowItWorksDialog onClose={() => setShowHow(false)} />}

      {showCreate && (
        <CreateGraphicDialog
          templates={libraryTemplates}
          seed={mixSeed}
          badgeFor={badgeFor}
          closed={isClosed}
          onPick={(template) => { if (openCustomize(template)) setShowCreate(false); }}
          onClose={() => setShowCreate(false)}
        />
      )}

      {previewing && (() => {
        const { theme } = previewing;
        const close = () => setPreviewing(null);
        const usable = catalogAvailabilityOf(theme.id).usable;
        const state = previewSaved ? savedDockState(previewSaved) : templateDockState(theme.id);
        return (
          <GraphicPreviewDialog
            name={previewSaved?.name ?? theme.name}
            theme={theme}
            values={previewSaved?.variables}
            editLabel={previewSaved ? i18n.t("ui.edit3") : i18n.t("ui.customize")}
            onEdit={usable ? () => { if (previewSaved ? openEdit(previewSaved) : openCustomize(theme)) close(); } : undefined}
            dockButton={usable || state !== "out" ? dockButton(state, () => (previewSaved ? toggleSaved(previewSaved) : toggleTemplate(theme.id)), close) : null}
            onClose={close}
          />
        );
      })()}

      {previewTicker && (
        <TickerPreviewDialog
          name={previewTicker.name}
          html={tickerHtml(previewTicker)}
          dockButton={catalogAvailabilityOf(previewTicker.id).usable || tickerFavorites.has(previewTicker.id)
            ? dockButton(tickerDockState(previewTicker.id), () => toggleTicker(previewTicker), () => setPreviewTicker(null)) : null}
          onClose={() => setPreviewTicker(null)}
        />
      )}

      {editing && (
        <GraphicEditorDialog
          initial={editing}
          inDock={Boolean(editing.savedId && savedGraphics.find((g) => g.id === editing.savedId)?.isAddedToObs)}
          saving={saving}
          onSave={(draft, addToDock) => void saveDraft({ ...draft, savedId: editing.savedId }, addToDock)}
          onClose={() => setEditing(null)}
          onProblem={(message) => showToast(message, "error")}
        />
      )}

      {deleteTarget && (
        <ModalDialog
          tone="danger"
          icon={<Trash2 size={26} />}
          title={tr("ui.deleteThisGraphic")}
          onClose={() => setDeleteTarget(null)}
          actions={[
            { label: tr("ui.cancel"), onClick: () => setDeleteTarget(null), variant: "ghost", autoFocus: true },
            { label: tr("ui.deleteGraphic"), onClick: confirmDelete, variant: "danger" },
          ]}
        >
          &ldquo;{deleteTarget.name}{tr("ui.willBeRemovedFromMyGraphics")}{deleteTarget.isAddedToObs ? ` ${tr("ui.andTheDock")}` : ""}{tr("ui.thisCanTBeUndone2")}
        </ModalDialog>
      )}

      {upgradePrompt && <PlanLimitModal open onClose={() => setUpgradePrompt(null)} {...upgradePrompt} />}

      {createPortal(
        <div className="bg-toasts">
          {/* Both regions are always here, so screen readers announce what appears in them. */}
          {(["success", "error"] as const).map((type) => (
            <div key={type} role={type === "error" ? "alert" : "status"}>
              {toast?.type === type && (
                <div className={`bg-toast bg-toast--${type}`}>
                  {type === "error" ? <AlertTriangle size={16} /> : <Check size={16} />}
                  <span>{toast.message}</span>
                  {toast.undo && <button type="button" className="app-btn" onClick={toast.undo}>{tr("ui.undo")}</button>}
                </div>
              )}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

/** Library graphics in the Dock, in the Dock's own order (older Worship choices are listed there too). */
function readDockFavorites(): string[] {
  return [...new Set([...getWorshipLTFavorites(), ...getObsFavorites()])];
}
