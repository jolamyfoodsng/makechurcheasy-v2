/**
 * OnboardingPage — Desktop onboarding wizard for MakeChurchEazy.
 *
 * Flow: Choose workspace → Connect OBS (when selected) → Install Dock → Dashboard
 *
 * Every step fires a milestone to the backend.
 * Persisted in localStorage so future launches skip straight to dashboard.
 */

import { useTranslation } from "react-i18next";
import { useState, useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Copy,
  Check,
  ChevronRight,
  Loader2,
  AlertTriangle,
  LogOut,
  Church,
} from "../components/icons/NativeIcons";
import { ChurchMark, VmixMark } from "../components/icons/AppMarks";
import PreAppSupport from "../components/PreAppSupport";
import { OBS_LOGO_BASE64 } from "../assets/obsLogoBase64";
import { obsService } from "../services/obsService";
import { useDockBaseUrl } from "../services/overlayUrl";
import {
  getObsBridgeStatus,
  installObsBridge,
  isMceBridgeLoaded,
  MCE_OBS_BRIDGE_VERSION,
} from "../services/obsBridgePlugin";
import { getDeviceId } from "../services/authService";
import { useAuth } from "../contexts/AuthContext";
import { track } from "../services/analytics";
import {
  trackEvent as trackProductEvent,
} from "../services/tracking";
import { trackObsDockInstalled, trackProblem } from "@/services/activityTracking";
import { ObsConnectFlow, type ObsPhase } from "../components/ObsConnectFlow";
import { fireMilestone } from "../services/onboardingMilestone";
import {
  completeWorkspaceOnboarding,
  isOnboardingCompleted,
  markStudioWelcomePending,
  setPreferredWorkspace,
  type PreferredWorkspace,
} from "../services/workspacePreference";
import { openVmixDockWindow } from "../services/vmixDockWindow";
import "./OnboardingPage.css";

/* ── Constants ── */
const STORAGE_KEY = "mce-onboarding-complete";
const STEP_KEY = "mce-onboarding-step";
const FLOW_VERSION_KEY = "mce-onboarding-flow-version";
const FLOW_VERSION = 5;
const TOTAL_STEPS = 3;

const API_BASE =
  import.meta.env.VITE_AUTH_API_URL ||
  "https://api.makechurcheazy.com";

const STEP_NAMES = [
  "Workspace",
  "OBS Connection",
  "OBS Docks",
];

/* ── Helpers ── */
function readLocalValue(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeLocalValue(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* Onboarding can continue for this session. */ }
}

function removeLocalValue(key: string): void {
  try { localStorage.removeItem(key); } catch { /* Ignore unavailable browser storage. */ }
}

function readSessionValue(key: string): string | null {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

function writeSessionValue(key: string, value: string): void {
  try { sessionStorage.setItem(key, value); } catch { /* Analytics must not block setup. */ }
}

function isOnboardingComplete(): boolean {
  return isOnboardingCompleted();
}

function getSavedStep(): number {
  const raw = readLocalValue(STEP_KEY);
  let savedStep = 1;
  if (raw != null) {
    const n = parseInt(raw, 10);
    if (n >= 1) savedStep = n;
  }

  // Migrate earlier flow versions
  const savedVersion = parseInt(
    readLocalValue(FLOW_VERSION_KEY) || "1",
    10,
  );
  if (raw != null && savedVersion < 2 && savedStep >= 3) {
    savedStep += 1;
  }
  if (raw != null && savedVersion < 3 && savedStep >= 3) {
    savedStep = savedStep === 3 ? 3 : savedStep - 1;
  }
  if (raw != null && savedVersion < 4 && savedStep >= 4) {
    savedStep = 4;
  }

  const normalizedStep = Math.min(savedStep, TOTAL_STEPS);
  writeLocalValue(FLOW_VERSION_KEY, String(FLOW_VERSION));
  writeLocalValue(STEP_KEY, String(normalizedStep));
  return normalizedStep;
}

function saveStep(step: number) {
  writeLocalValue(STEP_KEY, String(step));
  writeLocalValue(FLOW_VERSION_KEY, String(FLOW_VERSION));
}

function completeOnboarding() {
  completeWorkspaceOnboarding();
  removeLocalValue(STORAGE_KEY + "-theme-id");

  // Guard: ensure backend complete endpoint is called only once
  if (readLocalValue(STORAGE_KEY + "-api-reported") === "true") {
    return;
  }
  writeLocalValue(STORAGE_KEY + "-api-reported", "true");

  try {
    const deviceId = getDeviceId();
    fetch(`${API_BASE}/api/onboarding/complete`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(deviceId ? { "X-Device-Id": deviceId } : {}),
      },
      body: JSON.stringify({
        timezone:
          Intl.DateTimeFormat().resolvedOptions().timeZone || "(GMT+00:00) UTC",
      }),
    }).catch(() => { });
  } catch {
    // Not critical
  }
}


