/**
 * LoginPage — sign in with an emailed code, without leaving the app, or in the browser
 * (Google, passkey, password). QR and pairing codes sit behind "Continue in browser".
 * A new email address gets an account; AuthGate then shows ProfileSetupDialog.
 */
import { AppLogo } from "@/components/AppLogo";
import { InterfaceLanguagePrompt } from "@/components/InterfaceLanguagePrompt";
import ModalDialog from "@/components/ModalDialog";
import { ExternalLink, Mail, Settings, Wifi, WifiOff } from "@/components/icons/NativeIcons";
import { useAuth } from "@/contexts/AuthContext";
import {
  createPairingCode,
  formatPairingCodeForDisplay,
  getDashboardBaseForAuth,
  normalizePairingCode,
  redeemPairingCode,
  requestEmailCode,
  resetPairingApiBase,
  verifyEmailCode,
  watchPairingStatus,
  type AuthUser,
  type EmailSignInRequest,
} from "@/services/authService";
import { DEFAULT_DESKTOP_CONFIG, readDesktopConfigCache } from "@/services/desktopConfig";
import { trackDevicePaired, trackLogin } from "@/services/tracking";
import { trackProblem } from "@/services/activityTracking";
import QRCode from "qrcode";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import "./LoginPage.css";

type View = "email" | "code" | "twoFactor" | "browser" | "qr" | "manual";

const SIGN_IN_STEP: Partial<Record<View, string>> = {
  email: "Asking for a sign-in code",
  code: "Entering the emailed code",
  twoFactor: "Entering the authenticator code",
  browser: "Signing in through the browser",
  qr: "Signing in with a QR code",
  manual: "Typing a pairing code",
};

const LAST_EMAIL_KEY = "mce-last-sign-in-email";
const RESEND_SECONDS = 30;
const PAIRING_SECONDS = 300;

function readLastEmail(): string {
  try {
    return localStorage.getItem(LAST_EMAIL_KEY) || "";
  } catch {
    return "";
  }
}

function detectOS(): string {
  const ua = navigator.userAgent;
  if (/mac os/i.test(ua)) return "macOS";
  if (/windows/i.test(ua)) return "Windows";
  if (/linux/i.test(ua)) return "Linux";
  return "Unknown OS";
}

function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Bring the app back in front of the browser once it is signed in. */
async function focusAppWindow(): Promise<void> {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    await win.unminimize().catch(() => {});
    await win.show().catch(() => {});
    await win.setFocus();
  } catch { /* not in the desktop app */ }
}

