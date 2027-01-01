/**
 * LiveBroadcastNotice — a small badge naming the profile currently going out.
 *
 * People start the stream from OBS as often as from here, and OBS shows only a
 * stream key. Without this there is nothing in the app that says whose broadcast
 * is running, which is how a service ends up going out on the wrong account.
 * Clicking it goes to Broadcast.
 */

import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { Radio, ChevronRight } from "./icons/NativeIcons";
import { useLiveBroadcast } from "../hooks/useLiveBroadcast";
import { useMultistreamMeter } from "../hooks/useMultistreamMeter";
import "./live-broadcast-notice.css";

export function LiveBroadcastNotice() {
  const { t: tr } = useTranslation();
  const live = useLiveBroadcast();
  useMultistreamMeter();
  const navigate = useNavigate();
  const location = useLocation();

  // On the Broadcast page itself the page already says all this.
  if (!live.live || location.pathname.startsWith("/broadcast")) return null;

  const name = live.profileName;
  return (
    <button
      type="button"
      className="live-broadcast-notice"
      onClick={() => navigate("/broadcast")}
      title={name ? tr("ui.broadcastingWithOpenBroadcast", { name }) : tr("ui.openBroadcast")}
    >
      <span className="live-broadcast-notice__dot" aria-hidden="true" />
      <Radio size={14} />
      <span className="live-broadcast-notice__text">
        {name ? tr("ui.broadcastingWith", { name }) : tr("ui.broadcasting")}
        {live.via === "synced" && <span className="live-broadcast-notice__hint"> {tr("ui.lastSynced")}</span>}
      </span>
      <ChevronRight size={14} />
    </button>
  );
}
