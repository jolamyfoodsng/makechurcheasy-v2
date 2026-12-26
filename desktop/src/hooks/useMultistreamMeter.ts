/**
 * useMultistreamMeter — keeps counting multi-stream time whichever tab or page is open.
 *
 * Unlike useLiveBroadcast this keeps going while the window is hidden, because the stream
 * does too. One small OBS status request every 15 seconds.
 */

import { useEffect } from "react";
import { dockObsClient } from "../dock/dockObsClient";
import { getLastServerMultistreamQuota } from "../services/broadcastUsageService";
import { meterMultistream } from "../services/multistreamMeter";

const METER_MS = 15_000;

export function useMultistreamMeter(planHours = 20): void {
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (!dockObsClient.isConnected) return;
      try {
        const status = await dockObsClient.getStreamStatus();
        if (!cancelled) meterMultistream(Boolean(status?.outputActive), getLastServerMultistreamQuota()?.hours ?? planHours);
      } catch {
        // OBS did not answer; the next tick makes up the time.
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), METER_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [planHours]);
}
