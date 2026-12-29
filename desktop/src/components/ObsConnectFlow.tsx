/**
 * ObsConnectFlow — the one-click "Connect to OBS" experience.
 *
 * Closes OBS if needed (only when it is idle), installs the MakeChurchEazy dock plugin, turns on
 * OBS's WebSocket server, starts OBS, waits until it is ready, connects, and checks the dock loaded.
 * Used by the first-run onboarding and by the OBS & vMix setup page.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Download,
  Loader2,
  PlugZap,
} from "./icons/NativeIcons";
import { friendlyObsError, waitForObsReady } from "../services/obsReady";
import ObsAdvancedSetup from "./ObsAdvancedSetup";
import { obsService } from "../services/obsService";
import { OBS_LOGO_BASE64 } from "../assets/obsLogoBase64";
import {
  getObsBridgeStatus,
  installObsBridge,
  MCE_OBS_BRIDGE_VERSION,
  obsCloseGracefully,
  obsDetect,
  obsEnableWebsocket,
  obsLaunch,
  type ObsInstallInfo,
} from "../services/obsBridgePlugin";
import { track } from "../services/analytics";
import { trackObsConnected as trackObsConnectedBackend } from "../services/tracking";
import { trackObsSetupCompleted, trackProblem } from "../services/activityTracking";
import { getDefaultOBSPort } from "../services/desktopConfig";
import { persistOBSWebSocketConfig } from "../services/obsConnectionSettings";
import { fireMilestone } from "../services/onboardingMilestone";
import "../pages/OnboardingPage.css";

/* ══════════════════════════════════════════════════════════════
   Step 2 — Connect OBS
   ══════════════════════════════════════════════════════════════ */

export type ObsPhase =
  | "default"
  | "confirm-close"
  | "waiting-close"
  | "working"
  | "success"
  | "failed"
  | "not-installed";

type ObsActivity = "idle" | "busy" | "unknown";

const OBS_SETUP_STEPS = 6;
const OBS_DOWNLOAD_URL = "https://obsproject.com/download";

/** Why automatic setup cannot use this OBS, or null when it can. "Not installed" is handled on its own. */
export function obsManualReason(info: ObsInstallInfo): string | null {
  if (info.platform === "Unsupported platform") {
    return "Automatic setup works on Windows and macOS. On this system, connect by hand below.";
  }
  if (info.running && !info.installed) {
    return "OBS is open, but we couldn't find the folder it is installed in.";
  }
  if (info.portable) {
    return "This is a portable copy of OBS, which automatic setup can't change.";
  }
  return null;
}

/** Asks a running OBS whether it is recording or streaming. "unknown" when it cannot be checked. */
async function checkObsActivity(): Promise<ObsActivity> {
  try {
    await obsService.connect(`ws://localhost:${getDefaultOBSPort()}`);
    await new Promise((r) => setTimeout(r, 400));
    if (!obsService.isConnected) return "unknown";
    const [stream, record] = await Promise.all([
      obsService.call("GetStreamStatus", {}),
      obsService.call("GetRecordStatus", {}),
    ]);
    const busy = Boolean(stream?.outputActive) || Boolean(record?.outputActive);
    return busy ? "busy" : "idle";
  } catch {
    return "unknown";
  } finally {
    // OBS is about to close; do not leave the app trying to reconnect to it.
    try { await obsService.disconnect(); } catch { /* nothing to close */ }
  }
}

