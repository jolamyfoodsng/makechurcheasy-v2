import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";
import { obsService, type ConnectionStatus } from "../services/obsService";
import { confirmStopVoiceBibleForPresentation } from "../services/voiceBiblePresentationGuard";
import { OnboardingResumeBanner } from "./OnboardingPage";
import { getPreferredWorkspace, type PreferredWorkspace } from "../services/workspacePreference";
import {
  getObsBridgeStatus,
  bridgeRemembersDockPosition,
  installObsBridge,
  shouldRefreshMceBridge,
} from "../services/obsBridgePlugin";
import ConnectSoftwareCard, { useNeedsConnection } from "../components/ConnectSoftwareCard";
import DashboardFeatureDeck from "../components/DashboardFeatureDeck";
import DashboardHeader from "../components/DashboardHeader";
import LiveHelpBanner from "../components/LiveHelpBanner";
import TrialPlanBanner from "../components/TrialPlanBanner";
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
  const [showHowItWorksModal, setShowHowItWorksModal] = useState(false);

  // ── Who is signed in (greeting) ──
  const greetingName = useMemo(() => getGreetingName(user?.name), [user?.name]);
  const greetingKey = useMemo(() => getGreetingKey(), []);

  // ── OBS ──
  const [obsStatus, setObsStatus] = useState<ConnectionStatus>(
    obsService.status,
  );

  const needsConnection = useNeedsConnection(workspace, obsStatus === "connected");

  // ── Load initial data ──
  useEffect(() => {
    // OBS
    setObsStatus(obsService.status);

  }, [user]);

  // An older OBS dock plugin is refreshed quietly so the built-in OBS dock arrives
  // without a prompt; it loads the next time OBS starts.
  useEffect(() => {
    let active = true;
    getObsBridgeStatus()
      .then(async (status) => {
        if (active && shouldRefreshMceBridge(status)) {
          try {
            await installObsBridge({ showDock: !bridgeRemembersDockPosition(status.version) });
          } catch (err) {
            console.warn("[OBS] Could not refresh the MakeChurchEazy OBS dock:", err);
          }
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, []);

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

      {needsConnection && <ConnectSoftwareCard workspace={workspace} onSetUp={handleChooseWorkspace} />}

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

      <TrialPlanBanner />

      <BroadcastHowItWorksModal
        open={showHowItWorksModal}
        onClose={() => setShowHowItWorksModal(false)}
        onOpenUpgrade={() => navigate("/credits")}
      />

    </div>
  );
}
