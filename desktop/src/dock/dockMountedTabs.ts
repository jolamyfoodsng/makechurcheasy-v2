import type { DockTab } from "./dockTypes";

/**
 * Which tabs the Dock keeps mounted as the operator moves around.
 *
 * Mounted tabs keep their state - the chapter you were in, the verse you staged,
 * a half-written note - and switching back to one is instant. Keeping every tab
 * alive is not an option on the machines these churches run, so the Dock holds
 * the two most recent, or one when memory is tight.
 */
export const MAX_MOUNTED_DOCK_TABS = 2;
export const MAX_MOUNTED_DOCK_TABS_LOW_MEMORY = 1;

/**
 * Tabs you dip into and come straight back from. They are mounted while on
 * screen, but they never take one of the slots above, because evicting the tab
 * someone is working in to show them a settings page loses their place.
 */
const TRANSIENT_DOCK_TABS: readonly DockTab[] = ["broadcast"];

export function isTransientDockTab(tab: DockTab): boolean {
  return TRANSIENT_DOCK_TABS.includes(tab);
}

/**
 * The next set of tabs to keep mounted, oldest first. Returns `current`
 * unchanged when nothing needs to move, so React can skip the re-render.
 */
export function nextVisitedDockTabs(
  current: ReadonlySet<DockTab>,
  activeTab: DockTab,
  lowMemoryMode: boolean,
): ReadonlySet<DockTab> {
  if (isTransientDockTab(activeTab)) return current;

  const maxTabs = lowMemoryMode ? MAX_MOUNTED_DOCK_TABS_LOW_MEMORY : MAX_MOUNTED_DOCK_TABS;
  if (current.has(activeTab) && current.size <= maxTabs) return current;

  // Re-adding moves the tab to the end, so the least recently used one is evicted.
  const next = new Set(current);
  next.delete(activeTab);
  next.add(activeTab);
  while (next.size > maxTabs) {
    const oldest = next.values().next().value;
    if (!oldest || oldest === activeTab) break;
    next.delete(oldest);
  }
  return next;
}
