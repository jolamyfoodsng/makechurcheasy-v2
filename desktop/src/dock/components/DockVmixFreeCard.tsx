import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Icon from "../DockIcon";
import { copyTextToClipboard } from "../bibleClipboard";
import { trackProblem } from "../../services/activityTracking";
import { useFreeVmixLink } from "../../services/freeVmixLink";
import { getUserScopedKey } from "../../services/userScopedStorage";
import { loadVmixSettings } from "../../services/vmixClient";
import { isVmixDockPinned, isVmixDockWindow, setVmixDockPinned } from "../../services/vmixDockWindow";
import DockFreePlanBadge from "./DockFreePlanBadge";
import { DOCK_TOUR_WAIT_ATTRIBUTE, startDockTourIfPending } from "./DockOnboardingTour";
import "./DockVmixCard.css";

const DONE_KEY = "mce-vmix-free-steps-done";

function readDone(): boolean {
  try {
    return localStorage.getItem(getUserScopedKey(DONE_KEY)) === "1";
  } catch {
    return false;
  }
}

/**
 * The Dock's vMix card on the Free plan: the link to add to vMix and the steps
 * for it. MakeChurchEazy never controls vMix here (that is on the paid plans).
 */
export default function DockVmixFreeCard() {
  const { t } = useTranslation();
  const [stepsOpen, setStepsOpen] = useState(() => !readDone());
  const { link, opened } = useFreeVmixLink(stepsOpen);
  const [overlay] = useState(() => loadVmixSettings().overlay);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const copiedTimer = useRef<number | null>(null);
  const [inDockWindow] = useState(() => isVmixDockWindow());
  const [pinned, setPinned] = useState(() => isVmixDockPinned());

  useEffect(() => () => {
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
  }, []);

  // The Dock's tour waits for these steps, so the two never cover each other.
  const wasOpen = useRef(stepsOpen);
  useEffect(() => {
    if (wasOpen.current && !stepsOpen) startDockTourIfPending();
    wasOpen.current = stepsOpen;
  }, [stepsOpen]);

  const handleCopy = useCallback(async () => {
    const ok = await copyTextToClipboard(link);
    setCopied(ok);
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    if (ok) copiedTimer.current = window.setTimeout(() => setCopied(false), 1800);
  }, [link]);

  const finish = useCallback(() => {
    try {
      localStorage.setItem(getUserScopedKey(DONE_KEY), "1");
    } catch {
      // The steps still close; they open again next time.
    }
    setStepsOpen(false);
  }, []);

  const togglePinned = useCallback(() => {
    const next = !pinned;
    setPinned(next);
    setError("");
    void setVmixDockPinned(next).catch((err) => {
      setPinned(!next);
      setError(err instanceof Error ? err.message : String(err));
      trackProblem("vmix_dock", err, { step: "Pinning the vMix Dock window" });
    });
  }, [pinned]);

  const copyButton = (
    <button
      type="button"
      className="dock-btn dock-btn--primary dock-btn--sm"
      onClick={() => void handleCopy()}
      disabled={!link}
      data-testid="dock-vmix-free-copy"
    >
      <Icon name={copied ? "check" : "content_copy"} size={13} />
      <span>{copied ? t("common.copied", "Copied") : t("dock.vmixFree.copy", "Copy link")}</span>
    </button>
  );

  return (
    <section
      className="dock-vmix-card"
      aria-label={t("dock.vmixFree.label", "vMix setup")}
      data-testid="dock-vmix-free-card"
      {...(stepsOpen ? { [DOCK_TOUR_WAIT_ATTRIBUTE]: "" } : {})}
    >
      <div className="dock-vmix-bar">
        <span className="dock-vmix-bar__tag">
          <strong>{t("dock.ui.vmix", "vMix")}</strong>
          <DockFreePlanBadge />
        </span>
        <div className="dock-vmix-bar__actions">
          {!stepsOpen && copyButton}
          {inDockWindow && (
            <button
              type="button"
              className={`dock-vmix-bar__icon-btn ${pinned ? "is-active" : ""}`}
              onClick={togglePinned}
              aria-pressed={pinned}
              title={pinned
                ? t("dock.vmixFree.unpinHint", "Pinned on top of vMix. Click to unpin.")
                : t("dock.vmixFree.pinHint", "Keep the Dock on top of vMix")}
              aria-label={t("dock.vmixFree.pin", "Keep the Dock on top")}
            >
              <Icon name={pinned ? "push_pin" : "pin_off"} size={14} />
            </button>
          )}
          <button
            type="button"
            className="dock-vmix-bar__icon-btn"
            onClick={() => setStepsOpen((open) => !open)}
            aria-expanded={stepsOpen}
            title={t("dock.vmixFree.steps", "Setup steps")}
            aria-label={t("dock.vmixFree.steps", "Setup steps")}
            data-testid="dock-vmix-free-toggle"
          >
            <Icon name={stepsOpen ? "expand_less" : "expand_more"} size={14} />
          </button>
        </div>
      </div>

      {error && <p className="dock-vmix-note dock-vmix-note--error" role="alert">{error}</p>}

      {stepsOpen && (
        <ol className="dock-vmix-steps" data-testid="dock-vmix-free-steps">
          <li className="dock-vmix-step">
            <span className="dock-vmix-step__mark">1</span>
            <div className="dock-vmix-step__body">
              <div className="dock-vmix-step__title">{t("dock.vmixFree.copyTitle", "Copy your link")}</div>
              <div className="dock-vmix-linkrow">
                <code title={link}>{link || "…"}</code>
                {copyButton}
              </div>
            </div>
          </li>
          <li className={`dock-vmix-step ${opened ? "is-done" : ""}`}>
            <span className="dock-vmix-step__mark">{opened ? <Icon name="check" size={12} /> : "2"}</span>
            <div className="dock-vmix-step__body">
              <div className="dock-vmix-step__title">{t("dock.vmixFree.addTitle", "Add it to vMix")}</div>
              <div className="dock-vmix-step__hint">
                {t("dock.vmixFree.addHint", "In vMix, click Add Input, then Web Browser. Paste the link, set the size to 1920 × 1080 and click OK.")}
              </div>
              <div className="dock-vmix-step__hint" role="status">
                {opened
                  ? t("dock.vmixFree.opened", "The link is open. Go to step 3.")
                  : t("dock.vmixFree.waiting", "Waiting for the link to open…")}
              </div>
            </div>
          </li>
          <li className="dock-vmix-step">
            <span className="dock-vmix-step__mark">3</span>
            <div className="dock-vmix-step__body">
              <div className="dock-vmix-step__title">
                {t("dock.vmixFree.overlayTitle", "Put it over your cameras")}
              </div>
              <div className="dock-vmix-step__hint">
                {t("dock.vmixFree.overlayHint", "Under the new input in vMix, click {{overlay}} to turn on Overlay {{overlay}}. Your cameras stay visible until you show something.", { overlay })}
              </div>
            </div>
          </li>
          <li className="dock-vmix-step">
            <span className="dock-vmix-step__mark">4</span>
            <div className="dock-vmix-step__body">
              <div className="dock-vmix-step__title">{t("dock.vmixFree.showTitle", "Click a verse below")}</div>
              <div className="dock-vmix-step__hint">{t("dock.vmixFree.showHint", "It should appear in vMix.")}</div>
              <div className="dock-vmix-row-actions">
                <button type="button" className="dock-btn dock-btn--primary dock-btn--sm" onClick={finish} data-testid="dock-vmix-free-done">
                  <Icon name="check" size={13} />
                  <span>{t("dock.vmixFree.done", "It works, hide steps")}</span>
                </button>
              </div>
            </div>
          </li>
        </ol>
      )}
    </section>
  );
}
