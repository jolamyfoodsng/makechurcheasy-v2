/**
 * useLiveBroadcast — polls OBS for who is on air, for the app and the Dock alike.
 *
 * One poll every few seconds is enough: this drives a label, not a countdown, and
 * a church's OBS is often on a modest machine. Polling stops while the window is
 * hidden so a Dock left open all week costs nothing.
 */

import { useEffect, useState } from "react";
import { dockObsClient } from "../dock/dockObsClient";
import { loadBroadcastStore } from "../services/broadcastSettingsService";
import { NOT_LIVE, readLiveBroadcast, type LiveBroadcast } from "../services/liveBroadcastIdentity";

const POLL_MS = 5000;

export function useLiveBroadcast(): LiveBroadcast {
  const [state, setState] = useState<LiveBroadcast>(NOT_LIVE);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = async () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.hidden) {
        timer = setTimeout(tick, POLL_MS);
        return;
      }
      try {
        const next = await readLiveBroadcast(dockObsClient, loadBroadcastStore().profiles);
        if (!cancelled) {
          setState((prev) =>
            prev.live === next.live && prev.profileId === next.profileId && prev.via === next.via && prev.mode === next.mode
              ? prev
              : next,
          );
        }
      } catch {
        if (!cancelled) setState(NOT_LIVE);
      }
      if (!cancelled) timer = setTimeout(tick, POLL_MS);
    };

    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return state;
}
