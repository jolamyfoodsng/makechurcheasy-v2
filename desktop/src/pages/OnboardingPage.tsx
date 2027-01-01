/**
 * OnboardingPage — Desktop onboarding wizard for MakeChurchEazy.
 *
 * Flow: Choose workspace → Set up OBS by hand (when selected) → Dashboard
 *
 * Every step fires a milestone to the backend.
 * Persisted in localStorage so future launches skip straight to dashboard.
 */

import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useState, useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ChevronRight,
  AlertTriangle,
  LogOut,
  Church,
} from "../components/icons/NativeIcons";
import { ChurchMark, VmixMark } from "../components/icons/AppMarks";
import PreAppSupport from "../components/PreAppSupport";
import { OBS_LOGO_BASE64 } from "../assets/obsLogoBase64";
import { getDeviceId } from "../services/authService";
import { useAuth } from "../contexts/AuthContext";
import { track } from "../services/analytics";
import {
  trackEvent as trackProductEvent,
} from "../services/tracking";
import { trackProblem } from "@/services/activityTracking";
import ObsManualSetup from "../components/ObsManualSetup";
import ObsSuccessScreen from "../components/ObsSuccessScreen";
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
const FLOW_VERSION = 6;
const TOTAL_STEPS = 2;

const API_BASE =
  import.meta.env.VITE_AUTH_API_URL ||
  "https://api.makechurcheazy.com";

const STEP_NAMES = () => [
  "Workspace",
  i18n.t("ui.setUpObs"),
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

/* ── Main Component ── */
export default function OnboardingPage() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(() => getSavedStep());
  const [showSkipModal, setShowSkipModal] = useState(false);
  const [obsDone, setObsDone] = useState(false);

  const goPrev = useCallback(() => {
    if (step > 1) {
      const prev = step - 1;
      setStep(prev);
      saveStep(prev);
    }
  }, [step]);

  const hasFinishedRef = useRef(false);

  // Saved as soon as the setup is done, so closing the app on the last screen does not start it over.
  const saveFinished = useCallback(() => {
    const alreadyReported = readLocalValue("mce-onboarding-completed-reported") === "true";
    if (!alreadyReported) {
      writeLocalValue("mce-onboarding-completed-reported", "true");
      fireMilestone("desktopOnboardingCompletedAt");
      track("onboarding_completed");
      trackProductEvent("onboarding_completed");
    }
    completeOnboarding();
  }, []);

  const finish = useCallback(() => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;
    saveFinished();
    navigate("/", { replace: true });
  }, [navigate, saveFinished]);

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
            <span className="ob-brand-sub">{t("setup.setupGuide", "Setup Guide")}</span>
          </div>
        </div>

        {step === 1 ? (
          <div className="ob-workspace-progress">{t("setup.step1Of2", "Step 1 of 2")}{" "}<span>·</span>{" "}{t("setup.workspaceSetup", "Workspace setup")}</div>
        ) : <nav className="ob-step-nav" aria-label={t("setup.setupSteps", "Setup steps")}>
          {STEP_NAMES().map((name, i) => {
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
                {i < STEP_NAMES().length - 1 && <span className="ob-nav-divider" />}
              </div>
            );
          })}
        </nav>}

        <div className="ob-navbar-actions">
          <button
            type="button"
            className="ob-logout-btn"
            onClick={logout}
            title={t("setup.logOut", "Log out")}
            aria-label={t("setup.logOut", "Log out")}
          >
            <LogOut size={13} aria-hidden="true" />
            <span>{t("setup.logOut", "Log out")}</span>
          </button>
        </div>
      </header>

      {/* Content */}
      <div className="ob-content">
        <div className={`ob-layout${step === 1 ? " ob-layout--choose" : ""}${step === 2 ? (obsDone ? " ob-layout--obs-success" : " ob-layout--obs-manual") : ""}`}>
          <main className="ob-step-stage">
            {step === 1 && <StepChooseWorkspace onChoose={chooseWorkspace} />}
            {step === 2 && (obsDone
              ? <ObsSuccessScreen onContinue={() => finishAfter("Ready")} />
              : <ObsManualSetup onDone={() => { saveFinished(); setObsDone(true); }} onBack={goPrev} onSkip={() => setShowSkipModal(true)} />)}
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
            <h3>{t("setup.skipSetup", "Skip Setup?")}</h3>
            <p>
              {t("setup.someFeaturesMayNotWorkUntilSetup", "Some features may not work until setup is completed. You can resume setup later from the dashboard.")}
            </p>
            <div className="ob-modal-actions">
              <button
                className="ob-btn ob-btn--ghost"
                onClick={() => setShowSkipModal(false)}
                title={t("setup.continue", "Continue")}>
                {t("setup.continueSetup", "Continue Setup")}
              </button>
              <button className="ob-btn ob-btn--primary" onClick={skip} title={t("setup.skip", "Skip")}>
                {t("setup.skipForNow2", "Skip for Now")}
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
  const { t } = useTranslation();
  return (
    <section className="ob-choose" aria-labelledby="ob-choose-title">
      <div className="ob-choose__intro">
        <h1 id="ob-choose-title">{t("setup.whichAppDoYouUse", "Which app do you use?")}</h1>
        <p>{t("setup.chooseWhereYouWantToShowBible", "Choose where you want to show Bible verses and worship lyrics.")}</p>
      </div>
      <div className="ob-choose__options">
        <article className="ob-choose__option ob-choose__option--main">
          <div className="ob-choose__name">
            <img className="ob-choose__obs" src={OBS_LOGO_BASE64} alt="" />
            <h2>{t("setup.obsStudio", "OBS Studio")}</h2>
          </div>
          <p className="ob-choose__lead">{t("setup.showVersesAndLyricsDirectlyInsideObs", "Show verses and lyrics directly inside OBS.")}</p>
          <p className="ob-choose__point"><Check size={24} aria-hidden="true" />{" "}{t("setup.mceCreatesYourScenesAndSourcesFor", "MCE creates your scenes and sources for you.")}</p>
          <button type="button" className="ob-btn ob-btn--primary ob-choose__btn" onClick={() => onChoose("obs")}>
            {t("setup.setUpObs", "Set up OBS")}{" "}<ArrowRight size={24} aria-hidden="true" />
          </button>
        </article>
        <article className="ob-choose__option">
          <div className="ob-choose__name">
            <VmixMark size={44} brand />
            <h2>{t("setup.vmix", "vMix")}</h2>
          </div>
          <p>{t("setup.showVersesAndLyricsOverYourVmix", "Show verses and lyrics over your vMix cameras.")}</p>
          <button type="button" className="ob-btn ob-btn--secondary ob-choose__btn" onClick={() => onChoose("vmix")}>
            {t("setup.setUpVmix", "Set up vMix")}{" "}<ArrowRight size={18} aria-hidden="true" />
          </button>
        </article>
        <article className="ob-choose__option">
          <div className="ob-choose__name">
            <ChurchMark height={48} />
            <h2>{t("setup.makechurcheazyStudio", "MakeChurchEazy Studio")}</h2>
          </div>
          <p>{t("setup.presentWithoutObsOrVmix", "Present without OBS or vMix.")}</p>
          <button type="button" className="ob-btn ob-btn--secondary ob-choose__btn" onClick={() => onChoose("studio")}>
            {t("setup.openStudio", "Open Studio")}{" "}<ArrowRight size={18} aria-hidden="true" />
          </button>
        </article>
      </div>
      <PreAppSupport inline />
    </section>
  );
}
