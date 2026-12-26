import { useCallback, useEffect, useRef, useState } from "react";
import { dockObsClient } from "./dockObsClient";
import { diffSavedRoute, type DockSceneRoute, type DockSceneRouteModule, type SavedRouteChange } from "./dockSceneRouting";

/**
 * Makes Save in the Output dialog take effect at once. Save used to store the choice only, so nothing
 * changed on screen until the operator's next click.
 *
 * Outputs that are no longer chosen are cleared, and `apply` puts what is live now on the new ones.
 * Outputs that stay the same are not touched, so nothing on air restarts. When nothing of this tab is
 * on screen, `apply` is not called: Save never puts something on air by itself.
 */
export async function applySavedRoute(
  module: DockSceneRouteModule,
  previous: DockSceneRoute,
  next: DockSceneRoute,
  apply: (change: SavedRouteChange) => void | Promise<void>,
): Promise<void> {
  const change = diffSavedRoute(previous, next);
  // Asked before the old outputs are cleared: they are what tells us something is live.
  const showing = await dockObsClient.isRouteContentShowing(module, previous);
  for (const sceneName of change.removed) {
    void dockObsClient.clearSceneRouteSource(module, sceneName);
    if (module === "countdown") void dockObsClient.clearSceneRouteSource(module, sceneName, "Background");
  }
  if (showing) await apply(change);
}

/** Runs applySavedRoute after a Save. Returns the `onSaved` handler for DockSceneRoutingControl. */
export function useApplySavedRoute(
  module: DockSceneRouteModule,
  route: DockSceneRoute,
  options: {
    /** Runs on every Save, before anything is sent. */
    onSaved?: () => void;
    apply: (change: SavedRouteChange) => void | Promise<void>;
  },
): (previous: DockSceneRoute) => void {
  const [saved, setSaved] = useState<{ previous: DockSceneRoute } | null>(null);
  const latest = useRef({ route, options });
  latest.current = { route, options };

  // After the render that has the new route, so `apply` sees it.
  useEffect(() => {
    if (!saved) return;
    const { route: next, options: current } = latest.current;
    current.onSaved?.();
    applySavedRoute(module, saved.previous, next, (change) => latest.current.options.apply(change))
      .catch((error) => console.warn(`[Dock] Could not apply the new ${module} output:`, error));
  }, [module, saved]);

  return useCallback((previous: DockSceneRoute) => setSaved({ previous }), []);
}
