/**
 * dockPlanSlots.ts — which graphics and tickers fit a church's plan.
 *
 * Broadcast Graphics and the Dock both use this, so what the page marks "In Dock" is exactly what
 * the Dock lists. Customised graphics come first (in the saved order), then library graphics in the
 * order they were added. To choose what stays after a downgrade, a church removes the others.
 */

/** The first `limit` items; -1 (or Infinity) means no limit. */
export function firstWithinPlan<T>(items: readonly T[], limit: number): T[] {
  return limit >= 0 && Number.isFinite(limit) ? items.slice(0, limit) : [...items];
}

export interface PlanGraphics {
  /** Saved graphics in the Dock, in the saved order, without paused or unavailable ones. */
  savedInDock: readonly string[];
  /** Library graphics in the Dock, in the order they were added, without paused ones. */
  templatesInDock: readonly string[];
  /** Saved graphics that are not in the Dock. They use what room is left. */
  savedOnly?: readonly string[];
}

export function graphicsWithinPlan(graphics: PlanGraphics, limit: number): { saved: Set<string>; templates: Set<string> } {
  const ordered = [
    ...graphics.savedInDock.map((id) => ({ kind: "saved" as const, id })),
    ...graphics.templatesInDock.map((id) => ({ kind: "template" as const, id })),
    ...(graphics.savedOnly ?? []).map((id) => ({ kind: "saved" as const, id })),
  ];
  const kept = firstWithinPlan(ordered, limit);
  return {
    saved: new Set(kept.filter((g) => g.kind === "saved").map((g) => g.id)),
    templates: new Set(kept.filter((g) => g.kind === "template").map((g) => g.id)),
  };
}