/** "OBS Studio connected!", with how to project a first verse when the Dock is in OBS. */
export function ObsSuccessScreen({ dockInstalled, onContinue }: { dockInstalled: boolean; onContinue: () => void }) {
  const [showDockHelp, setShowDockHelp] = useState(false);
  return (
    <div className="ob-card ob-obs-success ob-obs-fade">
      <div className="ob-obs-success__copy">
        <div className="ob-obs-success__head">
          <span className="ob-obs-check ob-obs-check--small" aria-hidden="true">
            <svg viewBox="0 0 52 52" width="44" height="44">
              <circle className="ob-obs-check__ring" cx="26" cy="26" r="24" fill="none" />
              <path className="ob-obs-check__tick" fill="none" d="M15 27l8 8 15-17" />
            </svg>
          </span>
          <h1 className="ob-card-title">OBS Studio connected!</h1>
        </div>
        <p className="ob-card-subtitle">
          {dockInstalled
            ? "Your MakeChurchEazy dock is now in OBS. Use it to project Bible verses, lyrics and media."
            : "Everything is set up. You\u2019re ready to use MakeChurchEazy with OBS Studio."}
        </p>

        {dockInstalled && (
          <>
            <h2 className="ob-obs-success__title">Project your first Bible verse</h2>
            <ol className="ob-obs-steps">
              <li>
                <span className="ob-obs-steps__num">1</span>
                <div>
                  <strong>Find the dock</strong>
                  <span>Look for MakeChurchEazy on the right in OBS.</span>
                </div>
              </li>
              <li>
                <span className="ob-obs-steps__num">2</span>
                <div>
                  <strong>Search for a verse</strong>
                  <span>Type John 3:16 in the search bar.</span>
                </div>
              </li>
              <li>
                <span className="ob-obs-steps__num">3</span>
                <div>
                  <strong>Click to project</strong>
                  <span>Click the verse to display it in OBS.</span>
                </div>
              </li>
            </ol>
            <div className="ob-obs-help">
              <button
                type="button"
                className={`ob-obs-help__toggle${showDockHelp ? " is-open" : ""}`}
                onClick={() => setShowDockHelp((open) => !open)}
                aria-expanded={showDockHelp}
                aria-controls="ob-obs-help-panel"
              >
                <ChevronRight size={14} aria-hidden="true" />
                <span>Can&apos;t see the dock?</span>
              </button>
              {showDockHelp && (
                <div className="ob-obs-help__panel" id="ob-obs-help-panel">
                  <p>
                    In OBS, open the <strong>Docks</strong> menu at the top and tick <strong>MakeChurchEazy</strong>.
                    The dock then appears in OBS. You can drag it to the left or right, or leave it where it lands.
                  </p>
                  <img
                    src="/onboarding/obs-docks-menu.jpg"
                    alt="The OBS Docks menu with MakeChurchEazy ticked"
                    width={250}
                    height={362}
                  />
                </div>
              )}
            </div>
          </>
        )}

        <button
          className="ob-btn ob-btn--primary ob-obs-success__cta"
          onClick={onContinue}
          title="Continue"
        >
          <span>{dockInstalled ? "Got it, continue" : "Continue"}</span> <ArrowRight size={16} />
        </button>
      </div>
      {dockInstalled && (
        <img
          className="ob-obs-success__preview"
          src="/onboarding/obs-dock-preview.jpg"
          alt="OBS Studio with the MakeChurchEazy dock on the right: 1 find the dock, 2 search for a verse, 3 click a verse to project it"
          width={925}
          height={730}
        />
      )}
    </div>
  );
}

