import { useEffect, useRef, useState } from "react";
import { dockObsClient } from "./dockObsClient";
import type { DockSceneRoute, DockSceneRouteModule } from "./dockSceneRouting";

/** One send switches several OBS items, so wait for them to settle before asking OBS. */
const SETTLE_MS = 250;

/**
 * Where this tab's content is showing right now, e.g. ["MCE Presentation", "livestream"].
 * It asks OBS only when OBS reports a change, never on a timer.
 */
export function useOutputsOnScreen(module: DockSceneRouteModule, route: DockSceneRoute): string[] {
  const [names, setNames] = useState<string[]>([]);
  const askRef = useRef(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const check = async () => {
      const ask = ++askRef.current;
      const next = await dockObsClient.getOutputsShowing(module, route).catch(() => []);
      if (ask !== askRef.current) return;
      setNames((current) => (current.join("\n") === next.join("\n") ? current : next));
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void check(), SETTLE_MS);
    };
    void check();
    const stopContent = dockObsClient.onSceneContentChange(schedule);
    const stopStatus = dockObsClient.onStatusChange(schedule);
    return () => {
      askRef.current += 1;
      if (timer) clearTimeout(timer);
      stopContent();
      stopStatus();
    };
  }, [module, route]);

  return names;
}
