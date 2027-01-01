import { useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { getUserScopedKey } from "../services/userScopedStorage";
import { refreshAppAppearance } from "../services/appAppearance";
import { hydrateNativeDockSettings } from "../services/localDockSettings";
import { restoreSavedInterfaceLanguage } from "../services/interfaceLanguage";
import { refreshAppThemePreference } from "../hooks/useAppTheme";
import { DEFAULT_PLAN_CONFIG } from "../services/planConfigTypes";
import {
  getEffectivePlan as resolveCanonicalPlan,
  isActiveTrial,
  normalizePlanId,
} from "../lib/subscriptionSourceOfTruth";
import { getEnvConfig } from "../services/envConfig";
import { setAuthSession } from "../services/authService";
import { TRIAL_ACTIVE_KEY } from "./dockEntitlement";
import ForcedUpdateOverlay from "../components/ForcedUpdateOverlay";
import { useForcedUpdate } from "../hooks/useForcedUpdate";
import LoadingScreen from "../components/LoadingScreen";

/**
 * Auth gate for the OBS Dock.
 * Reads the active device session handed off by the desktop app from the
 * local overlay server. Standalone Dock URLs do not authenticate themselves.
 * The Tauri app syncs its auth session to the overlay server via POST /api/auth/session,
 * so the dock can verify locally without needing internet access.
 */

const ENV_CONFIG = getEnvConfig();
const PLAN_KEY = "ocs-dock-plan";
const ENTITLEMENTS_KEY = "ocs-dock-entitlements";
const DOCK_AUTH_USER_ID_KEY = "mce-dock-auth-user-id";

type LocalAuthStatus = "authenticated" | "unauthenticated" | "unreachable";

/** How long the desktop must report "signed out" before the Dock forgets the account. */
const SIGNED_OUT_CONFIRM_MS = 90_000;
let unauthenticatedSince: number | null = null;

function clearDockAuthCache(): void {
  try {
    localStorage.removeItem(getUserScopedKey(PLAN_KEY));
    localStorage.removeItem(getUserScopedKey(ENTITLEMENTS_KEY));
    localStorage.removeItem(getUserScopedKey(TRIAL_ACTIVE_KEY));
    localStorage.removeItem(DOCK_AUTH_USER_ID_KEY);
    localStorage.removeItem("mce-device-id");
    setAuthSession(null);
    refreshAppAppearance();
  } catch {
    // ignore localStorage failures
  }
}

function storeDockAuthUserId(userId: unknown): void {
  if (typeof userId !== "string" || !userId.trim()) return;
  try {
    localStorage.setItem(DOCK_AUTH_USER_ID_KEY, userId.trim());
    refreshAppAppearance();
  } catch {
    // ignore localStorage failures
  }
}

/**
 * Check the local overlay server for an active auth session.
 * Single lightweight request; extracts the plan and stores it for entitlement checks.
 */
async function checkLocalAuth(): Promise<LocalAuthStatus> {
  try {
    const res = await fetch("/api/auth/status", { cache: "no-store" });
    if (!res.ok) return "unreachable";

    const data = await res.json();
    const sessionDeviceId =
      data.deviceId != null ? String(data.deviceId).trim() : "";
    const hasLocalSession = data.authenticated === true && Boolean(data.user) && Boolean(sessionDeviceId);

    if (data.authenticated === false || !hasLocalSession) {
      // Right after the desktop app starts (for example after an update) its
      // local server answers "signed out" until the saved session is restored.
      // Clearing the Dock's user id at that moment switched every user-scoped
      // key (songs cache, notes, settings) to an empty one, so the Dock looked
      // wiped. Only forget the account after it has been signed out for a while.
      if (unauthenticatedSince === null) unauthenticatedSince = Date.now();
      if (Date.now() - unauthenticatedSince >= SIGNED_OUT_CONFIRM_MS) {
        clearDockAuthCache();
      }
      return "unauthenticated";
    }

    unauthenticatedSince = null;
    storeDockAuthUserId(data.user?.id);
    if (sessionDeviceId) {
      try {
        localStorage.setItem("mce-device-id", sessionDeviceId);
      } catch { /* ignore */ }
    }
    setAuthSession(data as any);

    const trialActive = Boolean(data.user && isActiveTrial(data.user as any));
    try {
      localStorage.setItem(getUserScopedKey(TRIAL_ACTIVE_KEY), trialActive ? "true" : "false");
    } catch { /* ignore */ }

    if (data.user?.plan) {
      const effectivePlan = normalizePlanId(
        data.user.effectivePlan || resolveCanonicalPlan(data.user as any)
      );

      try {
        localStorage.setItem(getUserScopedKey(PLAN_KEY), effectivePlan);
      } catch { /* ignore */ }

      const entitlements =
        data.user?.entitlements
        || (DEFAULT_PLAN_CONFIG.plans[effectivePlan]?.entitlements as unknown as Record<string, number | boolean> | undefined);

      if (entitlements) {
        try {
          localStorage.setItem(getUserScopedKey(ENTITLEMENTS_KEY), JSON.stringify(entitlements));
        } catch { /* ignore */ }
      }
    }

    return "authenticated";
  } catch {
    // Overlay server not reachable
    return "unreachable";
  }
}

export default function DockAuthGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const isTestEnv = ENV_CONFIG.isTest;
  const forcedUpdate = useForcedUpdate();
  // Optimistically initialize from cached credentials on reload to eliminate blank loading screens
  const hasCachedAuth = (() => {
    try {
      return Boolean(localStorage.getItem(DOCK_AUTH_USER_ID_KEY) && localStorage.getItem("mce-device-id"));
    } catch {
      return false;
    }
  })();
  const [ready, setReady] = useState(hasCachedAuth);
  const [authed, setAuthed] = useState(hasCachedAuth);
  const authCheckInFlightRef = useRef<Promise<void> | null>(null);

  const checkAuth = useCallback(async () => {
    if (authCheckInFlightRef.current) return authCheckInFlightRef.current;

    const run = (async () => {
      let sessionConfirmed = false;
      // Retry the local handoff before showing the blocked state. This is
      // important on Windows, where OBS can load the dock before the Tauri
      // webview has finished posting its restored session.
      for (let attempt = 0; attempt <= 3; attempt += 1) {
        // Single quick pass to the local overlay server
        const localStatus = await checkLocalAuth();
        if (localStatus === "authenticated") {
          sessionConfirmed = true;
          try {
            await hydrateNativeDockSettings();
          } catch (error) {
            // Do not release the Dock with default settings. The DockPage has
            // the same retry guard, but keeping this gate closed prevents a
            // first-paint click from acting on an unhydrated local database.
            console.warn("[DockAuthGate] Waiting for native Dock settings:", error);
            continue;
          }
          await restoreSavedInterfaceLanguage("dock").catch(() => undefined);
          refreshAppAppearance();
          refreshAppThemePreference();
          setAuthed(true);
          setReady(true);
          return;
        }

        if (attempt < 3) {
          // Keep recovery for a desktop session that is still starting, but
          // avoid holding a reload on a blank spinner for the old 4.5 seconds
          // of backoff. The polling effect continues after the quick pass.
          await new Promise((resolve) => setTimeout(resolve, 250 * (2 ** attempt)));
        }
      }

      // Authentication succeeded but the local database is still unavailable.
      // Keep the loading screen up and let the polling effect retry instead of
      // showing a false auth error or releasing default Dock settings.
      if (sessionConfirmed) {
        setReady(false);
        return;
      }

      setAuthed(false);
      setReady(true);
    })();

    authCheckInFlightRef.current = run;
    try {
      await run;
    } finally {
      if (authCheckInFlightRef.current === run) authCheckInFlightRef.current = null;
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Auto-poll while blocked so a session restored by the desktop app unlocks
  // an already-open OBS dock without a manual reload.
  useEffect(() => {
    if (authed) return;
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void checkAuth();
    }, 5_000);
    const retryOnFocus = () => void checkAuth();
    const retryWhenVisible = () => {
      if (document.visibilityState === "visible") retryOnFocus();
    };
    window.addEventListener("focus", retryOnFocus);
    window.addEventListener("online", retryOnFocus);
    document.addEventListener("visibilitychange", retryWhenVisible);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", retryOnFocus);
      window.removeEventListener("online", retryOnFocus);
      document.removeEventListener("visibilitychange", retryWhenVisible);
    };
  }, [authed, ready, checkAuth]);

  // Re-check auth every 30s while authenticated so logout from the main app
  // immediately closes an already-open standalone Dock.
  useEffect(() => {
    if (!authed || !ready) return;
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const stillAuthed = await checkLocalAuth();
      if (stillAuthed !== "authenticated") {
        void checkAuth();
      }
    }, 30_000);
    return () => clearInterval(id);
  }, [authed, ready, checkAuth]);

  const forcedUpdateOverlay = forcedUpdate.isVisible ? (
    <ForcedUpdateOverlay
      state={forcedUpdate.state}
      isDock={true}
      // Closable until the final 24 hours; undefined once it has to stay.
      onDismiss={forcedUpdate.dismiss}
      onRefresh={async () => {
        await forcedUpdate.refetch();
        void checkAuth();
      }}
    />
  ) : null;

  // When a forced update is blocked (or emergency lock is active),
  // the dock interface is strictly compulsory-locked.
  // This blocks everything else, even if the desktop app is closed or unauthenticated.
  if (forcedUpdate.isVisible && forcedUpdate.state.blocked) {
    return forcedUpdateOverlay;
  }

  if (!ready) {
    return (
      <>
        <LoadingScreen variant="dock" label={t("dock.ui.connectingToMakechurcheazy", "Connecting to MakeChurchEazy…")} />
        {forcedUpdateOverlay}
      </>
    );
  }

  if (!authed) {
    return (
      <>
        <div className="dock-auth-blocked">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <h2>{t('auth.title')}</h2>
          <p>
            {isTestEnv
              ? t("dock.ui.pleaseOpenMakechurcheazyTestOnThisComputer", "Please open MakeChurchEazy Test on this computer and sign in there first.")
              : t('auth.description')}
          </p>
          <button className="dock-auth-refresh" onClick={() => window.location.reload()} title={t('auth.refresh')}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
            {t('auth.refresh')}
          </button>
          <p className="dock-auth-hint">{t('auth.autoDetect')}</p>
        </div>
        {forcedUpdateOverlay}
      </>
    );
  }

  return (
    <>
      {children}
      {forcedUpdateOverlay}
    </>
  );
}
