/**
 * freeVmixLink.ts — the presentation link a church on the Free plan adds to vMix
 * by hand. Free never controls vMix, so the only thing the app can check is
 * whether its own page has been opened from that link.
 */

import { useEffect, useState } from "react";
import { trackVmixSetupCompleted } from "./activityTracking";
import { getPresentationSettings } from "./presentationSettings";
import { fetchPresentationViewerCount } from "./presentationState";
import { getUserScopedKey } from "./userScopedStorage";
import { loadVmixSettings } from "./vmixClient";
import { buildMceVmixInputUrl, resolveVmixPresentationLink } from "./vmixSetup";

const CHECK_MS = 4000;
const REPORTED_KEY = "mce-vmix-free-link-reported";

function reportOnce(): void {
  try {
    const key = getUserScopedKey(REPORTED_KEY);
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch {
    return;
  }
  trackVmixSetupCompleted("link", "");
}

export interface FreeVmixLink {
  /** See-through when nothing is showing, so it never covers the cameras. */
  link: string;
  /** The link is open somewhere (normally in vMix). */
  opened: boolean;
}

/** `watching`: check whether the link is open. Only while the setup steps are on screen. */
export function useFreeVmixLink(watching: boolean): FreeVmixLink {
  const [link, setLink] = useState("");
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void resolveVmixPresentationLink(loadVmixSettings())
      .then((resolved) => { if (!cancelled && resolved) setLink(buildMceVmixInputUrl(resolved)); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!watching) return;
    let cancelled = false;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      fetchPresentationViewerCount(getPresentationSettings().sessionId)
        .then((count) => {
          if (cancelled) return;
          setOpened(count > 0);
          if (count > 0) reportOnce();
        })
        .catch(() => undefined);
    };
    check();
    const timer = window.setInterval(check, CHECK_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [watching]);

  return { link, opened };
}