export default function LoginPage() {
  const { t: tr } = useTranslation();
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const [view, setView] = useState<View>("email");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);

  // Email code
  const [email, setEmail] = useState(readLastEmail);
  const [request, setRequest] = useState<EmailSignInRequest | null>(null);
  const [code, setCode] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [resendIn, setResendIn] = useState(0);

  // Browser, QR and pairing code
  const [pairingCode, setPairingCode] = useState("");
  const [pairingLeft, setPairingLeft] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [unverified, setUnverified] = useState<{ email: string; message: string } | null>(null);
  const stopWatchingRef = useRef<(() => void) | null>(null);
  // Goes up whenever the person moves on, so a slow answer can't pull them back.
  const attemptRef = useRef(0);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      attemptRef.current += 1;
      stopWatchingRef.current?.();
    };
  }, []);

  // The admin sees when people cannot get in (never the address they typed).
  useEffect(() => {
    if (error) trackProblem("sign_in", error, { step: SIGN_IN_STEP[view] ?? "" });
  }, [error, view]);

  const counting = resendIn > 0 || pairingLeft > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => {
      setResendIn((s) => Math.max(0, s - 1));
      setPairingLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [counting]);

  function stopPairing() {
    stopWatchingRef.current?.();
    stopWatchingRef.current = null;
    setPairingCode("");
    setQrDataUrl("");
    setPairingLeft(0);
  }

  function show(next: View) {
    attemptRef.current += 1;
    stopPairing();
    setBusy(false);
    setError("");
    setCode("");
    setTwoFactorCode("");
    setManualCode("");
    setView(next);
  }

  function signedIn(user: AuthUser, method: "email_code" | "pairing") {
    trackLogin(method);
    trackDevicePaired();
    if (method === "pairing") void focusAppWindow();
    try {
      localStorage.setItem(LAST_EMAIL_KEY, user.email);
    } catch { /* the address just won't be filled in next time */ }
    setUser(user);
  }

  // ── Email code ──

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    if (busy || !online) return;
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) {
      setError(t("login.email.invalid", "Enter a full email address, like name@church.org."));
      return;
    }
    const attempt = ++attemptRef.current;
    setBusy(true);
    setError("");
    const result = await requestEmailCode(address);
    if (attempt !== attemptRef.current) return;
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setRequest(result.request);
    setCode("");
    setResendIn(RESEND_SECONDS);
    setView("code");
  }

  async function submitCode(digits: string, authenticatorCode?: string) {
    if (busy || !request) return;
    const attempt = ++attemptRef.current;
    setBusy(true);
    setError("");
    const result = await verifyEmailCode(request, digits, authenticatorCode);
    // The session is already saved by now, so a finished sign-in always goes through.
    if (result.status === "signed_in") {
      signedIn(result.user, "email_code");
      return;
    }
    if (attempt !== attemptRef.current) return;
    setBusy(false);
    if (result.status === "two_factor") {
      setView("twoFactor");
      return;
    }
    setError(result.error);
    if (result.code === "wrong_two_factor") {
      setTwoFactorCode("");
    } else if (result.code) {
      // A used-up code can't be retried from the authenticator step: go back for a new one.
      setCode("");
      setView("code");
      if (result.code !== "wrong_code") setResendIn(0);
    }
  }

  function changeCode(value: string) {
    if (busy) return;
    const digits = value.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    if (digits) setError("");
    if (digits.length === 6) void submitCode(digits);
  }

  // ── Browser, QR and pairing code ──

  async function openInBrowser(target: string) {
    const params = new URLSearchParams({ code: target, os: detectOS() });
    const url = `${getDashboardBaseForAuth()}/device?${params.toString()}`;
    try {
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl(url);
    } catch {
      window.open(url, "_blank");
    }
  }

  async function startPairing(next: "browser" | "qr") {
    show(next);
    const attempt = attemptRef.current;
    setBusy(true);
    resetPairingApiBase();
    const result = await createPairingCode("MakeChurchEazy");
    if (attempt !== attemptRef.current) return;
    setBusy(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setPairingCode(result.code);
    setPairingLeft(PAIRING_SECONDS);
    const fail = (message: string) => {
      stopPairing();
      setError(message);
    };
    stopWatchingRef.current = watchPairingStatus(result.code, {
      onAuthorized: (user) => signedIn(user, "pairing"),
      onExpired: () => setPairingLeft(0),
      onError: fail,
      onVersionBlocked: fail,
      onVerificationRequired: (address, _name, message) => setUnverified({ email: address, message }),
    });
    if (next === "browser") {
      await openInBrowser(result.code);
      return;
    }
    // Black on white: every scanner reads this. (Reversed codes fail in some.)
    const image = await QRCode.toDataURL(
      `${getDashboardBaseForAuth()}/pair/mobile?code=${result.code}`,
      { width: 480, margin: 2, color: { dark: "#000000", light: "#FFFFFF" } },
    ).catch(() => "");
    if (attempt === attemptRef.current) setQrDataUrl(image);
  }

  async function submitManualCode(event: FormEvent) {
    event.preventDefault();
    if (busy || manualCode.length !== 8) return;
    setBusy(true);
    setError("");
    const result = await redeemPairingCode(manualCode);
    if (result.success) {
      signedIn(result.user, "pairing");
      return;
    }
    setBusy(false);
    setError(result.error);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${getDashboardBaseForAuth()}/device?code=${pairingCode}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* the code is on screen */ }
  }

  const config = readDesktopConfigCache() || DEFAULT_DESKTOP_CONFIG;
  const pairingExpired = Boolean(pairingCode) && pairingLeft <= 0;
  const errorLine = error ? <p className="login__error" role="alert">{error}</p> : null;
  const useEmail = (
    <button type="button" className="login-btn" onClick={() => show("email")}>
      {t("login.browser.useEmail", "Use email instead")}
    </button>
  );
  const pairingStatus = pairingCode ? (
    <p className="login__status" role="status">
      {pairingExpired
        ? t("login.pairing.expired", "This code has expired.")
        : t("login.pairing.timeLeft", "Waiting for you to finish… {{time}}", { time: formatCountdown(pairingLeft) })}
    </p>
  ) : null;

  return (
    <main className="login">
      <InterfaceLanguagePrompt />
      {config.security.maintenanceMode && (
        <div className="login__maintenance">
          <Settings size={48} />
          <h1 className="login__title">{t("login.maintenance.title")}</h1>
          <p className="login__text">
            {config.security.maintenanceMessage?.trim() || t("login.maintenance.message")}
          </p>
        </div>
      )}

      <div className="login__panel">
        <AppLogo alt="MakeChurchEazy" className="login__logo" />

        {view === "email" && (
          <>
            <h1 className="login__title">{t("login.email.title", "Sign in to MakeChurchEazy")}</h1>
            <p className="login__text">{t("login.email.subtitle", "New here? We'll create your account.")}</p>
            {!online && (
              <div className="app-banner app-banner--warning login__notice" role="alert">
                <div className="app-banner__content">
                  <WifiOff size={16} />
                  <span>
                    <strong>{t("login.offline.title", "You're offline.")}</strong>{" "}
                    {t("login.offline.body", "Connect this computer to the internet to sign in.")}
                  </span>
                </div>
              </div>
            )}
            <form onSubmit={sendCode} noValidate>
              <div className="login-field">
                <label htmlFor="login-email">{t("login.email.label", "Email address")}</label>
                <input
                  id="login-email"
                  className="login-input"
                  type="email"
                  autoFocus
                  autoComplete="email"
                  spellCheck={false}
                  placeholder={t("login.email.placeholder", "you@yourchurch.org")}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(""); }}
                />
              </div>
              {errorLine}
              <button type="submit" className="login-btn login-btn--primary" disabled={busy || !online}>
                {busy ? t("login.email.sending", "Sending your code…") : t("login.email.continue", "Continue with email")}
              </button>
            </form>
            {online && (
              <p className="login__hint">
                <Wifi size={14} />
                {t("login.email.internetHint", "Make sure you're connected to the internet")}
              </p>
            )}
            <div className="login__divider">{t("login.or", "or")}</div>
            <button type="button" className="login-btn" onClick={() => void startPairing("browser")} disabled={!online}>
              {t("login.browser.continue", "Continue in browser")}
              <ExternalLink size={16} />
            </button>
            <p className="login__hint">{t("login.browser.hint", "For Google, a passkey or your password")}</p>
          </>
        )}

        {view === "code" && request && (
          <>
            <h1 className="login__title">{t("login.code.title", "Check your email")}</h1>
            <p className="login__text">
              {t("login.code.sentTo", "We sent a 6-digit code to")}
              <span className="login__email">
                {request.email}{" "}
                <button type="button" className="login-link" onClick={() => show("email")}>
                  {t("login.code.change", "Change")}
                </button>
              </span>
            </p>
            <div className={`login-code${error ? " login-code--error" : ""}`}>
              <div className="login-code__boxes" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <span
                    key={i}
                    className={`login-code__box${i === Math.min(code.length, 5) ? " login-code__box--next" : ""}`}
                  >
                    {code[i] || ""}
                  </span>
                ))}
              </div>
              <input
                className="login-code__input"
                aria-label={t("login.code.label", "6-digit code")}
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => changeCode(e.target.value)}
              />
            </div>
            {error && <p className="login__error login__error--center" role="alert">{error}</p>}
            {busy && <p className="login__status" role="status">{t("login.code.checking", "Signing you in…")}</p>}
            <p className="login__foot">
              {t("login.code.spam", "Nothing yet? Look in Spam or Junk.")}
              <br />
              <button type="button" className="login-link" onClick={() => void sendCode()} disabled={busy || resendIn > 0}>
                {resendIn > 0
                  ? t("login.code.resendIn", "Send a new code in {{seconds}}s", { seconds: resendIn })
                  : t("login.code.resend", "Send a new code")}
              </button>
            </p>
            <button type="button" className="login-btn" onClick={() => show("email")}>{t("login.back", "Back")}</button>
          </>
        )}

        {view === "twoFactor" && (
          <form onSubmit={(e) => { e.preventDefault(); void submitCode(code, twoFactorCode.trim()); }}>
            <h1 className="login__title">{t("login.twoFactor.title", "One more step")}</h1>
            <p className="login__text">
              {t("login.twoFactor.body", "Two-step sign-in is on for this account. Enter the code from your authenticator app, or a recovery code.")}
            </p>
            <div className="login-field">
              <label htmlFor="login-2fa">{t("login.twoFactor.label", "Authenticator code")}</label>
              <input
                id="login-2fa"
                className="login-input login-input--code"
                autoFocus
                autoComplete="one-time-code"
                maxLength={40}
                value={twoFactorCode}
                onChange={(e) => { setTwoFactorCode(e.target.value); setError(""); }}
              />
            </div>
            {errorLine}
            <button type="submit" className="login-btn login-btn--primary" disabled={busy || twoFactorCode.trim().length < 6}>
              {busy ? t("login.code.checking", "Signing you in…") : t("login.twoFactor.submit", "Sign in")}
            </button>
            <button type="button" className="login-btn" onClick={() => show("email")}>{t("login.back", "Back")}</button>
          </form>
        )}

        {view === "browser" && (
          <>
            <h1 className="login__title">{t("login.browser.title", "Finish in your browser")}</h1>
            <p className="login__text">
              {t("login.browser.body", "Sign in on the page we opened, then choose Yes. This app comes back to the front by itself.")}
            </p>
            {errorLine}
            {pairingCode && !pairingExpired ? (
              <>
                <button type="button" className="login-btn login-btn--primary" onClick={() => void openInBrowser(pairingCode)}>
                  {t("login.browser.openAgain", "Open the page again")}
                </button>
                <button type="button" className="login-btn" onClick={() => void copyLink()}>
                  {copied ? t("login.browser.copied", "Link copied") : t("login.browser.copy", "Copy link")}
                </button>
              </>
            ) : (
              <button type="button" className="login-btn login-btn--primary" onClick={() => void startPairing("browser")} disabled={busy}>
                {busy ? t("login.browser.opening", "Opening…") : t("login.browser.retry", "Try again")}
              </button>
            )}
            {useEmail}
            {pairingStatus}
            <p className="login__foot">
              {t("login.browser.otherDevice", "Using another device?")}
              <br />
              <button type="button" className="login-link" onClick={() => void startPairing("qr")}>
                {t("login.browser.scanQr", "Scan a QR code")}
              </button>
              {" · "}
              <button type="button" className="login-link" onClick={() => show("manual")}>
                {t("login.browser.enterCode", "Enter a pairing code")}
              </button>
            </p>
          </>
        )}

        {view === "qr" && (
          <>
            <h1 className="login__title">{t("login.qr.title", "Scan with your phone")}</h1>
            <p className="login__text">{t("login.qr.body", "Open your phone's camera, scan the code and sign in there.")}</p>
            {errorLine}
            {qrDataUrl && !pairingExpired && <img className="login__qr" src={qrDataUrl} alt={t("login.qr.alt", "QR code to sign in")} />}
            {pairingCode && !pairingExpired && <p className="login__pair-code">{formatPairingCodeForDisplay(pairingCode)}</p>}
            {(pairingExpired || !pairingCode) && (
              <button type="button" className="login-btn login-btn--primary" onClick={() => void startPairing("qr")} disabled={busy}>
                {busy ? t("login.qr.loading", "Getting a code…") : t("login.qr.new", "Get a new code")}
              </button>
            )}
            {useEmail}
            {pairingStatus}
          </>
        )}

        {view === "manual" && (
          <form onSubmit={submitManualCode}>
            <h1 className="login__title">{t("login.manual.title", "Enter a pairing code")}</h1>
            <p className="login__text">
              {t("login.manual.body", "Get a code from makechurcheazy.com/devices, then type it here.")}
            </p>
            <div className="login-field">
              <label htmlFor="login-pairing">{t("login.manual.codeLabel", "Pairing code")}</label>
              <input
                id="login-pairing"
                className="login-input login-input--code"
                autoFocus
                placeholder={tr("ui.abcd1234")}
                value={formatPairingCodeForDisplay(manualCode)}
                disabled={busy}
                onChange={(e) => { setManualCode(normalizePairingCode(e.target.value).slice(0, 8)); setError(""); }}
              />
            </div>
            {errorLine}
            <button type="submit" className="login-btn login-btn--primary" disabled={busy || manualCode.length !== 8}>
              {busy ? t("login.code.checking", "Signing you in…") : t("login.twoFactor.submit", "Sign in")}
            </button>
            {useEmail}
          </form>
        )}
      </div>

      {unverified && (
        <ModalDialog
          tone="warning"
          icon={<Mail size={26} />}
          title={t("login.unverified.title", "Verify your email first")}
          hint={unverified.email}
          onClose={() => { setUnverified(null); show("email"); }}
          actions={[
            {
              label: t("login.unverified.useCode", "Email me a code instead"),
              variant: "primary",
              onClick: () => { setEmail(unverified.email); setUnverified(null); show("email"); },
            },
          ]}
        >
          {unverified.message}
        </ModalDialog>
      )}
    </main>
  );
}
