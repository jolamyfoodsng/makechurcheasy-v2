"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  deleteUserAccount,
  registerSession,
  get2FAStatus,
  verify2FA,
  sendVerificationEmail as apiSendVerificationEmail,
  sendPasswordResetEmail as apiSendPasswordResetEmail,
} from "../lib/api";
import { setUserId, clearUserId } from "../lib/userId";
import { resolveLocalePreference } from "@/i18n/routing";
import type { MongoUser } from "@/lib/authTypes";
import { startAuthentication } from "@simplewebauthn/browser";

interface AuthContextValue {
  mongoUser: MongoUser | null;
  loading: boolean;
  requiresTwoFactor: boolean;
  refreshMongoUser: () => Promise<void>;
  verifyTwoFactor: (token: string) => Promise<void>;
  cancelTwoFactor: () => void;
  signInWithEmail: (email: string, password: string, twoFactorCode?: string) => Promise<{ needsMigration?: boolean; emailNotVerified?: boolean; requiresTwoFactor?: boolean; email?: string }>;
  signUpWithEmail: (email: string, password: string, name: string, churchName: string, referralCode?: string) => Promise<{ needsEmailVerification?: boolean; email?: string; existingAccount?: boolean }>;
  signInWithGoogle: (returnUrl?: string) => Promise<boolean>;
  connectGoogleAccount: (returnUrl?: string) => void;
  signInWithPasskey: () => Promise<{ requiresTwoFactor?: boolean }>;
  logOut: () => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  sendPasswordResetEmail: (email: string) => Promise<void>;
  reauthenticate: (password: string) => Promise<void>;
  hasPasswordProvider: () => boolean;
  isGoogleLinked: () => boolean;
  updatePassword: (newPassword: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_OPTIONAL_PATHS = new Set(["/", "/pricing", "/download", "/support", "/tutorials", "/signup"]);

function isAuthOptionalPath(pathname: string | null): boolean {
  const path = pathname || "/";
  return (
    AUTH_OPTIONAL_PATHS.has(path) ||
    path === "/features" ||
    path.startsWith("/features/") ||
    path === "/blog" ||
    path.startsWith("/blog/") ||
    path === "/docs" ||
    path.startsWith("/docs/")
  );
}

type SessionCheck =
  | { status: "signed-in"; user: MongoUser }
  | { status: "signed-out" }
  /** No answer (weak internet, laptop waking up, site restarting). Never treat this as signed out. */
  | { status: "unknown" };

async function checkSession(): Promise<SessionCheck> {
  try {
    const res = await fetch("/api/auth/status", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return { status: "unknown" };
    const data = await res.json();
    if (data.authenticated && data.user) return { status: "signed-in", user: data.user };
    if (data.authenticated === false) return { status: "signed-out" };
  } catch (e) {
    console.warn("[AuthContext:checkSession] no answer:", e);
  }
  return { status: "unknown" };
}

/** For right after signing in: a few quick tries, then null. */
async function fetchMongoUser(): Promise<MongoUser | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
    const check = await checkSession();
    if (check.status === "signed-in") return check.user;
    if (check.status === "signed-out") return null;
  }
  return null;
}

const SESSION_RETRY_MAX_MS = 10_000;

function detectOS(): string {
  const ua = navigator.userAgent;
  if (/mac os/i.test(ua)) return "macOS";
  if (/windows/i.test(ua)) return "Windows";
  if (/linux/i.test(ua)) return "Linux";
  if (/android/i.test(ua)) return "Android";
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS";
  return "Unknown OS";
}

function detectBrowser(): string {
  const ua = navigator.userAgent;
  if (/edg/i.test(ua)) return "Edge";
  if (/chrome/i.test(ua)) return "Chrome";
  if (/firefox/i.test(ua)) return "Firefox";
  if (/safari/i.test(ua)) return "Safari";
  return "Unknown";
}

function createSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  // Older browsers and restrictive privacy modes may not expose randomUUID.
  // This identifier is only used to distinguish a browser session.
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function getOrCreateSessionId(): string {
  try {
    const sessionId = localStorage.getItem("mce_session_id");
    if (sessionId) return sessionId;

    const generatedSessionId = createSessionId();
    localStorage.setItem("mce_session_id", generatedSessionId);
    return generatedSessionId;
  } catch {
    // Session registration remains useful even when browser storage is blocked.
    return createSessionId();
  }
}


/** Stable per-browser id so Admin → Controls can limit sign-ups per computer. */
function getSignupBrowserId(): string {
  try {
    const key = "mce_signup_browser_id";
    let id = localStorage.getItem(key);
    if (!id) {
      id = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return "";
  }
}

export function AuthProvider({
  children,
  initialMongoUser = null,
}: {
  children: ReactNode;
  initialMongoUser?: MongoUser | null;
}) {
  const pathname = usePathname();
  const authOptionalPath = isAuthOptionalPath(pathname);
  const [mongoUser, setMongoUser] = useState<MongoUser | null>(initialMongoUser);
  const [loading, setLoading] = useState(() => !initialMongoUser && !authOptionalPath);
  // Has the session cookie been checked at least once? Pages like /signup skip the check, so after
  // signing up the app moves to /dashboard with no answer yet. Without this the dashboard sees
  // "no user", sends you back to login, and only a manual reload shows the dashboard.
  const [sessionChecked, setSessionChecked] = useState(() => Boolean(initialMongoUser));
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [pendingCredentials, setPendingCredentials] = useState<{ email: string; password: string } | { passkeyTicket: string } | null>(null);
  const signingUpRef = useState(false)[0];
  const AUTH_REFRESH_INTERVAL_MS = 30_000;

  useEffect(() => {
    let cancelled = false;

    if (authOptionalPath && !initialMongoUser?._id) {
      setMongoUser(null);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    let retryTimer: number | undefined;
    const refreshSession = async (attempt = 0) => {
      const check = await checkSession();
      if (cancelled) return;
      if (check.status === "unknown") {
        // Keep whoever is signed in and ask again, instead of sending them to the login page.
        retryTimer = window.setTimeout(
          () => void refreshSession(attempt + 1),
          Math.min(SESSION_RETRY_MAX_MS, 1000 * 2 ** attempt),
        );
        // The login form must stay usable while we wait.
        if (window.location.pathname === "/login") {
          setSessionChecked(true);
          setLoading(false);
        }
        return;
      }
      setMongoUser(check.status === "signed-in" ? check.user : null);
      setSessionChecked(true);
      setLoading(false);
    };

    if (initialMongoUser?._id) setLoading(false);
    void refreshSession();

    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
    };
  }, [initialMongoUser, authOptionalPath]);

  useEffect(() => {
    if (!mongoUser?._id) {
      clearUserId();
      return;
    }

    setUserId(mongoUser._id);

    if (mongoUser.language) {
      const current = document.cookie.match(/NEXT_LOCALE=([^;]+)/)?.[1];
      const resolved = resolveLocalePreference(mongoUser.language, mongoUser.country);
      if (current !== resolved) {
        const expires = new Date(Date.now() + 365 * 864e5).toUTCString();
        document.cookie = `NEXT_LOCALE=${resolved};expires=${expires};path=/;SameSite=Lax`;
      }
    }

    registerSession({
      sessionId: getOrCreateSessionId(),
      deviceName: detectBrowser(),
      devicePlatform: "web",
      deviceOs: detectOS(),
      browser: detectBrowser(),
    }).catch(() => { });
  }, [mongoUser?._id, mongoUser?.language, mongoUser?.country]);

  useEffect(() => {
    if (!mongoUser?._id) return;
    let cancelled = false;

    const refreshSession = async () => {
      const check = await checkSession();
      if (cancelled || check.status === "unknown") return;
      setMongoUser(check.status === "signed-in" ? check.user : null);
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshSession();
    }, AUTH_REFRESH_INTERVAL_MS);

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshSession();
    };

    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshWhenVisible);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", refreshWhenVisible);
    };
  }, [mongoUser?._id]);

  async function refreshMongoUser() {
    const check = await checkSession();
    if (check.status === "unknown") return;
    setMongoUser(check.status === "signed-in" ? check.user : null);
  }

  async function signInWithEmail(
    email: string,
    password: string,
    twoFactorCode?: string
  ): Promise<{ needsMigration?: boolean; emailNotVerified?: boolean; requiresTwoFactor?: boolean; email?: string }> {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password, twoFactorCode }),
    });

    const data = await res.json();

    if (!res.ok) {
      const err = new Error(data.error || "Login failed") as Error & { code?: string };
      err.code = data.code;
      throw err;
    }

    // Migration needed — user has Firebase UID but no password
    if (data.needsMigration) {
      return { needsMigration: true, email: data.email };
    }

    // Email not verified — backend generated and sent a new PIN
    if (data.emailNotVerified) {
      return { emailNotVerified: true, email: data.email };
    }

    // Two-factor authentication required
    if (data.requiresTwoFactor) {
      setPendingCredentials({ email, password });
      setRequiresTwoFactor(true);
      return { requiresTwoFactor: true, email: data.email };
    }

    const mongo = await fetchMongoUser();
    setMongoUser(mongo);
    if (mongo?._id) {
      setUserId(mongo._id);
    }
    setRequiresTwoFactor(false);
    setPendingCredentials(null);
    return {};
  }

  async function signUpWithEmail(
    email: string,
    password: string,
    name: string,
    churchName: string,
    referralCode?: string
  ): Promise<{ needsEmailVerification?: boolean; email?: string; existingAccount?: boolean }> {
    // The API creates the user, generates PIN, sends email, and sets the session cookie
    const signupRes = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ name, email, password, churchName, referralCode, installationId: getSignupBrowserId() }),
    });

    if (!signupRes.ok) {
      const data = await signupRes.json().catch(() => ({}));
      const msg = data.error || `Signup failed (${signupRes.status})`;
      throw new Error(msg);
    }

    const data = await signupRes.json();

    // User is logged in (session cookie set) but needs email verification
    if (data.needsEmailVerification) {
      return {
        needsEmailVerification: true,
        email: data.email,
        existingAccount: Boolean(data.existingAccount),
      };
    }

    const mongo = await fetchMongoUser();
    setMongoUser(mongo);
    if (mongo?._id) {
      setUserId(mongo._id);
    }
    return {};
  }

  async function signInWithGoogle(returnUrl = "/dashboard"): Promise<boolean> {
    // Redirect to server-side Google OAuth flow
    const origin = window.location.origin;
    const safeReturnUrl =
      returnUrl.startsWith("/") && !returnUrl.startsWith("//")
        ? returnUrl
        : "/dashboard";
    let pendingRef = "";
    try {
      pendingRef = localStorage.getItem("mce_pending_referral_code") || "";
    } catch { }
    const refParam = pendingRef ? `&referralCode=${encodeURIComponent(pendingRef)}` : "";
    window.location.href = `/api/auth/google?origin=${encodeURIComponent(origin)}&returnUrl=${encodeURIComponent(origin + safeReturnUrl)}${refParam}&installationId=${encodeURIComponent(getSignupBrowserId())}`;
    return false;
  }

  function connectGoogleAccount(returnUrl = "/settings/google") {
    const safeReturnUrl = returnUrl.startsWith("/") && !returnUrl.startsWith("//") ? returnUrl : "/settings/google";
    window.location.href = `/api/auth/google?intent=link&origin=${encodeURIComponent(window.location.origin)}&returnUrl=${encodeURIComponent(window.location.origin + safeReturnUrl)}`;
  }

  async function signInWithPasskey(): Promise<{ requiresTwoFactor?: boolean }> {
    const optionsResponse = await fetch("/api/auth/passkeys/login-options", { method: "POST", credentials: "include" });
    const options = await optionsResponse.json();
    if (!optionsResponse.ok) throw new Error(options.error || "Passkey sign-in is unavailable.");
    const assertion = await startAuthentication({ optionsJSON: options });
    const verifyResponse = await fetch("/api/auth/passkeys/login-verify", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(assertion) });
    const result = await verifyResponse.json();
    if (!verifyResponse.ok) throw new Error(result.error || "Passkey sign-in failed.");
    if (result.requiresTwoFactor) {
      setPendingCredentials({ passkeyTicket: result.ticket });
      setRequiresTwoFactor(true);
      return { requiresTwoFactor: true };
    }
    const mongo = await fetchMongoUser();
    setMongoUser(mongo);
    if (mongo?._id) setUserId(mongo._id);
    return {};
  }

  async function verifyTwoFactor(token: string) {
    if (pendingCredentials && "passkeyTicket" in pendingCredentials) {
      const res = await fetch("/api/auth/passkeys/complete-2fa", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ ticket: pendingCredentials.passkeyTicket, code: token }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid two-factor authentication code");
      const mongo = await fetchMongoUser();
      setMongoUser(mongo);
      if (mongo?._id) setUserId(mongo._id);
      setRequiresTwoFactor(false);
      setPendingCredentials(null);
      return;
    }
    if (pendingCredentials) {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: pendingCredentials.email,
          password: pendingCredentials.password,
          twoFactorCode: token,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid two-factor authentication code");
      }

      const mongo = await fetchMongoUser();
      setMongoUser(mongo);
      if (mongo?._id) {
        setUserId(mongo._id);
      }
      setRequiresTwoFactor(false);
      setPendingCredentials(null);
      return;
    }

    const res = await verify2FA(token);
    if (!res.success) throw new Error("Invalid code");

    const mongo = await fetchMongoUser();
    setMongoUser(mongo);
    if (mongo?._id) {
      setUserId(mongo._id);
    }
    setRequiresTwoFactor(false);
  }

  function cancelTwoFactor() {
    setRequiresTwoFactor(false);
    setPendingCredentials(null);
    fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => { });
  }

  async function logOut() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => { });
    setMongoUser(null);
    setRequiresTwoFactor(false);
    setPendingCredentials(null);
    clearUserId();
    localStorage.removeItem("mce_session_id");
  }

  async function sendVerificationEmail() {
    await apiSendVerificationEmail(mongoUser?.email || undefined);
  }

  async function sendPasswordResetEmail(email: string) {
    await apiSendPasswordResetEmail(email);
  }

  async function reauthenticate(password: string) {
    // Verify password by calling login endpoint (session-cookie-aware)
    // The user must already be logged in, so we just verify the password is correct
    const email = mongoUser?.email;
    if (!email) throw new Error("Not signed in");

    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      throw new Error("Incorrect password");
    }
  }

  function hasPasswordProvider(): boolean {
    // User has a password if they signed up with email/password
    // or if they've migrated from Firebase (set password during migration)
    return !!mongoUser?.password;
  }

  function isGoogleLinked(): boolean {
    return mongoUser?.provider === "google" || Boolean(mongoUser?.googleAccount?.email);
  }

  async function updatePassword(newPassword: string) {
    // Re-authentication is done by the caller before calling this
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ newPassword, token: "self" }), // token= "self" for authenticated password change
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Failed to update password");
    }
  }

  async function deleteAccount() {
    const uid = mongoUser?._id;
    if (uid) {
      await deleteUserAccount(uid).catch(() => { });
    }
    await logOut();
  }

  return (
    <AuthContext.Provider
      value={{
        mongoUser,
        loading: loading || (!mongoUser && !sessionChecked && !authOptionalPath),
        requiresTwoFactor,
        refreshMongoUser,
        verifyTwoFactor,
        cancelTwoFactor,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        connectGoogleAccount,
        signInWithPasskey,
        logOut,
        sendVerificationEmail,
        sendPasswordResetEmail,
        reauthenticate,
        hasPasswordProvider,
        isGoogleLinked,
        updatePassword,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
