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

/**
 * Whether the Dock should run in low-memory mode, holding one tab instead of two.
 *
 * The hardware profile carries the real figure and is the thing to trust.
 * `navigator.deviceMemory` is only a hint: browsers cap it at 8, so a value of 8
 * means "8GB or more" and cannot tell a tight 8GB laptop from a 64GB workstation.
 * Reading it as "8 or less" put every machine in low-memory mode, whatever it had.
 */
export function isLowMemoryDockDevice(
  totalRAMMB?: number,
  readCachedProfile: () => string | null = () => {
    try { return localStorage.getItem("ocs-perf-profile-v1"); } catch { return null; }
  },
  deviceMemoryGb: number | undefined = typeof navigator !== "undefined"
    ? (navigator as unknown as { deviceMemory?: number }).deviceMemory
    : undefined,
): boolean {
  // Below the cap, the browser is telling us something real: the machine is small.
  if (typeof deviceMemoryGb === "number" && deviceMemoryGb > 0 && deviceMemoryGb < 8) return true;

  const cached = readCachedProfile();
  if (cached) {
    try {
      const ram = (JSON.parse(cached) as { hardware?: { totalRAMMB?: number } })?.hardware?.totalRAMMB;
      if (typeof ram === "number" && ram > 0) return ram <= 8 * 1024;
    } catch { /* a corrupt profile is no profile */ }
  }

  if (typeof totalRAMMB === "number" && totalRAMMB > 0) return totalRAMMB <= 8 * 1024;

  // Unknown, inside an OBS dock: assume small, so a budget laptop does not grow
  // its way to a stutter mid-service.
  return true;
}
