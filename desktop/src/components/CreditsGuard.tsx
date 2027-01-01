/**
 * CreditsGuard — checks credits before a credit-gated page opens.
 *
 * The check happens on the way in only. Once a page is open, losing the internet or running low
 * never takes it away: a live session has its own reconnect and its own credit meter. Full-access
 * users bypass this guard.
 *
 * If credits can't be read, the page stays closed until they can. It tries again by itself when the
 * internet comes back.
 */

import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ExternalLink, LogOut, WifiOff, Zap } from "./icons/NativeIcons";
import { fetchCreditsResult, isProUnlocked } from "../services/credits";
import { getDashboardUrl, openExternalUrl } from "../services/subscriptionNavigation";
import { useAuth } from "../contexts/AuthContext";
import LoadingScreen from "./LoadingScreen";
import "./CreditsGuard.css";

interface CreditsGuardProps {
  children: ReactNode;
  /** Open straight away when Verse AI is already listening, whatever the check says. */
  allowWhileListening?: boolean;
}

type GuardPhase = "loading" | "unauthorized" | "unavailable" | "blocked" | "pass";

async function checkCredits(): Promise<GuardPhase> {
  if (!navigator.onLine) return "unavailable";
  try {
    const result = await fetchCreditsResult();
    if (result.status === "unauthorized") return "unauthorized";
    if (result.status === "network_error") return "unavailable";
    return result.credits === 0 ? "blocked" : "pass";
  } catch {
    return "unavailable";
  }
}

async function isVerseAiListening(): Promise<boolean> {
  try {
    const { lmDockService } = await import("../services/lmDockService");
    const { status, reconnecting } = lmDockService.getSnapshot();
    return Boolean(reconnecting) || status === "listening" || status === "connecting" || status === "requesting-mic";
  } catch {
    return false;
  }
}

export default function CreditsGuard({ children, allowWhileListening = false }: CreditsGuardProps) {
  const { t: tr } = useTranslation();
  const [phase, setPhase] = useState<GuardPhase>("loading");
  const [attempt, setAttempt] = useState(0);
  const fullAccess = isProUnlocked();
  const { logout } = useAuth();

  useEffect(() => {
    if (fullAccess) return;
    let cancelled = false;
    void (async () => {
      const next = allowWhileListening && await isVerseAiListening() ? "pass" : await checkCredits();
      if (!cancelled) setPhase(next);
    })();
    return () => { cancelled = true; };
  }, [fullAccess, attempt, allowWhileListening]);

  const retry = useCallback(() => {
    setPhase("loading");
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (phase !== "unavailable") return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [phase, retry]);

  if (fullAccess || phase === "pass") return <>{children}</>;
  if (phase === "loading") return <LoadingScreen variant="page" label={tr("ui.checkingYourCredits")} />;

  if (phase === "unauthorized") {
    return (
      <GuardCard tone="danger" icon={<LogOut size={26} />} title={tr("ui.pleaseSignInAgain")}
        actions={<button type="button" className="app-btn app-btn--primary" onClick={() => logout()}><LogOut size={14} /> {tr("ui.signOut")}</button>}
      >
        {tr("ui.thisComputerIsNoLongerSignedIn")}
      </GuardCard>
    );
  }

  if (phase === "unavailable") {
    return (
      <GuardCard tone="warning" icon={<WifiOff size={26} />} title={tr("ui.weCouldnTCheckYourCredits")}
        actions={<>
          <button type="button" className="app-btn" onClick={() => logout()}><LogOut size={14} /> {tr("ui.signOut")}</button>
          <button type="button" className="app-btn app-btn--primary" onClick={retry}>{tr("ui.tryAgain")}</button>
        </>}
      >
        {tr("ui.thisPageNeedsTheInternetToOpen")}
      </GuardCard>
    );
  }

  return (
    <GuardCard tone="warning" icon={<Zap size={26} />} title={tr("ui.youHaveNoCreditsLeft")}
      actions={
        <button type="button" className="app-btn app-btn--primary" onClick={() => void openExternalUrl(getDashboardUrl("/credits"))}>
          {tr("ui.addCredits")} <ExternalLink size={14} />
        </button>
      }
    >
      {tr("ui.addCreditsToUseVerseAiYour")}
    </GuardCard>
  );
}

function GuardCard({ tone, icon, title, children, actions }: {
  tone: "warning" | "danger";
  icon: ReactNode;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="credits-guard">
      <section className="credits-guard__card">
        <span className={`credits-guard__icon credits-guard__icon--${tone}`} aria-hidden="true">{icon}</span>
        <h2>{title}</h2>
        <p>{children}</p>
        <div className="credits-guard__actions">{actions}</div>
      </section>
    </div>
  );
}
