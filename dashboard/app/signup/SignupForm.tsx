"use client";

import { isTrafficSourceWord } from "@/lib/trafficSource";
import { Suspense, useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Loader2,
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Check,
  ChevronDown,
  ChevronUp,
  Gift,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useTranslations } from "next-intl";
import { AuthCentered } from "@/components/AuthLayout";
import { GoogleLogo } from "@/components/GoogleLogo";
import { useReferralCodeCheck } from "@/hooks/useReferralCodeCheck";
import {
  verifyEmailCode as apiVerifyEmailCode,
  sendVerificationEmail as apiSendVerificationEmail,
} from "@/lib/api";

const PENDING_REFERRAL_CODE_KEY = "mce_pending_referral_code";

function normalizeReferralCode(value: string | null | undefined): string {
  return (value || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

type SignupStep = "form" | "verify-email" | "success";

export default function SignupForm({ trialDays }: { trialDays: number | null }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
        </div>
      }
    >
      <SignupInner trialDays={trialDays} />
    </Suspense>
  );
}

function SignupInner({ trialDays }: { trialDays: number | null }) {
  const say = useTranslations();
  const trialLength = !trialDays
    ? null
    : trialDays % 7 === 0
      ? say("ui.trialLengthWeeks", { count: trialDays / 7 })
      : say("ui.trialLengthDays", { count: trialDays });
  const {
    mongoUser,
    loading: authLoading,
    signUpWithEmail,
    signInWithGoogle,
  } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations();

  const callbackUrlParam = searchParams.get("callbackUrl") || "/dashboard";
  const safeCallbackUrl =
    callbackUrlParam.startsWith("/") && !callbackUrlParam.startsWith("//")
      ? callbackUrlParam
      : "/dashboard";

  const [step, setStep] = useState<SignupStep>("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [referralOpen, setReferralOpen] = useState(false);
  const [referralServerError, setReferralServerError] = useState("");
  const referralCheck = useReferralCodeCheck(referralCode);
  const referralError =
    referralServerError || (referralCheck.status === "invalid" ? referralCheck.message : "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Email verification state
  const [verifyEmailCode, setVerifyEmailCode] = useState("");
  const [verifyEmailLoading, setVerifyEmailLoading] = useState(false);
  const [verifyEmailError, setVerifyEmailError] = useState("");
  const [verifyEmailNotice, setVerifyEmailNotice] = useState("");
  const [verifyEmailResendTimer, setVerifyEmailResendTimer] = useState(0);
  const verifyResendIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Detect referral code from URL query parameters and localStorage
  useEffect(() => {
    // ?ref=tiktok style links name a channel, not a friend's code (see lib/trafficSource).
    const refParam = searchParams.get("ref");
    const rawRef =
      (isTrafficSourceWord(refParam) ? null : refParam) ||
      searchParams.get("referral") ||
      searchParams.get("referralCode");
    const storedRef =
      typeof window !== "undefined"
        ? localStorage.getItem(PENDING_REFERRAL_CODE_KEY)
        : null;
    const refCode = normalizeReferralCode(rawRef || storedRef);

    if (refCode) {
      setReferralCode(refCode);
      setReferralOpen(true);
      try {
        localStorage.setItem(PENDING_REFERRAL_CODE_KEY, refCode);
      } catch {
        // Ignore storage errors
      }
    }

    const errorParam = searchParams.get("error");
    if (errorParam) {
      const errorMessages: Record<string, string> = {
        google_cancelled: say("ui.googleSignUpWasCancelled"),
        no_code: say("ui.googleSignUpFailedNoAuthorizationCode"),
        google_not_configured: say("ui.googleSignUpIsNotConfigured"),
        token_exchange_failed: say("ui.googleSignUpFailedCouldNotComplete"),
        no_email: say("ui.googleAccountHasNoEmailAddress"),
        google_auth_failed: say("ui.googleSignUpFailedPleaseTryAgain"),
        registrations_disabled: say("ui.newAccountRegistrationIsCurrentlyDisabled"),
        disposable_email: say("ui.pleaseSignUpWithAPermanentEmail"),
        too_many_signups_ip: say("ui.tooManyAccountsHaveBeenCreatedFrom"),
      };
      setError(errorMessages[errorParam] || say("ui.signUpError", { errorParam }));
    }
  }, [searchParams]);

  // If already authenticated and not in verification flow, navigate to callback
  useEffect(() => {
    if (authLoading) return;
    if (mongoUser && step === "form") {
      router.replace(safeCallbackUrl);
    }
  }, [authLoading, mongoUser, step, router, safeCallbackUrl]);

  // Cleanup resend timer
  useEffect(() => {
    return () => {
      if (verifyResendIntervalRef.current) {
        clearInterval(verifyResendIntervalRef.current);
      }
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

  // A referral code is optional. A wrong or expired one (often left over from an old link) must never
  // stop someone signing up: drop it and create the account without it.
  function dropInvalidReferralCode(): boolean {
    if (!referralCode || referralCheck.status !== "invalid") return false;
    setReferralCode("");
    setReferralServerError("");
    try {
      localStorage.removeItem(PENDING_REFERRAL_CODE_KEY);
    } catch {
      // Ignore storage errors
    }
    return true;
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const droppedReferral = dropInvalidReferralCode();
    setLoading(true);

    try {
      const finalReferralCode = droppedReferral
        ? ""
        : normalizeReferralCode(
            referralCode || (typeof window !== "undefined" ? localStorage.getItem(PENDING_REFERRAL_CODE_KEY) : "")
          );

      const result = await signUpWithEmail(
        email,
        password,
        name,
        "", // Church name is added later, on the Church Profile page (as with Google sign-up).
        finalReferralCode || undefined
      );

      if (result.needsEmailVerification) {
        setStep("verify-email");
        setVerifyEmailCode("");
        setVerifyEmailError("");
        setVerifyEmailNotice(
          result.existingAccount
            ? say("ui.thisEmailAlreadyHasAnAccountA")
            : ""
        );
        setVerifyEmailResendTimer(60);
        startResendTimer();
        setLoading(false);
        return;
      }

      setStep("success");
      setTimeout(() => {
        router.push(safeCallbackUrl);
      }, 1500);
    } catch (err: any) {
      setLoading(false);
      if (/referral code/i.test(err.message || "")) {
        setReferralServerError(err.message);
        setReferralOpen(true);
      } else if (err.message?.includes("already") || err.message?.includes("exists")) {
        setError(say("ui.thisEmailIsAlreadyRegisteredPleaseLog"));
      } else if (err.message?.includes("Password")) {
        setError(t("auth.signup.passwordMinLength") || say("ui.passwordMustBeAtLeast8Characters"));
      } else {
        setError(err.message || t("common.somethingWentWrong") || say("ui.somethingWentWrongPleaseTryAgain"));
      }
    }
  }

  async function handleGoogleSignUp() {
    setError("");
    // A wrong referral code is dropped (it's optional), so it never blocks Google sign-up.
    dropInvalidReferralCode();
    setLoading(true);
    try {
      const needs2FA = await signInWithGoogle(safeCallbackUrl);
      if (!needs2FA) router.push(safeCallbackUrl);
    } catch (err: any) {
      setLoading(false);
      console.error("[auth] Google sign-up error:", err);
      setError(t("auth.google.failed") || say("ui.googleAuthenticationFailedPleaseTryAgain"));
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
      setStep("success");
      setTimeout(() => {
        router.push(safeCallbackUrl);
      }, 1200);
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

  // ── Step 1: Verify Email ──
  if (step === "verify-email") {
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
              setStep("form");
              setVerifyEmailError("");
            }}
            className="mt-6 text-xs text-slate-500 hover:text-slate-900 transition-colors font-semibold flex items-center gap-1.5 justify-center w-full cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {say("ui.backToSignUp")}
          </button>
        </div>
      </AuthCentered>
    );
  }

  // ── Step 2: Signup Success ──
  if (step === "success") {
    return (
      <AuthCentered>
        <div className="bg-white rounded-lg border border-slate-300 p-6 sm:p-8 text-center">
          <div className="w-14 h-14 bg-green-50 border border-green-200 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-7 h-7 text-green-600" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">{say("ui.accountCreated2")}</h2>
          <p className="text-sm text-slate-500 mb-6 leading-relaxed">
            {trialLength ? say("ui.yourFreeTrialHasBeenActivatedRedirecting", { TRIALLENGTH: trialLength }) : say("ui.redirecting")}
          </p>
          <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
        </div>
      </AuthCentered>
    );
  }

  // ── Step 3: Main Signup Form ──
  return (
    <AuthCentered>
      <div className="mb-8 text-center">
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
          {trialLength
            ? say.rich("ui.startYourFreeTrial", { TRIALLENGTH: trialLength, c1: (chunks) => <span className="whitespace-nowrap">{chunks}</span> })
            : say("auth.signup.title")}
        </h1>
        {trialLength && (
          <p className="mt-3 text-base text-slate-600">
            {say("ui.fullAccessToOfflineBiblesStudioAnd")}
          </p>
        )}
      </div>

      {error && (
        <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
          {error.includes("already registered") && (
            <Link href="/login" className="shrink-0 font-bold text-red-800 underline hover:text-red-900">
              {say("ui.logIn")}
            </Link>
          )}
        </div>
      )}

      <form onSubmit={handleSignup} className="flex flex-col gap-5">
        <div>
          <label htmlFor="signup-name" className="mb-2 block text-base font-semibold text-slate-950">
            {t("common.fullName") || say("ui.fullName2")}
          </label>
          <input
            id="signup-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoComplete="name"
            className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none transition-colors placeholder:text-slate-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            placeholder={t("auth.signup.namePlaceholder") || say("ui.yourFullName")}
          />
        </div>
        <div>
          <label htmlFor="signup-email" className="mb-2 block text-base font-semibold text-slate-950">
            {say("ui.emailAddress")}
          </label>
          <input
            id="signup-email"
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
          <label htmlFor="signup-password" className="mb-2 block text-base font-semibold text-slate-950">
            {t("common.password") || say("ui.password")}
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none transition-colors placeholder:text-slate-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 pr-18"
              placeholder={t("auth.signup.passwordPlaceholder") || say("ui.atLeast8Characters")}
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

        {/* Referral code: a line of text that opens the field. Opens by itself when a link brought a code. */}
        <div>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setReferralOpen((open) => !open)}
              aria-expanded={referralOpen}
              aria-controls="signup-referral-panel"
              className="flex cursor-pointer items-center gap-1.5 rounded py-1 text-base font-semibold text-blue-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {say("ui.haveAReferralCode")}
              {referralOpen ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
            </button>
            {referralCode && referralCheck.status === "valid" && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/60">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                {say("ui.codeApplied")}
              </span>
            )}
          </div>
          {referralOpen && (
            <div id="signup-referral-panel" className="mt-2">
              <div className="relative">
                <Gift className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => {
                    const val = normalizeReferralCode(e.target.value);
                    setReferralCode(val);
                    setReferralServerError("");
                    try {
                      if (val) {
                        localStorage.setItem(PENDING_REFERRAL_CODE_KEY, val);
                      } else {
                        localStorage.removeItem(PENDING_REFERRAL_CODE_KEY);
                      }
                    } catch {
                      // Ignore storage errors
                    }
                  }}
                  id="signup-referral-code"
                  aria-label={say("ui.referralCode")}
                  autoComplete="off"
                  autoFocus={!referralCode || Boolean(referralServerError)}
                  aria-invalid={referralError ? true : undefined}
                  aria-describedby={referralError ? "signup-referral-code-error" : undefined}
                  className={`h-12 w-full rounded-lg border bg-white text-base text-slate-950 outline-none transition-colors placeholder:text-slate-500 focus:ring-2 pl-11 pr-4 font-mono uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal ${
                    referralError
                      ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
                      : "border-slate-300 focus:border-blue-600 focus:ring-blue-600/20"
                  }`}
                  placeholder="e.g. MCEABC12"
                  maxLength={16}
                />
              </div>
              {referralError ? (
                <p id="signup-referral-code-error" role="alert" className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {say("ui.thisReferralCodeIsnTValidYou")}
                </p>
              ) : referralCode && referralCheck.status === "checking" ? (
                <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-600">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {say("ui.checkingCode")}
                </p>
              ) : null}
            </div>
          )}
        </div>

        <button type="submit" disabled={loading} className="mt-1 flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 text-base font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50">
          {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {loading ? say("ui.creatingAccount") : trialLength ? say("ui.startFreeTrial", { TRIALLENGTH: trialLength }) : say("auth.signup.button")}
        </button>
      </form>

      <div className="my-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-slate-300" />
        <span className="text-sm text-slate-600">{say("ui.or")}</span>
        <div className="h-px flex-1 bg-slate-300" />
      </div>

      <button type="button" onClick={handleGoogleSignUp} disabled={loading} className="flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white text-base font-semibold text-slate-950 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50">
        <GoogleLogo />
        {say("ui.signUpWithGoogle")}
      </button>

      <ul className="mt-6 flex flex-col gap-2 text-sm text-slate-600">
        {[
          ...(trialLength ? [say("ui.freeTrialWithFullGrowthPlanFeatures", { TRIALLENGTH: trialLength })] : []),
          say("ui.noCreditCardRequiredToStart"),
          say("ui.unlimitedOfflineBibleAccessKjvNivEsv"),
        ].map((perk) => (
          <li key={perk} className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-green-600" aria-hidden="true" />
            {perk}
          </li>
        ))}
      </ul>

      <p className="mt-8 text-center text-base text-slate-600">
        {say.rich("ui.alreadyHaveAnAccountSignIn", { c1: (chunks) => <Link href="/login" className="font-semibold text-blue-600 hover:underline">{chunks}</Link> })}
      </p>
    </AuthCentered>
  );
}
