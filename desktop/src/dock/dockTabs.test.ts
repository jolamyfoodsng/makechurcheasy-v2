import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DOCK_TABS,
  FREE_PLAN_HIDDEN_DOCK_TABS,
  isDockTabAvailableForPlan,
} from "./dockTypes";
import dockPageSource from "./DockPage.tsx?raw";

const dockCssSource = readFileSync(fileURLToPath(new URL("./dock.css", import.meta.url)), "utf8");

describe("combined Worship and Notes Dock tab", () => {
  it("exposes one top-level tab while retaining the internal subtab switcher", () => {
    expect(DOCK_TABS.map((tab) => tab.id)).not.toContain("notes");
    expect(DOCK_TABS.find((tab) => tab.id === "worship")).toMatchObject({
      label: "Worship and Notes",
      icon: "text_fields",
    });
    expect(dockPageSource).toContain("showSubtabs");
    expect(dockPageSource).toContain('initialSubTab={shellPreferences.activeTab === "notes" ? "notes" : undefined}');
    expect(dockPageSource).toContain('if (tab === "notes") return "worship";');
    expect(dockPageSource).not.toContain('const DockNotesTab = lazy');
    expect(dockPageSource).not.toContain('mountedDockTabs.has("notes")');
  });

  it("opens the menu on service actions and keeps settings in three groups", () => {
    expect(dockPageSource).not.toContain("showDockInterface");
    // Nothing is splayed across the top of the menu any more: every setting
    // lives inside Appearance, Bible or Advanced.
    expect(dockPageSource).not.toContain('className="dock-sidebar__standalone-section"');
    for (const hook of [
      'aria-controls="appearance-panel"',
      'id="appearance-panel"',
      'id="dock-interface-panel"',
      'aria-controls="bible-search-panel"',
      'id="bible-search-panel"',
      'aria-controls="dock-advanced-panel"',
      'id="dock-advanced-panel"',
      "showBibleSearch",
      "showAdvanced",
      "dock-sidebar__item--open",
    ]) {
      expect(dockPageSource).toContain(hook);
    }
    // Reconnect, History and Broadcast come before the first collapsible group.
    expect(dockPageSource.indexOf("{t('dock.history')}")).toBeLessThan(dockPageSource.indexOf("{/* Appearance"));
    // Dock text and search placement sit inside Appearance, not above it.
    expect(dockPageSource.indexOf('id="appearance-panel"')).toBeLessThan(dockPageSource.indexOf('id="dock-interface-panel"'));
    // Verse AI is a Bible-tab setting, so it belongs to the Bible group.
    expect(dockPageSource.indexOf('id="bible-search-panel"')).toBeLessThan(dockPageSource.indexOf('data-testid="dock-verse-ai-visibility"'));
    // One-off setup and the destructive action are tucked into Advanced, and
    // each section inside it collapses on its own rather than unrolling at once.
    const advanced = dockPageSource.indexOf('id="dock-advanced-panel"');
    for (const buried of [
      'id="dock-obs-output-panel"',
      'id="dock-collection-themes-panel"',
      'id="dock-session-panel"',
      "page.clearAllScenes",
    ]) {
      expect(dockPageSource.indexOf(buried)).toBeGreaterThan(advanced);
    }
    for (const state of ["showObsOutput", "showCollectionThemes", "showDockSession"]) {
      expect(dockPageSource).toContain(`${state} ? "expand_less" : "expand_more"`);
    }
    expect(dockPageSource).toContain("dock-sidebar__item--nested");
    expect(dockCssSource).toContain(".dock-sidebar__item--nested {");
    expect(dockCssSource).toContain(".dock-sidebar__subpanel .dock-sidebar__subpanel {");
  });

  it("keeps compact section navigation visibly button-like", () => {
    expect(dockPageSource).toContain('className="dock-vertical-nav"');
    expect(dockPageSource).toContain('className={`dock-vertical-nav__item');
    expect(dockPageSource).toContain("const updateHeight = () => setDockHeight(el.getBoundingClientRect().height);");
    expect(dockPageSource).toContain('if (typeof ResizeObserver === "undefined")');
    expect(dockCssSource).toContain(".dock-vertical-nav__item {");
    expect(dockCssSource).toContain("flex: 1 1 0;");
    expect(dockCssSource).toContain("height: auto;");
    expect(dockCssSource).toContain("min-height: 48px;");
  });

  it("keeps vertical navigation rail slim and compact to maximize content width", () => {
    expect(dockCssSource).toContain("width: 40px;");
    expect(dockCssSource).toContain("width: 34px;\n  height: 34px;\n  min-height: 34px;");
    expect(dockPageSource).toContain("<Icon name={tab.icon} size={16} />");
  });
});

describe("Free-plan Dock tabs", () => {
  it("hides Ministry and Multi-View while keeping them available to paid plans", () => {
    expect(FREE_PLAN_HIDDEN_DOCK_TABS).toEqual(["ministry", "multiview"]);
    expect(isDockTabAvailableForPlan("ministry", true)).toBe(false);
    expect(isDockTabAvailableForPlan("multiview", true)).toBe(false);
    expect(isDockTabAvailableForPlan("bible", true)).toBe(true);
    expect(isDockTabAvailableForPlan("ministry", false)).toBe(true);
    expect(isDockTabAvailableForPlan("multiview", false)).toBe(true);
    expect(DOCK_TABS.map((tab) => tab.id)).toContain("ministry");
    expect(DOCK_TABS.map((tab) => tab.id)).toContain("multiview");
  });
});
