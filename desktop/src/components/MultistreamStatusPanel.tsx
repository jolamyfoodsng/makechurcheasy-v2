/**
 * MultistreamStatusPanel — "Where your stream goes" heading for the active profile.
 *
 * One status line, one Send button, and the multi-stream hours left this month. The wording comes
 * from getStreamReadiness, which also feeds the channel rows, so they can never disagree.
 */

import { useEffect, useState } from "react";
import { Send } from "./icons/NativeIcons";
import "./MultistreamStatusPanel.css";
import type { MultistreamUsageInfo } from "../services/broadcastUsageService";
import type { StreamReadiness } from "../services/streamReadiness";
import {
  type MultistreamTarget,
  getMultistreamTarget,
  subscribeMultistreamTarget,
} from "../services/multistreamState";

export function useMultistreamTarget(): MultistreamTarget | null {
  const [target, setTarget] = useState<MultistreamTarget | null>(() => getMultistreamTarget());
  useEffect(() => subscribeMultistreamTarget(setTarget), []);
  return target;
}

export interface MultistreamStatusPanelProps {
  readiness: StreamReadiness;
  /** Channels that are on and have a stream key. */
  deliveryCount: number;
  /** Plan includes multi-streaming. */
  allowed: boolean;
  usage: MultistreamUsageInfo;
  applying?: boolean;
  onApply: () => void;
  /** Opens the hours page on the dashboard. Left out when the plan has no limit to add to. */
  onAddHours?: () => void;
}

export function MultistreamStatusPanel({
  readiness,
  deliveryCount,
  allowed,
  usage,
  applying = false,
  onApply,
  onAddHours,
}: MultistreamStatusPanelProps) {
  // Pulse "Send to OBS" until OBS has the current channels.
  const needsSend = readiness.needsSend && !applying;
  const isLive = readiness.state === "live" || readiness.state === "live-other";
  const showSend = deliveryCount > 0 && (!isLive || readiness.needsSend);
  const settled = readiness.state === "ready" && !applying;

  return (
    <section className="broadcast-destinations-summary" aria-label="Where your stream goes" data-testid="multistream-status">
      <div className="broadcast-destinations-heading">
        <div className="broadcast-destinations-heading-copy">
          <h3>Where your stream goes</h3>
          <p className={`broadcast-destinations-headline broadcast-destinations-headline--${readiness.tone}`} role="status">
            {applying ? "Sending to OBS…" : readiness.headline}
          </p>
          {readiness.note && !applying && <p className="broadcast-destinations-headline--warning">{readiness.note}</p>}
          {(allowed ? usage.isExhausted : deliveryCount > 1) && (
            <p className={allowed ? "broadcast-destinations-headline--error" : undefined}>
              {!allowed
                ? "Your plan streams to one channel at a time."
                : `All ${usage.totalHours}h used.${deliveryCount > 1 ? " OBS will stream to one channel." : " They renew next month."}`}
              {allowed && onAddHours && (
                <button type="button" className="broadcast-add-hours" onClick={onAddHours} title="Opens your MakeChurchEazy dashboard">Add hours</button>
              )}
            </p>
          )}
        </div>
        {showSend && (
          <button
            type="button"
            className={`broadcast-send-obs${settled ? " broadcast-send-obs--quiet" : ""}${needsSend ? " multistream-send-pulse" : ""}`}
            onClick={onApply}
            disabled={applying}
            data-needs-send={needsSend || undefined}
          >
            <Send size={17} />{applying ? "Sending…" : settled ? "Send again" : "Send to OBS"}
          </button>
        )}
      </div>
    </section>
  );
}

export default MultistreamStatusPanel;