/* ── Resume Banner (exported for dashboard) ── */
export function OnboardingResumeBanner() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (isOnboardingComplete()) return null;

  const step = getSavedStep();
  const remaining = TOTAL_STEPS - step + 1;

  return (
    <div
      className="ob-resume-banner"
      onClick={() => navigate("/onboarding")}
    >
      <AlertTriangle size={16} />
      <span className="ob-resume-text">{t("home.resume.completeSetup")}</span>
      <span className="ob-resume-steps">
        {t("home.resume.stepsRemaining", { count: remaining })}
      </span>
      <ChevronRight size={14} className="ob-resume-arrow" />
    </div>
  );
}

/** How wide the OBS step is: a small box, except for the manual steps and the success screen. */
const OBS_LAYOUT: Partial<Record<ObsPhase, string>> = {
  failed: " ob-layout--obs-manual",
  success: " ob-layout--obs-success",
};

/* ── Main Component ── */
export default function OnboardingPage() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(() => getSavedStep());
  const [showSkipModal, setShowSkipModal] = useState(false);
  const [obsPhase, setObsPhase] = useState<ObsPhase>("default");

  const goNext = useCallback(() => {
    if (step < TOTAL_STEPS) {
      const next = step + 1;
      setStep(next);
      saveStep(next);
      track("onboarding_step_completed", {
        step: STEP_NAMES[next - 1] ?? String(next),
      });
      trackProductEvent("onboarding_step_completed", {
        step: STEP_NAMES[next - 1] ?? String(next),
      });
    }
  }, [step]);

  const goPrev = useCallback(() => {
    if (step > 1) {
      const prev = step - 1;
      setStep(prev);
      saveStep(prev);
    }
  }, [step]);

  const hasFinishedRef = useRef(false);

  const finish = useCallback(() => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;

    const alreadyReported = readLocalValue("mce-onboarding-completed-reported") === "true";
    if (!alreadyReported) {
      writeLocalValue("mce-onboarding-completed-reported", "true");
      fireMilestone("desktopOnboardingCompletedAt");
      track("onboarding_completed");
      trackProductEvent("onboarding_completed");
    }
    completeOnboarding();
    navigate("/", { replace: true });
  }, [navigate]);

  // The last step (or a dock that is already in OBS) goes straight to the dashboard. The step
  // names below are only for usage reports, which still count a finished setup as "Ready".
  const finishAfter = useCallback((stepName: string) => {
    if (hasFinishedRef.current) return;
    track("onboarding_step_completed", { step: stepName });
    trackProductEvent("onboarding_step_completed", { step: stepName });
    finish();
  }, [finish]);

  const skip = useCallback(() => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;

    const alreadyReported = readLocalValue("mce-onboarding-completed-reported") === "true";
    if (!alreadyReported) {
      writeLocalValue("mce-onboarding-completed-reported", "true");
      track("onboarding_skipped");
      trackProductEvent("onboarding_skipped");
    }
    completeOnboarding();
    navigate("/", { replace: true });
  }, [navigate]);

  const chooseWorkspace = useCallback((choice: PreferredWorkspace) => {
    setPreferredWorkspace(choice);
    if (choice === "obs") {
      setStep(2);
      saveStep(2);
      track("onboarding_step_completed", { step: "Workspace" });
      trackProductEvent("onboarding_step_completed", { step: "Workspace" });
      return;
    }

    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;
    if (choice === "vmix") {
      // The Dock window and the setup page behind it both show the vMix steps
      // for this church's plan, so first-time setup ends here.
      const alreadyReported = readLocalValue("mce-onboarding-completed-reported") === "true";
      if (!alreadyReported) {
        writeLocalValue("mce-onboarding-completed-reported", "true");
        fireMilestone("desktopOnboardingCompletedAt");
        track("onboarding_completed", { workspace: "vmix" });
        trackProductEvent("onboarding_completed", { workspace: "vmix" });
      }
      completeOnboarding();
      navigate("/setup?software=vmix", { replace: true });
      void openVmixDockWindow().catch((error) => {
        console.warn("[Onboarding] Could not open the vMix Dock:", error);
        trackProblem("vmix_dock", error, { step: "Opening the vMix Dock window" });
      });
      return;
    }
    markStudioWelcomePending();
    const alreadyReported = readLocalValue("mce-onboarding-completed-reported") === "true";
    if (!alreadyReported) {
      writeLocalValue("mce-onboarding-completed-reported", "true");
      fireMilestone("desktopOnboardingCompletedAt");
      track("onboarding_completed", { workspace: "studio" });
      trackProductEvent("onboarding_completed", { workspace: "studio" });
    }
    completeOnboarding();
    navigate("/studio", { replace: true });
  }, [navigate]);

  useEffect(() => {
    const startedKey = "mce-onboarding-started-reported";
    if (!readSessionValue(startedKey) && !readLocalValue(STORAGE_KEY)) {
      writeSessionValue(startedKey, "true");
      track("onboarding_started");
      trackProductEvent("onboarding_started");
      fireMilestone("desktopOnboardingStartedAt");
    }
  }, []);

  return (
    <div className="ob-root">
      {/* Integrated Header Bar */}
      <header className="ob-navbar">
        <div className="ob-navbar-brand">
          <div className="ob-brand-badge">
            <Church size={14} />
          </div>
          <div className="ob-brand-info">
            <span className="ob-brand-name">MakeChurchEazy</span>
            <span className="ob-brand-sub">Setup Guide</span>
          </div>
        </div>

        {step === 1 ? (
          <div className="ob-workspace-progress">Step 1 of 2 <span>·</span> Workspace setup</div>
        ) : <nav className="ob-step-nav" aria-label="Setup steps">
          {STEP_NAMES.map((name, i) => {
            const s = i + 1;
            const isDone = s < step;
            const isActive = s === step;
            return (
              <div
                key={i}
                className={`ob-nav-item${isActive ? " is-active" : ""}${isDone ? " is-done" : ""}`}
              >
                <span className="ob-nav-num">
                  {isDone ? <Check size={11} strokeWidth={3} /> : s}
                </span>
                <span className="ob-nav-label">{name}</span>
                {i < STEP_NAMES.length - 1 && <span className="ob-nav-divider" />}
              </div>
            );
          })}
        </nav>}

        <div className="ob-navbar-actions">
          <button
            type="button"
            className="ob-logout-btn"
            onClick={logout}
            title="Log out"
            aria-label="Log out"
          >
            <LogOut size={13} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </header>

      {/* Content */}
      <div className="ob-content">
        <div className={`ob-layout${step === 1 ? " ob-layout--choose" : ""}${step === 2 ? OBS_LAYOUT[obsPhase] ?? " ob-layout--obs-center" : ""}`}>
          <main className="ob-step-stage">
            {step === 1 && <StepChooseWorkspace onChoose={chooseWorkspace} />}
            {step === 2 && (
              <ObsConnectFlow onNext={goNext} onSkipDock={() => finishAfter("OBS Docks")} onBack={goPrev} onPhaseChange={setObsPhase} />
            )}
            {step === 3 && (
              <StepInstallDock onNext={() => finishAfter("Ready")} onBack={goPrev} />
            )}
          </main>
        </div>
      </div>

      {/* The first step has its own line of help. */}
      {step !== 1 && <PreAppSupport />}

      {/* Skip modal */}
      {showSkipModal && (
        <div
          className="ob-modal-overlay"
          onClick={() => setShowSkipModal(false)}
        >
          <div className="ob-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Skip Setup?</h3>
            <p>
              Some features may not work until setup is completed. You can
              resume setup later from the dashboard.
            </p>
            <div className="ob-modal-actions">
              <button
                className="ob-btn ob-btn--ghost"
                onClick={() => setShowSkipModal(false)}
                title="Continue">
                Continue Setup
              </button>
              <button className="ob-btn ob-btn--primary" onClick={skip} title="Skip">
                Skip for Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   Step 1 — Choose a workspace
   ══════════════════════════════════════════════════════════════ */

function StepChooseWorkspace({ onChoose }: { onChoose: (workspace: PreferredWorkspace) => void }) {
  return (
    <section className="ob-choose" aria-labelledby="ob-choose-title">
      <div className="ob-choose__intro">
        <h1 id="ob-choose-title">Which app do you use?</h1>
        <p>Choose where you want to show Bible verses and worship lyrics.</p>
      </div>
      <div className="ob-choose__options">
        <article className="ob-choose__option ob-choose__option--main">
          <div className="ob-choose__name">
            <img className="ob-choose__obs" src={OBS_LOGO_BASE64} alt="" />
            <h2>OBS Studio</h2>
          </div>
          <p className="ob-choose__lead">Show verses and lyrics directly inside OBS.</p>
          <p className="ob-choose__point"><Check size={24} aria-hidden="true" /> MCE creates your scenes and sources for you.</p>
          <button type="button" className="ob-btn ob-btn--primary ob-choose__btn" onClick={() => onChoose("obs")}>
            Set up OBS <ArrowRight size={24} aria-hidden="true" />
          </button>
        </article>
        <article className="ob-choose__option">
          <div className="ob-choose__name">
            <VmixMark size={44} brand />
            <h2>vMix</h2>
          </div>
          <p>Show verses and lyrics over your vMix cameras.</p>
          <button type="button" className="ob-btn ob-btn--secondary ob-choose__btn" onClick={() => onChoose("vmix")}>
            Set up vMix <ArrowRight size={18} aria-hidden="true" />
          </button>
        </article>
        <article className="ob-choose__option">
          <div className="ob-choose__name">
            <ChurchMark height={48} />
            <h2>MakeChurchEazy Studio</h2>
          </div>
          <p>Present without OBS or vMix.</p>
          <button type="button" className="ob-btn ob-btn--secondary ob-choose__btn" onClick={() => onChoose("studio")}>
            Open Studio <ArrowRight size={18} aria-hidden="true" />
          </button>
        </article>
      </div>
      <PreAppSupport inline />
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════
   Step 3 — Add MakeChurchEazy to OBS (built-in dock)
   ══════════════════════════════════════════════════════════════ */

type DockInstallState = "checking" | "not-installed" | "installing" | "restart" | "ready" | "unavailable";

/**
 * Installs the MakeChurchEazy OBS plugin, which adds "MakeChurchEazy" to OBS's
 * Docks menu (Verse AI is inside it). OBS only loads plugins when it starts,
 * so after installing, the user restarts OBS and ticks the dock. Pasting links into
 * Custom Browser Docks stays available as a fallback.
 */
function StepInstallDock({
  onNext,
  onBack,
}: {
  onNext: () => void;
  onBack: () => void;
}) {
  const [state, setState] = useState<DockInstallState>("checking");
  const [error, setError] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [copied, setCopied] = useState<"dock" | null>(null);
  // After installing while OBS is open, the running OBS still has the old plugin
  // loaded, so "ready" waits until OBS has restarted (disconnected, then back).
  const needsObsRestart = useRef(false);
  const base = useDockBaseUrl();
  const dockUrl = `${base}/dock`;

  const refresh = useCallback(async () => {
    const status = await getObsBridgeStatus();
    if (!status.bundled) {
      setState("unavailable");
      setShowManual(true);
      return;
    }
    const current = status.installed && status.version === MCE_OBS_BRIDGE_VERSION;
    if (!current) {
      setState((prev) => (prev === "installing" ? prev : "not-installed"));
      return;
    }
    if (!needsObsRestart.current && (await isMceBridgeLoaded())) {
      setState("ready");
      return;
    }
    setState("restart");
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Watch OBS restart: a disconnect after installing means OBS was closed, and the
  // next connection will have loaded the new plugin.
  useEffect(() => {
    return obsService.onStatusChange((next) => {
      if (next === "disconnected" || next === "error") needsObsRestart.current = false;
      if (next === "connected") void refresh();
    });
  }, [refresh]);

  // While waiting for the restart, check again every few seconds.
  useEffect(() => {
    if (state !== "restart") return;
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [state, refresh]);

  const install = async () => {
    setError("");
    setState("installing");
    try {
      needsObsRestart.current = obsService.isConnected;
      await installObsBridge();
      track("onboarding_obs_plugin_installed", {});
      trackObsDockInstalled();
      setState("restart");
      void refresh();
    } catch (err) {
      needsObsRestart.current = false;
      trackProblem("obs_dock", err || "Could not install the OBS plugin.", { step: "Installing the dock in OBS" });
      setError(err instanceof Error ? err.message : String(err || "Could not install the OBS plugin."));
      setState("not-installed");
    }
  };

  const copyUrl = async (url: string, which: "dock") => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(which);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard not available; the link is still selectable in the box.
    }
  };

  const installed = state === "restart" || state === "ready";
  const pill =
    state === "ready"
      ? { tone: "connected", label: "Ready" }
      : state === "restart"
        ? { tone: "checking", label: "Restart OBS" }
        : state === "installing" || state === "checking"
          ? { tone: "checking", label: state === "installing" ? "Installing" : "Checking" }
          : state === "unavailable"
            ? { tone: "disconnected", label: "Add by hand" }
            : { tone: "disconnected", label: "Not installed" };

  return (
    <div className="ob-card">
      <div className="ob-card-header">
        <div>
          <h1 className="ob-card-title">Add MakeChurchEazy to OBS</h1>
          <p className="ob-card-subtitle">
            {state === "unavailable"
              ? "Add the Dock to OBS's Docks menu."
              : "Puts the Dock in OBS's Docks menu. Nothing to copy or paste."}
          </p>
        </div>
        <div className={`ob-status-pill ob-status-pill--${pill.tone}`}>
          <span className="ob-status-dot" />
          <span>{pill.label}</span>
        </div>
      </div>

      {state !== "unavailable" && (
        <ol className="ob-dock-steps">
          <li className={`ob-dock-step${installed ? " ob-dock-step--done" : ""}`}>
            <span className="ob-dock-step__num">{installed ? <Check size={13} /> : 1}</span>
            <div className="ob-dock-step__body">
              <p className="ob-dock-step__title">Install the MakeChurchEazy OBS plugin</p>
              <p className="ob-dock-step__text">Adds the MakeChurchEazy dock to OBS for this computer.</p>
            </div>
            {!installed && (
              <button
                className="ob-btn ob-btn--primary"
                onClick={() => void install()}
                disabled={state === "installing" || state === "checking"}
                title="Install the OBS plugin"
              >
                {state === "installing" ? <Loader2 size={14} className="ob-dock-spin" /> : null}
                <span>{state === "installing" ? "Installing…" : "Install"}</span>
              </button>
            )}
          </li>
          <li className={`ob-dock-step${state === "ready" ? " ob-dock-step--done" : ""}`}>
            <span className="ob-dock-step__num">{state === "ready" ? <Check size={13} /> : 2}</span>
            <div className="ob-dock-step__body">
              <p className="ob-dock-step__title">Restart OBS</p>
              <p className="ob-dock-step__text">
                {state === "ready"
                  ? "OBS has loaded the plugin."
                  : state === "restart"
                    ? "Close OBS and open it again. This page updates by itself when OBS is back."
                    : "OBS loads new plugins when it starts. Stop any live stream first."}
              </p>
            </div>
            {state === "restart" && <Loader2 size={16} className="ob-dock-spin ob-dock-step__wait" />}
          </li>
          <li className="ob-dock-step">
            <span className="ob-dock-step__num">3</span>
            <div className="ob-dock-step__body">
              <p className="ob-dock-step__title">
                In OBS, tick <strong>Docks → MakeChurchEazy</strong>
              </p>
              <p className="ob-dock-step__text">
                Verse AI opens from the AI button on its Bible tab.
                Drag the dock where you want it; OBS remembers.
              </p>
            </div>
          </li>
        </ol>
      )}

      {error && (
        <div className="ob-status-error-banner" role="alert">
          <AlertTriangle size={14} />
          <span>{error} You can add the dock by hand below.</span>
        </div>
      )}

      {state === "unavailable" ? (
        <div className="ob-obs-tip">
          <strong>In OBS Studio:</strong> Go to <strong>Docks → Custom Browser Docks</strong> and paste each link.
        </div>
      ) : (
        <button
          type="button"
          className="ob-dock-manual-toggle"
          onClick={() => setShowManual((open) => !open)}
          aria-expanded={showManual}
        >
          <ChevronRight size={13} className={showManual ? "ob-dock-manual-toggle__icon--open" : undefined} />
          Add the dock by hand instead
        </button>
      )}

      {showManual && (
        <div className="ob-url-cards-row">
          {state !== "unavailable" && (
            <p className="ob-dock-step__text">
              In OBS: <strong>Docks → Custom Browser Docks</strong>, paste each link, click <strong>Apply</strong>.
            </p>
          )}
          <div className="ob-url-card">
            <div className="ob-url-card-header">
              <span className="ob-url-card-title">MakeChurchEazy Dock</span>
              {copied === "dock" && (
                <span className="ob-copied-badge"><Check size={11} /> Copied</span>
              )}
            </div>
            <div className="ob-url-input-row">
              <input className="ob-url-input" readOnly value={dockUrl} />
              <button
                className="ob-btn ob-btn--primary ob-url-copy-btn"
                onClick={() => copyUrl(dockUrl, "dock")}
                title="Copy"
              >
                <Copy size={13} />
                <span>{copied === "dock" ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="ob-card-footer">
        <button className="ob-btn ob-btn--ghost" onClick={onBack} title="Go back">
          Back
        </button>
        <button className="ob-btn ob-btn--primary" onClick={onNext} title="Go to Dashboard">
          <span>{state === "ready" || state === "unavailable" ? "Go to Dashboard" : "Continue anyway"}</span>
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
