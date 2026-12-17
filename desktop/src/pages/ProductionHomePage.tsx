import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";
import { obsService, type ConnectionStatus } from "../services/obsService";
import { confirmStopVoiceBibleForPresentation } from "../services/voiceBiblePresentationGuard";
import { OnboardingResumeBanner } from "./OnboardingPage";
import { getPreferredWorkspace, type PreferredWorkspace } from "../services/workspacePreference";
import MovePluginInstallModal from "../components/MovePluginInstallModal";
import {
  ensureMoveTransition,
  getObsMovePluginStatus,
  installObsMovePlugin,
  isMceBridgeLoaded,
  isMovePluginLoaded,
  shouldRefreshMceBridge,
} from "../services/obsMovePlugin";
import DashboardFeatureDeck from "../components/DashboardFeatureDeck";
import DashboardHeader from "../components/DashboardHeader";
import LiveHelpBanner from "../components/LiveHelpBanner";
import BroadcastHowItWorksModal from "../components/BroadcastHowItWorksModal";

// ── Helpers ────────────────────────────────────────────────────────────────

function getGreetingKey(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "dashboard.greeting.morning";
  if (hour < 17) return "dashboard.greeting.afternoon";
  return "dashboard.greeting.evening";
}

const GREETING_TITLES = /^(pastor|pst\.?|dr\.?|rev\.?|reverend|bishop|apostle|prophet|prophetess|evangelist|elder|minister|mr\.?|mrs\.?|ms\.?)$/i;

/**
 * The name used in the greeting: the signed-in person's own name from their account
 * (the one they signed up with). The church profile (church name, main pastor) is a
 * different thing and is never used here, because the person using the app is not
 * always the pastor.
 */
function getGreetingName(accountName: string | undefined | null): string {
  const parts = String(accountName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length > 1 && GREETING_TITLES.test(parts[0])) return `${parts[0]} ${parts[1]}`;
  return parts[0];
}

// ── Monthly Usage Widget ────────────────────────────────────────────────────



// ── Remote Presentation Status ─────────────────────────────────────────────



// ── Main Dashboard Component ───────────────────────────────────────────────

export default function ProductionHomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  // Re-read on mount: coming back from the setup page remounts this one.
  const workspace = useMemo<PreferredWorkspace | null>(() => getPreferredWorkspace(), []);
  const [showMovePluginPrompt, setShowMovePluginPrompt] = useState(false);
  const [showHowItWorksModal, setShowHowItWorksModal] = useState(false);
  const moveTransitionEnsureAttempt = useRef(false);

  // ── Who is signed in (greeting) ──
  const greetingName = useMemo(() => getGreetingName(user?.name), [user?.name]);
  const greetingKey = useMemo(() => getGreetingKey(), []);

  // ── OBS ──
  const [obsStatus, setObsStatus] = useState<ConnectionStatus>(
    obsService.status,
  );

  // ── Load initial data ──
  useEffect(() => {
    // OBS
    setObsStatus(obsService.status);

  }, [user]);

  // Older installations and users who skipped onboarding still get the
  // bundled Move plugin offer from the dashboard.
  useEffect(() => {
    let active = true;
    getObsMovePluginStatus()
      .then(async (status) => {
        if (active && status.bundled && status.bridgeBundled && (!status.installed || !status.bridgeInstalled)) {
          setShowMovePluginPrompt(true);
        }
        // An older bridge is refreshed quietly so the built-in OBS dock arrives
        // without another prompt; it loads the next time OBS starts.
        if (active && shouldRefreshMceBridge(status)) {
          try {
            status = await installObsMovePlugin();
          } catch (err) {
            console.warn("[OBS] Could not refresh the MakeChurchEazy OBS bridge:", err);
          }
        }
        if (active && status.installed && status.bridgeInstalled && obsService.isConnected) {
          const [moveLoaded, bridgeLoaded] = await Promise.all([
            isMovePluginLoaded(),
            isMceBridgeLoaded(),
          ]);
          if (moveLoaded && bridgeLoaded) {
            void ensureMoveTransition();
          }
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, []);

  // Apply the bridge once after OBS becomes available. This keeps the setup
  // automatic without repeatedly replacing a transition during normal use.
  useEffect(() => {
    if (obsStatus !== "connected" || moveTransitionEnsureAttempt.current) return;
    moveTransitionEnsureAttempt.current = true;
    getObsMovePluginStatus()
      .then(async (status) => {
        if (status.installed && status.bridgeInstalled) {
          await ensureMoveTransition();
        }
      })
      .catch(() => { });
  }, [obsStatus]);

  // ── Subscribe to OBS status ──
  useEffect(() => {
    const unsub = obsService.onStatusChange((status) => {
      setObsStatus(status);
    });
    return unsub;
  }, []);

  // ── Actions ──
  const handleNavigate = useCallback(
    (path: string) => {
      if (!confirmStopVoiceBibleForPresentation(path)) return;
      navigate(path);
    },
    [navigate],
  );

  // A chip opens the place that can actually get you running, rather than flipping
  // a preference under you: OBS and vMix need connecting and their setup page does
  // that, and Studio Mode needs nothing, so it opens the Studio itself.
  const handleChooseWorkspace = useCallback((next: PreferredWorkspace) => {
    navigate(next === "studio" ? "/studio" : `/setup?software=${next}`);
  }, [navigate]);

  return (
    <div className="app-page__inner app-page__inner--wide">
      <OnboardingResumeBanner />

      <DashboardHeader
        greeting={t(greetingKey)}
        userName={greetingName}
        workspace={workspace}
        obsConnected={obsStatus === "connected"}
        onChooseWorkspace={handleChooseWorkspace}
        onNavigate={handleNavigate}
        onOpenTutorials={() => navigate("/tutorials")}
      />

      {/* Weekly live help on Google Meet: open on every visit. */}
      <LiveHelpBanner />

      {/* The main features, all visible without scrolling; Verse AI first and largest. */}
      <DashboardFeatureDeck
        onOpenVerseAi={() => handleNavigate("/speech-to-scripture")}
        onOpenTranscripts={() => navigate("/transcripts")}
        onOpenStudio={() => handleNavigate("/studio")}
        onOpenWorship={() => navigate("/resources?tab=worship")}
        onOpenGraphics={() => navigate("/broadcast-graphics")}
        onOpenBroadcast={() => navigate("/broadcast")}
        onHowItWorks={() => setShowHowItWorksModal(true)}
      />

      <BroadcastHowItWorksModal
        open={showHowItWorksModal}
        onClose={() => setShowHowItWorksModal(false)}
        onOpenUpgrade={() => navigate("/credits")}
      />

      {showMovePluginPrompt && (
        <MovePluginInstallModal onClose={() => setShowMovePluginPrompt(false)} />
      )}
    </div>
  );
}
