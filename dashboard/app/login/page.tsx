"use client";

import { Suspense, useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Loader2,
  Mail,
  ArrowLeft,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useTranslations } from "next-intl";
import { AuthCentered } from "@/components/AuthLayout";
import { GoogleLogo } from "@/components/GoogleLogo";
import {
  verifyEmailCode as apiVerifyEmailCode,
  sendVerificationEmail as apiSendVerificationEmail,
  sendPasswordResetEmail as apiSendPasswordResetEmail,
} from "@/lib/api";

type Mode = "login" | "forgot-password" | "check-email" | "migrate" | "verify-email";

export default function Login() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
        </div>
      }
    >
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const say = useTranslations();
  const {
    mongoUser,
    loading: authLoading,
    signInWithEmail,
    signInWithGoogle,
    signInWithPasskey,
    requiresTwoFactor,
    verifyTwoFactor,
    cancelTwoFactor,
  } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations();

  const callbackUrlParam = searchParams.get("callbackUrl") || "/dashboard";
  const safeCallbackUrl =
    callbackUrlParam.startsWith("/") && !callbackUrlParam.startsWith("//")
      ? callbackUrlParam
      : "/dashboard";

  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgotPasswordLoading, setForgotPasswordLoading] = useState(false);

  // 2FA state
  const [twoFactorToken, setTwoFactorToken] = useState("");
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);
  const [twoFactorError, setTwoFactorError] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);

  // Migration state
  const [migrateEmail, setMigrateEmail] = useState("");
  const [migratePassword, setMigratePassword] = useState("");
  const [migrateLoading, setMigrateLoading] = useState(false);
  const [migrateError, setMigrateError] = useState("");

  // Email verification state (when signing in with unverified email)
  const [verifyEmailCode, setVerifyEmailCode] = useState("");
  const [verifyEmailLoading, setVerifyEmailLoading] = useState(false);
  const [verifyEmailError, setVerifyEmailError] = useState("");
  const [verifyEmailNotice, setVerifyEmailNotice] = useState("");
  const [verifyEmailResendTimer, setVerifyEmailResendTimer] = useState(0);
  const verifyResendIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    // If someone visits /login?mode=signup, forward to dedicated /signup page
    const modeParam = searchParams.get("mode");
    if (modeParam === "signup") {
      const ref =
        searchParams.get("ref") ||
        searchParams.get("referral") ||
        searchParams.get("referralCode");
      router.replace(ref ? `/signup?ref=${encodeURIComponent(ref)}` : "/signup");
      return;
    }

    const errorParam = searchParams.get("error");
    if (errorParam) {
      const errorMessages: Record<string, string> = {
        google_cancelled: say("ui.googleSignInWasCancelled"),
        no_code: say("ui.googleSignInFailedNoAuthorizationCode"),
        google_not_configured: say("ui.googleSignInIsNotConfigured"),
        token_exchange_failed: say("ui.googleSignInFailedCouldNotComplete"),
        no_email: say("ui.googleAccountHasNoEmailAddress"),
        google_auth_failed: say("ui.googleSignInFailedPleaseTryAgain"),
        registrations_disabled: say("ui.newAccountRegistrationIsCurrentlyDisabled"),
        disposable_email: say("ui.pleaseSignUpWithAPermanentEmail"),
        too_many_signups_ip: say("ui.tooManyAccountsHaveBeenCreatedFrom"),
      };
      setError(errorMessages[errorParam] || say("ui.googleSignInError", { errorParam }));
    }
  }, [searchParams, router]);

  useEffect(() => {
    if (authLoading || requiresTwoFactor) return;
    if (mongoUser && mode === "login") {
      router.replace(safeCallbackUrl);
    }
  }, [authLoading, mongoUser, requiresTwoFactor, mode, router, safeCallbackUrl]);

  useEffect(() => {
    return () => {
      if (verifyResendIntervalRef.current) clearInterval(verifyResendIntervalRef.current);
    };
  }, []);

  function startResendTimer() {
    if (verifyResendIntervalRef.current) clearInterval(verifyResendIntervalRef.current);
    verifyResendIntervalRef.current = setInterval(() => {
      setVerifyEmailResendTimer((prev) => {
        if (prev <= 1) {
          if (verifyResendIntervalRef.current) clearInterval(verifyResendIntervalRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await signInWithEmail(email, password);
      if (result.needsMigration) {
        setMigrateEmail(result.email || email);
        setMode("migrate");
        setLoading(false);
        return;
      }
      if (result.emailNotVerified) {
        setMode("verify-email");
        setVerifyEmailCode("");
        setVerifyEmailError("");
        setVerifyEmailNotice("");
        setVerifyEmailResendTimer(60);
        startResendTimer();
        setLoading(false);
        return;
      }
      if (result.requiresTwoFactor) {
        setLoading(false);
        return;
      }
      if (!result.needsMigration && !requiresTwoFactor) {
        router.push(safeCallbackUrl);
      }
    } catch (err: any) {
      setLoading(false);
      if (err.code === "migration-required") {
        setMigrateEmail(email);
        setMode("migrate");
      } else if (err.message?.includes("Invalid") || err.message?.includes("invalid")) {
        setError(t("auth.login.invalidCredentials") || say("ui.invalidEmailOrPassword"));
      } else {
        setError(err.message || t("common.somethingWentWrong") || say("ui.somethingWentWrongPleaseTryAgain"));
      }
    }
  }

  async function handleGoogleSignIn() {
    setError("");
    setLoading(true);
    try {
      const needs2FA = await signInWithGoogle(safeCallbackUrl);
      if (!needs2FA) router.push(safeCallbackUrl);
    } catch (err: any) {
      setLoading(false);
      console.error("[auth] Google sign-in error:", err);
      setError(t("auth.google.failed") || say("ui.googleSignInFailedPleaseTryAgain"));
    }
  }

  async function handlePasskeySignIn() {
    setError("");
    setLoading(true);
    try {
      const result = await signInWithPasskey();
      if (!result.requiresTwoFactor) router.push(safeCallbackUrl);
    } catch (err: any) {
      setError(err.message || say("ui.passkeySignInFailedTryEmailOr"));
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setForgotPasswordLoading(true);
    try {
      await apiSendPasswordResetEmail(email);
      setMode("check-email");
    } catch (err: any) {
      setError(err.message || t("common.somethingWentWrong") || say("ui.failedToSendResetEmail"));
    } finally {
      setForgotPasswordLoading(false);
    }
  }

  async function handleTwoFactorVerify(e: React.FormEvent) {
    e.preventDefault();
    setTwoFactorError("");
    setTwoFactorLoading(true);
    try {
      await verifyTwoFactor(twoFactorToken);
      router.push(safeCallbackUrl);
    } catch (err: any) {
      setTwoFactorLoading(false);
      setTwoFactorError(err.message || t("auth.twoFactor.invalidCode") || say("ui.invalid2faCode"));
      setTwoFactorToken("");
    }
  }

  async function handleMigrate(e: React.FormEvent) {
    e.preventDefault();
    setMigrateError("");
    if (migratePassword.length < 6) {
      setMigrateError(t("auth.passwordReset.passwordMinLength") || say("ui.passwordMustBeAtLeast6Characters"));
      return;
    }
    setMigrateLoading(true);
    try {
      const res = await fetch("/api/auth/send-migration-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: migrateEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMigrateLoading(false);
        setMigrateError(data.error || t("auth.migration.failed") || say("ui.migrationFailed2"));
        return;
      }
      setMigrateLoading(false);
      setMode("check-email");
    } catch {
      setMigrateLoading(false);
      setMigrateError(t("common.somethingWentWrong") || say("ui.somethingWentWrong2"));
    }
  }

  async function handleVerifyEmail(e: React.FormEvent) {
    e.preventDefault();
    const code = verifyEmailCode.trim();
    if (!code || code.length !== 6) {
      setVerifyEmailError(say("ui.pleaseEnterThe6DigitCodeSent"));
      return;
    }
    setVerifyEmailError("");
    setVerifyEmailLoading(true);
    try {
      await apiVerifyEmailCode(email, code);
      router.push(safeCallbackUrl);
    } catch (err: any) {
      setVerifyEmailLoading(false);
      setVerifyEmailError(err.message || say("ui.invalidOrExpiredVerificationCode"));
      setVerifyEmailCode("");
    }
  }

  async function handleResendVerificationEmail() {
    if (verifyEmailResendTimer > 0) return;
    setVerifyEmailError("");
    try {
      await apiSendVerificationEmail(email);
      setVerifyEmailResendTimer(60);
      startResendTimer();
    } catch (err: any) {
      setVerifyEmailError(err.message || say("ui.failedToResendVerificationEmail"));
    }
  }

  // ── Mode: Two-Factor Authentication ──
  if (requiresTwoFactor) {
    return (
      <AuthCentered>
        <div className="bg-white rounded-lg border border-slate-300 p-6 sm:p-8">
          <div className="flex items-center gap-3.5 mb-5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                {useRecoveryCode
                  ? say("ui.enterBackupRecoveryCode")
                  : (t("auth.twoFactor.enterCode") || say("ui.twoFactorAuthentication"))}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {useRecoveryCode
                  ? say("ui.enterOneOfYour8CharacterRecovery")
                  : (t("auth.twoFactor.description") || say("ui.enterThe6DigitCodeFromYour"))}
              </p>
            </div>
          </div>

          {twoFactorError && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{twoFactorError}</span>
            </div>
          )}

          <form onSubmit={handleTwoFactorVerify} className="flex flex-col gap-4">
            {useRecoveryCode ? (
              <input
                type="text"
                maxLength={12}
                value={twoFactorToken}
                onChange={(e) => setTwoFactorToken(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX"
                autoFocus
                className="h-13 w-full rounded-xl border border-slate-200 bg-white px-3 text-center font-mono text-xl font-bold tracking-[0.2em] text-slate-900 outline-none transition-all placeholder:text-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10"
              />
            ) : (
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={twoFactorToken}
                onChange={(e) => setTwoFactorToken(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                autoFocus
                className="h-13 w-full rounded-xl border border-slate-200 bg-white px-3 text-center font-mono text-2xl font-bold tracking-[0.35em] text-slate-900 outline-none transition-all placeholder:text-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10"
              />
            )}
            <button
              type="submit"
              disabled={twoFactorLoading || (useRecoveryCode ? twoFactorToken.trim().length < 6 : twoFactorToken.length !== 6)}
              className="h-11 rounded-xl bg-blue-600 text-sm font-semibold text-white transition-all hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              {twoFactorLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {twoFactorLoading ? (t("common.verifying") || say("ui.verifying")) : (t("auth.twoFactor.verifyButton") || say("ui.verifyAndContinue"))}
            </button>
          </form>

          <div className="mt-4 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setUseRecoveryCode(!useRecoveryCode);
                setTwoFactorToken("");
                setTwoFactorError("");
              }}
              className="text-xs text-blue-600 hover:text-blue-700 font-semibold cursor-pointer transition-colors"
            >
              {useRecoveryCode
                ? say("ui.use6DigitAuthenticatorCodeInstead")
                : say("ui.lostAccessUseABackupRecoveryCode")}
            </button>

            <button
              type="button"
              onClick={() => {
                cancelTwoFactor();
                setTwoFactorToken("");
                setTwoFactorError("");
                setUseRecoveryCode(false);
              }}
              className="text-xs text-slate-500 hover:text-slate-900 transition-colors font-semibold flex items-center gap-1.5 justify-center w-full cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t("auth.forgotPassword.backToSignIn") || say("ui.backToSignIn")}
            </button>
          </div>
        </div>
      </AuthCentered>
    );
  }

  // ── Mode: Check Email (forgot-password or migration) ──
  if (mode === "check-email") {
    return (
      <AuthCentered>
        <div className="bg-white rounded-lg border border-slate-300 p-6 sm:p-8 text-center">
          <div className="w-14 h-14 bg-green-50 border border-green-200 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Mail className="w-7 h-7 text-green-600" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">
            {t("auth.checkEmail.title") || say("ui.checkYourEmail2")}
          </h2>
          <p className="text-sm text-slate-500 mb-6 leading-relaxed">
            {t("auth.checkEmail.sentTo") || say("ui.weSentInstructionsTo")}<br />
            <span className="font-semibold text-slate-900">{email}</span>
          </p>
          <p className="text-xs text-slate-400 mb-6 bg-slate-50 border border-slate-100 rounded-xl p-3">
            {t("auth.checkEmail.instruction") || say("ui.clickTheLinkInTheEmailTo")}
          </p>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setEmail("");
              setPassword("");
            }}
            className="w-full h-11 rounded-xl bg-blue-600 text-sm font-semibold text-white transition-all hover:bg-blue-700 active:bg-blue-800 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            {t("auth.checkEmail.backToSignIn") || say("ui.backToSignIn")}
          </button>
        </div>
      </AuthCentered>
    );
  }

  // ── Mode: Forgot Password ──
  if (mode === "forgot-password") {
    return (
      <AuthCentered>
        <div className="bg-white rounded-lg border border-slate-300 p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {t("auth.forgotPassword.title") || say("ui.resetYourPassword")}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
              {t("auth.forgotPassword.description") || say("ui.enterYourEmailAddressAndWeLl")}
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                {t("common.email") || say("ui.email")}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10"
                placeholder={t("auth.login.emailPlaceholder") || "pastor@church.org"}
              />
            </div>
            <button
              type="submit"
              disabled={forgotPasswordLoading}
              className="mt-1 h-11 rounded-xl bg-blue-600 text-sm font-semibold text-white transition-all hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              {forgotPasswordLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {t("auth.forgotPassword.sendButton") || say("ui.sendResetLink")}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className="mt-6 text-xs text-slate-500 hover:text-slate-900 transition-colors font-semibold flex items-center gap-1.5 justify-center w-full cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t("auth.forgotPassword.backToSignIn") || say("ui.backToSignIn")}
          </button>
        </div>
      </AuthCentered>
    );
  }

  // ── Mode: Verify Email (unverified sign-in) ──
  if (mode === "verify-email") {
    return (
      <AuthCentered>
        <div className="bg-white rounded-lg border border-slate-300 p-6 sm:p-8">
          <div className="flex items-center gap-3.5 mb-5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">{say("ui.verifyYourEmail")}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{say("ui.weSentA6DigitCodeTo", { email })}</p>
            </div>
          </div>

          {verifyEmailNotice && (
            <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800">
              {verifyEmailNotice}
            </div>
          )}

          {verifyEmailError && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{verifyEmailError}</span>
            </div>
          )}

          <form onSubmit={handleVerifyEmail} className="flex flex-col gap-4">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={verifyEmailCode}
              onChange={(e) => setVerifyEmailCode(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              autoFocus
              className="h-13 w-full rounded-xl border border-slate-200 bg-white px-3 text-center font-mono text-2xl font-bold tracking-[0.35em] text-slate-900 outline-none transition-all placeholder:text-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10"
            />
            <button
              type="submit"
              disabled={verifyEmailLoading || verifyEmailCode.length !== 6}
              className="h-11 rounded-xl bg-blue-600 text-sm font-semibold text-white transition-all hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              {verifyEmailLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {verifyEmailLoading ? say("ui.verifying") : say("ui.verifyAndContinue")}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
            <span>{say("ui.didnTReceiveACode")}</span>
            <button
              type="button"
              onClick={handleResendVerificationEmail}
              disabled={verifyEmailResendTimer > 0}
              className="font-semibold text-blue-600 hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
            >
              {verifyEmailResendTimer > 0 ? say("ui.resendInS", { verifyEmailResendTimer }) : say("ui.resendCode")}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setMode("login");
              setVerifyEmailError("");
            }}
            className="mt-6 text-xs text-slate-500 hover:text-slate-900 transition-colors font-semibold flex items-center gap-1.5 justify-center w-full cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {say("ui.backToSignIn")}
          </button>
        </div>
      </AuthCentered>
    );
  }

  // ── Mode: Account Migration ──
  if (mode === "migrate") {
    return (
      <AuthCentered>
        <div className="bg-white rounded-lg border border-slate-300 p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">{say("ui.accountUpgradeRequired")}</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
              {say("ui.weVeUpgradedOurSecuritySystemWe")}
            </p>
          </div>

          {migrateError && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{migrateError}</span>
            </div>
          )}

          <form onSubmit={handleMigrate} className="flex flex-col gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                {t("common.email") || say("ui.email")}
              </label>
              <input
                type="email"
                value={migrateEmail}
                disabled
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-600 outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                {say("ui.newPassword")}
              </label>
              <input
                type="password"
                value={migratePassword}
                onChange={(e) => setMigratePassword(e.target.value)}
                required
                minLength={6}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10"
                placeholder={say("ui.chooseANewPassword")}
              />
            </div>
            <button
              type="submit"
              disabled={migrateLoading}
              className="mt-1 h-11 rounded-xl bg-blue-600 text-sm font-semibold text-white transition-all hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              {migrateLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {say("ui.sendUpgradeLink")}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setMode("login");
              setMigrateError("");
            }}
            className="mt-6 text-xs text-slate-500 hover:text-slate-900 transition-colors font-semibold flex items-center gap-1.5 justify-center w-full cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {say("ui.backToSignIn")}
          </button>
        </div>
      </AuthCentered>
    );
  }

  // ── Main Login Screen ──
  return (
    <AuthCentered>
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">{say("ui.welcomeBack2")}</h1>
        <p className="mt-3 text-base text-slate-600 sm:text-lg">{say("ui.signInToYourMakechurcheazyAccount")}</p>
      </div>

      {error && (
        <div role="alert" className="mb-5 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleLogin} className="flex flex-col gap-5">
        <div>
          <label htmlFor="login-email" className="mb-2 block text-base font-semibold text-slate-950">
            {say("ui.emailAddress")}
          </label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none transition-colors placeholder:text-slate-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            placeholder="you@church.org"
          />
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <label htmlFor="login-password" className="block text-base font-semibold text-slate-950">
              {t("common.password") || say("ui.password")}
            </label>
            <button
              type="button"
              onClick={() => {
                setMode("forgot-password");
                setError("");
              }}
              className="cursor-pointer text-sm font-semibold text-blue-600 hover:underline"
            >
              {t("auth.login.forgotPassword") || say("ui.forgotPassword")}
            </button>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none transition-colors placeholder:text-slate-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 pr-18"
              placeholder="•••••••••"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? say("ui.hidePassword") : say("ui.showPassword")}
              className="absolute inset-y-0 right-0 cursor-pointer rounded-r-lg px-4 text-sm font-medium text-blue-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
            >
              {showPassword ? say("ui.hide") : say("ui.show")}
            </button>
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="mt-1 flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 text-base font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {loading ? (t("auth.login.loading") || say("ui.signingIn")) : say("ui.signIn2")}
        </button>
      </form>

      <div className="my-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-slate-300" />
        <span className="text-sm text-slate-600">{say("ui.or")}</span>
        <div className="h-px flex-1 bg-slate-300" />
      </div>

      <div className="flex flex-col gap-3">
        <button type="button" onClick={handleGoogleSignIn} disabled={loading} className="flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white text-base font-semibold text-slate-950 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50">
          <GoogleLogo />
          {t("auth.google.continueWith") || say("ui.continueWithGoogle")}
        </button>
        <button type="button" onClick={handlePasskeySignIn} disabled={loading} className="flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white text-base font-semibold text-slate-950 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50">
          {say("ui.signInWithAPasskey")}
        </button>
      </div>

      <p className="mt-8 text-center text-base text-slate-600">
        {say.rich("ui.newToMakechurcheazyCreateAnAccount", { c1: (chunks) => <Link href="/signup" className="font-semibold text-blue-600 hover:underline">{chunks}</Link> })}
      </p>
      <p className="mt-5 text-center">
        <Link href="/downloads" className="text-base text-blue-600 underline underline-offset-4 hover:text-blue-700">
          {say("ui.downloadStudio")}
        </Link>
      </p>
    </AuthCentered>
  );
}
