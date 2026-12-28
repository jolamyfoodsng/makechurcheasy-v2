/**
 * LiveBroadcastNotice — a small badge naming the profile currently going out.
 *
 * People start the stream from OBS as often as from here, and OBS shows only a
 * stream key. Without this there is nothing in the app that says whose broadcast
 * is running, which is how a service ends up going out on the wrong account.
 * Clicking it goes to Broadcast.
 */

import { useLocation, useNavigate } from "react-router-dom";
import { Radio, ChevronRight } from "./icons/NativeIcons";
import { useLiveBroadcast } from "../hooks/useLiveBroadcast";
import { useMultistreamMeter } from "../hooks/useMultistreamMeter";
import "./live-broadcast-notice.css";

export function LiveBroadcastNotice() {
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
      title={name ? `Broadcasting with ${name} — open Broadcast` : "Open Broadcast"}
    >
      <span className="live-broadcast-notice__dot" aria-hidden="true" />
      <Radio size={14} />
      <span className="live-broadcast-notice__text">
        {name ? `Broadcasting with ${name}` : "Broadcasting"}
        {live.via === "synced" && <span className="live-broadcast-notice__hint"> (last synced)</span>}
      </span>
      <ChevronRight size={14} />
    </button>
  );
}