export function ObsConnectFlow({
  onNext,
  onSkipDock,
  onBack,
  onPhaseChange,
  embedded = false,
  onFailure,
  retrySignal = 0,
}: {
  onNext: () => void;
  onSkipDock: () => void;
  onBack?: () => void;
  onPhaseChange?: (phase: ObsPhase) => void;
  /** Inside a page, not the first-run wizard: no Back button, and a failure goes to onFailure. */
  embedded?: boolean;
  onFailure?: (reason: string) => void;
  /** Embedded only: a change starts the automatic setup again. */
  retrySignal?: number;
}) {
  const [phase, setPhase] = useState<ObsPhase>("default");
  const [message, setMessage] = useState("Preparing OBS Studio…");
  const [completed, setCompleted] = useState(0);
  const [activity, setActivity] = useState<ObsActivity>("unknown");
  const [notice, setNotice] = useState("");
  const [failReason, setFailReason] = useState("");
  const [dockInstalled, setDockInstalled] = useState(false);

  // Blocks a second setup run while one is going, and stops runs that were cancelled.
  const busyRef = useRef(false);
  const cancelledRef = useRef(false);
  // The setup step showing now, so a failure can say where it stopped.
  const stepRef = useRef("");

  useEffect(() => {
    onPhaseChange?.(phase);
    return () => onPhaseChange?.("default");
  }, [phase, onPhaseChange]);

  // A failure shows the manual screen in the wizard. On a page it goes back to the Connect button
  // and tells the page, which opens its own Advanced setup.
  const embeddedRef = useRef(embedded);
  const onFailureRef = useRef(onFailure);
  embeddedRef.current = embedded;
  onFailureRef.current = onFailure;
  const failWith = useCallback((reason: string) => {
    trackProblem("obs_setup", reason, { step: stepRef.current });
    setFailReason(reason);
    if (embeddedRef.current) {
      onFailureRef.current?.(reason);
      setPhase("default");
    } else {
      setPhase("failed");
    }
  }, []);

  useEffect(() => () => { cancelledRef.current = true; }, []);

  const progress = Math.round((completed / OBS_SETUP_STEPS) * 100);

  const step = (index: number, text: string) => {
    stepRef.current = text;
    setCompleted(index);
    setMessage(text);
  };

  /** The whole setup, one real operation at a time. */
  const runAutoSetup = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    cancelledRef.current = false;
    setNotice("");
    setFailReason("");
    setPhase("working");
    try {
      step(0, "Preparing OBS Studio…");
      const info = await obsDetect();
      const manualReason = obsManualReason(info);
      if (manualReason) {
        failWith(manualReason);
        return;
      }
      if (!info.installed) {
        setPhase("not-installed");
        return;
      }
      if (info.running) {
        // OBS was opened again before we started: ask again instead of editing its files.
        setNotice("OBS is open again. Close it to continue.");
        setPhase("confirm-close");
        setActivity("unknown");
        return;
      }

      step(1, "Installing MakeChurchEazy dock…");
      // OBS is closed, so the plugin goes in before OBS ever starts and OBS loads it at launch.
      const installed = await installObsBridge();
      const confirmed = await getObsBridgeStatus();
      if (!installed.installed || !confirmed.installed || confirmed.version !== MCE_OBS_BRIDGE_VERSION) {
        throw new Error("We could not add the MakeChurchEazy dock to OBS.");
      }

      step(2, "Configuring WebSocket…");
      const websocket = await obsEnableWebsocket();
      const usedPassword = websocket.password ?? "";

      step(3, "Opening OBS Studio…");
      await obsLaunch();

      step(4, "Connecting to OBS…");
      const url = `ws://localhost:${websocket.port}`;
      const probe = await waitForObsReady(url, usedPassword || undefined, cancelledRef, (text) => setMessage(text));
      if (cancelledRef.current) return;
      step(5, "Verifying connection…");

      // OBS is fully started, so the app's own connection will not hit "not ready" errors.
      let appConnected = false;
      for (let i = 0; i < 5 && !appConnected; i += 1) {
        try {
          await obsService.connect(url, usedPassword || undefined);
        } catch {
          // try again below
        }
        appConnected = obsService.isConnected;
        if (!appConnected) await new Promise((r) => setTimeout(r, 1500));
      }
      if (!appConnected) throw new Error("OBS is open, but the app could not connect to it.");
      await persistOBSWebSocketConfig(url, usedPassword || undefined, true);
      const dockLoaded = probe.bridgeLoaded;
      if (!dockLoaded) throw new Error("OBS started, but did not load the MakeChurchEazy dock.");
      setDockInstalled(dockLoaded);

      setCompleted(OBS_SETUP_STEPS);
      trackObsConnectedBackend();
      trackObsSetupCompleted("automatic", dockLoaded);
      fireMilestone("firstDesktopLoginAt");
      track("onboarding_obs_auto_setup", { ok: true, dock: dockLoaded });
      setPhase("success");
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err || "");
      track("onboarding_obs_auto_setup", { ok: false });
      failWith(friendlyObsError(reason));
    } finally {
      busyRef.current = false;
    }
  }, [failWith]);

  /** "Connect to OBS": decide whether OBS needs closing first. */
  const start = useCallback(async () => {
    if (busyRef.current) return;
    setNotice("");
    stepRef.current = "Checking OBS Studio…";
    setMessage("Checking OBS Studio…");
    setCompleted(0);
    setPhase("working");
    try {
      const info = await obsDetect();
      const manualReason = obsManualReason(info);
      if (manualReason) {
        failWith(manualReason);
        return;
      }
      if (!info.installed) {
        trackProblem("obs_setup", "OBS is not installed on this computer", { step: stepRef.current });
        setPhase("not-installed");
        return;
      }
      if (!info.running) {
        void runAutoSetup();
        return;
      }
      setActivity(await checkObsActivity());
      setPhase("confirm-close");
    } catch (err) {
      failWith(friendlyObsError(err instanceof Error ? err.message : ""));
    }
  }, [runAutoSetup, failWith]);

  const closeForMe = useCallback(async () => {
    setMessage("Closing OBS Studio…");
    setCompleted(0);
    setPhase("working");
    try {
      const closed = await obsCloseGracefully();
      if (!closed) {
        trackProblem("obs_setup", "OBS did not close when the app asked it to", { step: "Closing OBS Studio…" });
        setNotice("OBS did not close. It may be asking to save something. Close it yourself, then continue.");
        setActivity("unknown");
        setPhase("confirm-close");
        return;
      }
      void runAutoSetup();
    } catch (err) {
      setNotice(friendlyObsError(err instanceof Error ? err.message : ""));
      setActivity("unknown");
      setPhase("confirm-close");
    }
  }, [runAutoSetup]);

  // "I'll close it myself": watch for OBS closing, then carry on without another click.
  useEffect(() => {
    if (phase !== "waiting-close") return;
    let stopped = false;
    const timer = window.setInterval(() => {
      void obsDetect().then((info) => {
        if (stopped || info.running) return;
        stopped = true;
        void runAutoSetup();
      }).catch(() => { /* try again on the next tick */ });
    }, 1500);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [phase, runAutoSetup]);

  // The page around the embedded flow asks for another try ("Try again" in its Advanced setup).
  const lastRetryRef = useRef(retrySignal);
  useEffect(() => {
    if (lastRetryRef.current === retrySignal) return;
    lastRetryRef.current = retrySignal;
    void start();
  }, [retrySignal, start]);

  const logos = (
    <div className="ob-obs-logos" aria-hidden="true">
      <span className="ob-obs-logo"><img src="/logos/make_church_easy_icon.png" alt="" /></span>
      <span className="ob-obs-dots"><i /><i /><i /></span>
      <span className="ob-obs-logo"><img src={OBS_LOGO_BASE64} alt="" /></span>
    </div>
  );

  if (phase === "failed") {
    return (
      <div className="ob-obs-fade">
        <ObsAdvancedSetup
          failure={failReason}
          onRetry={() => void start()}
          onDone={() => {
            setDockInstalled(true);
            setPhase("success");
          }}
          onBack={onBack}
          onSkip={onNext}
        />
      </div>
    );
  }

  if (phase === "success") {
    return (
      <ObsSuccessScreen dockInstalled={dockInstalled} onContinue={dockInstalled ? onSkipDock : onNext} />
    );
  }

  return (
    <div className="ob-card ob-obs-center ob-obs-fade" key={phase}>
      {logos}

      {phase === "default" && (
        <>
          <h1 className="ob-card-title">Connect to OBS Studio</h1>
          <p className="ob-card-subtitle">
            We&apos;ll set up the MakeChurchEazy dock and connect to OBS automatically.
          </p>
          <div className="ob-obs-actions">
            <button className="ob-btn ob-btn--primary ob-obs-main-btn" onClick={() => void start()} title="Connect to OBS">
              <PlugZap size={16} aria-hidden="true" />
              <span>Connect to OBS</span>
            </button>
            <p className="ob-obs-hint">If OBS is open, we&apos;ll ask before closing it.</p>
            {!embedded && onBack && (
              <button className="ob-btn ob-btn--ghost" onClick={onBack} title="Go back">Back</button>
            )}
          </div>
        </>
      )}

      {phase === "confirm-close" && (
        <>
          <h1 className="ob-card-title">OBS Studio is open</h1>
          <p className="ob-card-subtitle">
            {activity === "idle"
              ? "OBS needs to close briefly to complete setup. We’ll reopen it automatically when we’re done."
              : activity === "busy"
                ? "OBS is recording or streaming right now, so we won’t close it. Stop it and close OBS yourself, and we’ll carry on."
                : "We couldn’t check whether OBS is recording or streaming, so please close it yourself. We’ll carry on as soon as it is closed."}
          </p>
          {notice && <div className="ob-status-error-banner"><AlertTriangle size={14} /><span>{notice}</span></div>}
          <div className="ob-obs-actions">
            {activity === "idle" && (
              <button className="ob-btn ob-btn--primary ob-obs-main-btn" onClick={() => void closeForMe()} title="Close OBS for me">
                Close OBS for me
              </button>
            )}
            <button
              className={`ob-btn ${activity === "idle" ? "ob-btn--secondary" : "ob-btn--primary"} ob-obs-main-btn`}
              onClick={() => setPhase("waiting-close")}
              title="I'll close it myself"
            >
              I&apos;ll close it myself
            </button>
            <button className="ob-btn ob-btn--ghost" onClick={() => { setNotice(""); setPhase("default"); }} title="Cancel">
              Cancel
            </button>
          </div>
        </>
      )}

      {phase === "waiting-close" && (
        <>
          <h1 className="ob-card-title">Waiting for OBS to close</h1>
          <p className="ob-card-subtitle">
            Close OBS Studio (quit it, not just the window). We&apos;ll continue the moment it is closed.
          </p>
          <Loader2 size={22} className="ob-obs-spin" />
          <div className="ob-obs-actions">
            <button className="ob-btn ob-btn--ghost" onClick={() => setPhase("default")} title="Cancel">Cancel</button>
          </div>
        </>
      )}

      {phase === "working" && (
        <>
          <h1 className="ob-card-title">Setting up OBS Studio</h1>
          <Loader2 size={26} className="ob-obs-spin" />
          <p className="ob-obs-status" role="status" aria-live="polite">{message}</p>
          <div className="ob-obs-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="ob-obs-progress__fill" style={{ width: `${Math.max(progress, 4)}%` }} />
          </div>
        </>
      )}

      {phase === "not-installed" && (
        <>
          <h1 className="ob-card-title">OBS Studio is not installed</h1>
          <p className="ob-card-subtitle">
            MakeChurchEazy works with OBS Studio, which is free. Install it, then come back and press Check again.
          </p>
          <div className="ob-obs-actions">
            <button
              className="ob-btn ob-btn--primary ob-obs-main-btn"
              onClick={() => void openUrl(OBS_DOWNLOAD_URL).catch(() => window.open(OBS_DOWNLOAD_URL, "_blank", "noopener,noreferrer"))}
              title="Download OBS Studio"
            >
              <Download size={15} /> <span>Download OBS Studio</span>
            </button>
            <button className="ob-btn ob-btn--secondary ob-obs-main-btn" onClick={() => void start()} title="Check again">
              Check again
            </button>
            <button className="ob-btn ob-btn--ghost" onClick={() => setPhase("default")} title="Back">Back</button>
          </div>
        </>
      )}
    </div>
  );
}

