/**
 * ObsManualSetup.tsx — setting up OBS by hand, one step at a time. This is the only OBS setup.
 *
 *   1. Connect to OBS. Step 2 stays locked until this works, then it folds into "OBS connected".
 *   2. Add the dock. "I've added the dock" checks that the Dock is really open in OBS before finishing.
 *
 * Used on the OBS & vMix setup page and in first-time setup. Styles: obsManualSetup.css (theme tokens only).
 */
import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  ArrowRight,
  Check,
  CheckCircle,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Play,
  PlayCircle,
  Zap,
} from "./icons/NativeIcons";
import { OBS_LOGO_BASE64 } from "../assets/obsLogoBase64";
import { writeDockOutputSoftware } from "../dock/dockOutputSoftware";
import { trackObsSetupCompleted, trackProblem } from "../services/activityTracking";
import { getDefaultOBSPort } from "../services/desktopConfig";
import { waitForDockInObs } from "../services/dockPresence";
import { persistOBSWebSocketConfig } from "../services/obsConnectionSettings";
import { friendlyObsError, waitForObsReady } from "../services/obsReady";
import { obsService } from "../services/obsService";
import { fireMilestone } from "../services/onboardingMilestone";
import { useDockBaseUrl, useLanDockBaseUrl } from "../services/overlayUrl";
import { trackObsConnected } from "../services/tracking";
import { setPreferredWorkspace } from "../services/workspacePreference";
import "./obsManualSetup.css";

/** The videos beside the steps. Both use the same one until there is a video only about the dock. */
const SETUP_VIDEO_URL = "https://youtu.be/i-WnFFnuCMA?t=16";
const DOCK_VIDEO_URL = SETUP_VIDEO_URL;
const SETUP_VIDEO_PICTURE = "https://i.ytimg.com/vi/i-WnFFnuCMA/hqdefault.jpg";
const OBS_DOWNLOAD_URL = "https://obsproject.com/download";

const OBS_MENUS = ["File", "Edit", "View", "Docks", "Profile"];
const DOCKS_MENU = ["Scenes", "Sources", "Audio Mixer", "Custom Browser Docks…"];

function openLink(url: string): void {
  void openUrl(url).catch(() => window.open(url, "_blank", "noopener,noreferrer"));
}

function scrollToTop(element: HTMLElement | null): void {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
}

const isThisComputer = (host: string) => /^(localhost|127\.0\.0\.1|\[?::1\]?)$/i.test(host.trim());

function CopyRow({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }).catch(() => { /* the text can still be selected */ });
  };
  return (
    <div className="obs-manual__copyrow">
      <span className="obs-manual__copylabel">{label}</span>
      <span className="obs-manual__copyvalue">{value}</span>
      <button type="button" className="obs-manual__btn" onClick={copy} aria-label={t("setup.copy", "Copy {{label}}", { label })}>
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        <span aria-live="polite">{copied ? t("setup.copied", "Copied") : t("setup.copy2", "Copy")}</span>
      </button>
    </div>
  );
}

function WatchLink({ label, url }: { label: string; url: string }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="obs-manual__watch" onClick={() => openLink(url)} title={t("setup.opensOnYoutubeInYourBrowser", "Opens on YouTube in your browser")}>
      <PlayCircle size={24} aria-hidden="true" />
      <span>{label}</span>
      <ExternalLink size={16} aria-hidden="true" />
    </button>
  );
}

/** A drawing of OBS with Docks → Custom Browser Docks picked out. */
function DocksMenuDrawing() {
  const { t } = useTranslation();
  return (
    <div
      className="obs-manual__window"
      role="img"
      aria-label={t("setup.obsStudioWithTheDocksMenuOpen", "OBS Studio with the Docks menu open at the top left and Custom Browser Docks highlighted")}
    >
      <div className="obs-manual__titlebar"><i /><i /><i /><strong>{t("setup.obsStudio", "OBS Studio")}</strong></div>
      <div className="obs-manual__menubar">
        {OBS_MENUS.map((name) => (
          <span key={name} className={name === "Docks" ? "is-open" : undefined}>
            {name}
            {name === "Docks" && (
              <span className="obs-manual__menu">
                {DOCKS_MENU.map((item, i) => (
                  <span key={item} className={i === DOCKS_MENU.length - 1 ? "is-picked" : undefined}>{item}</span>
                ))}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function ObsManualSetup({
  onDone,
  onBack,
  onSkip,
}: {
  /** The Dock is confirmed open in OBS. */
  onDone: () => void;
  onBack?: () => void;
  /** A way on without finishing, for first-time setup, which has no other way out. */
  onSkip?: () => void;
}) {
  const { t } = useTranslation();
  const [host, setHost] = useState("localhost");
  const [port, setPort] = useState(() => String(getDefaultOBSPort()));
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState("");
  const [editing, setEditing] = useState(false);
  /** No internet: the drawing stands in for the video's picture. */
  const [noPicture, setNoPicture] = useState(false);
  const [connected, setConnected] = useState(() => obsService.isConnected);
  const [check, setCheck] = useState<"idle" | "checking" | "missing">("idle");

  const localBase = useDockBaseUrl();
  const lanBase = useLanDockBaseUrl();
  // OBS on another computer cannot open this computer's "localhost".
  const dockUrl = `${!isThisComputer(host) && lanBase ? lanBase : localBase}/dock`;

  const rootRef = useRef<HTMLDivElement>(null);
  const dockStepRef = useRef<HTMLDivElement>(null);
  const goneRef = useRef({ current: false });

  useEffect(() => {
    const gone = goneRef.current;
    gone.current = false;
    return () => { gone.current = true; };
  }, []);

  useEffect(() => obsService.onStatusChange((status) => setConnected(status === "connected")), []);

  // OBS counts as connected only once a test has finished, so step 2 never opens half way through.
  const onDockStep = connected && !testing && !editing;
  const wasOnDockStep = useRef(onDockStep);
  useEffect(() => {
    if (onDockStep && !wasOnDockStep.current) {
      scrollToTop(rootRef.current);
      dockStepRef.current?.focus({ preventScroll: true });
    }
    if (!onDockStep) setCheck("idle");
    wasOnDockStep.current = onDockStep;
  }, [onDockStep]);

  const testConnection = useCallback(async () => {
    setTesting(true);
    setTestError("");
    const fail = (raw: string | null) => {
      // OBS gives no useful words when nothing answers, so say what to check.
      const passwordRefused = Boolean(raw && /password|authenticat/i.test(raw));
      const nothingAnswered = !raw || /timed out|failed|refused|1006|cannot read|undefined|^connection error:?\s*$/i.test(raw);
      const at = { host: host.trim(), port: port.trim() };
      // Our records stay in English: the "fix your OBS password" email is sent on this exact sentence.
      trackProblem("obs_connect", passwordRefused
        ? "OBS did not accept the password. Check it in Tools → WebSocket Server Settings."
        : nothingAnswered
          ? `Nothing answered at ${at.host}:${at.port}. Check that OBS is open and its WebSocket server is enabled.`
          : friendlyObsError(raw), { step: "Connecting by hand" });
      setTestError(passwordRefused
        ? t("setup.obsPasswordRefused", "OBS did not accept the password. Check it in Tools → WebSocket Server Settings.")
        : nothingAnswered
          ? t("setup.obsNothingAnswered", "Nothing answered at {{host}}:{{port}}. Check that OBS is open and its WebSocket server is enabled.", at)
          : friendlyObsError(raw));
      setEditing(true);
    };
    try {
      const url = `ws://${host.trim()}:${port.trim()}`;
      await obsService.connect(url, password || undefined);
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (!obsService.isConnected) {
        fail(obsService.error);
        return;
      }
      await waitForObsReady(url, password || undefined, goneRef.current, () => undefined, 30_000);
      if (goneRef.current.current) return;
      await persistOBSWebSocketConfig(url, password || undefined, true);
      setPreferredWorkspace("obs");
      writeDockOutputSoftware("obs");
      trackObsConnected();
      fireMilestone("firstDesktopLoginAt");
      setEditing(false);
    } catch (err) {
      fail(err instanceof Error ? err.message : "");
    } finally {
      setTesting(false);
    }
  }, [host, port, password, t]);

  const checkDock = useCallback(async () => {
    setCheck("checking");
    const found = await waitForDockInObs(goneRef.current);
    if (goneRef.current.current) return;
    if (!found) {
      trackProblem("obs_dock", "The Dock was not found in OBS after adding it by hand", { step: "Adding the dock by hand" });
      setCheck("missing");
      return;
    }
    trackObsSetupCompleted("manual", true);
    onDone();
  }, [onDone]);

  return (
    <div className="obs-manual" ref={rootRef}>
      <header className="obs-manual__head">
        <h2 className="obs-manual__title">{t("setup.setUpObsStudio", "Set up OBS Studio")}</h2>
        <p className="obs-manual__desc">{t("setup.twoStepsOnceConnectObsThenAdd", "Two steps, once: connect OBS, then add the dock.")}</p>
      </header>

      <div className="obs-manual__panel">
        {onDockStep && (
          <div className="obs-manual__connected" role="status">
            <CheckCircle size={24} aria-hidden="true" />
            <strong>{t("setup.obsConnected", "OBS connected")}</strong>
            <button type="button" className="obs-manual__btn" onClick={() => setEditing(true)} disabled={check === "checking"}>
              {t("setup.editConnection", "Edit connection")}
            </button>
          </div>
        )}

        <div className="obs-manual__columns">
          {!onDockStep ? (
            <form className="obs-manual__steps" onSubmit={(e) => { e.preventDefault(); void testConnection(); }}>
              <div className="obs-manual__step">
                <span className="obs-manual__num" aria-hidden="true">1</span>
                <div>
                  <h3>{t("setup.connectToObs", "Connect to OBS")}</h3>
                  <p>{t("setup.inObsOpen", "In OBS, open")}{" "}<strong>{t("setup.toolsWebsocketServerSettings", "Tools → WebSocket Server Settings")}</strong>{" "}{t("setup.andEnableTheWebsocketServer", "and enable the WebSocket server.")}</p>
                  <p>
                    {t("setup.dontHaveObsYet", "Don't have OBS yet?")}{" "}
                    <button type="button" className="obs-manual__inline" onClick={() => openLink(OBS_DOWNLOAD_URL)}>
                      {t("setup.downloadItFree", "Download it free")}
                    </button>
                  </p>
                </div>
              </div>
              <div className="obs-manual__fields">
                <label className="obs-manual__field">
                  <span>{t("setup.host", "Host")}</span>
                  <input value={host} onChange={(e) => setHost(e.target.value)} placeholder="localhost" required disabled={testing} />
                </label>
                <label className="obs-manual__field">
                  <span>{t("setup.port", "Port")}</span>
                  <input value={port} onChange={(e) => setPort(e.target.value)} placeholder="4455" inputMode="numeric" required disabled={testing} />
                </label>
                <div className="obs-manual__field obs-manual__field--wide">
                  <label htmlFor="obs-manual-password">{t("setup.passwordOptional", "Password (optional)")}</label>
                  <span className="obs-manual__password">
                    <input
                      id="obs-manual-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t("setup.onlyIfYouSetOneInObs", "Only if you set one in OBS")}
                      autoComplete="off"
                      disabled={testing}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((shown) => !shown)}
                      aria-label={showPassword ? t("setup.hidePassword", "Hide password") : t("setup.showPassword", "Show password")}
                      title={showPassword ? t("setup.hidePassword", "Hide password") : t("setup.showPassword", "Show password")}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </span>
                </div>
              </div>
              {testError && <p className="obs-error" role="alert">{testError}</p>}
              <div className="obs-manual__actions">
                <button type="submit" className="obs-manual__btn obs-manual__btn--primary" disabled={testing}>
                  {testing ? <Loader2 size={18} className="obs-manual__spin" aria-hidden="true" /> : <Zap size={18} aria-hidden="true" />}
                  {testing ? t("setup.testing", "Testing…") : t("setup.testConnection", "Test connection")}
                </button>
                {onBack && <button type="button" className="obs-manual__btn" onClick={onBack} disabled={testing}>{t("setup.back", "Back")}</button>}
                {onSkip && <button type="button" className="obs-manual__btn" onClick={onSkip} disabled={testing}>{t("setup.skipForNow", "Skip for now")}</button>}
              </div>
              <div className="obs-manual__locked">
                <span className="obs-manual__num" aria-hidden="true">2</span>
                <span>{t("setup.addTheDock", "Add the dock")}</span>
                <Lock size={18} aria-hidden="true" />
                <span className="obs-manual__lockednote">{t("setup.opensWhenObsIsConnected", "Opens when OBS is connected")}</span>
              </div>
            </form>
          ) : (
            <div className="obs-manual__steps">
              <div className="obs-manual__step" ref={dockStepRef} tabIndex={-1}>
                <span className="obs-manual__num" aria-hidden="true">2</span>
                <div>
                  <h3>{t("setup.addTheDock", "Add the dock")}</h3>
                  <p>
                    {t("setup.atTheTopLeftOfObsOpen", "At the top left of OBS, open")}{" "}<strong>{t("setup.docksCustomBrowserDocks", "Docks → Custom Browser Docks")}</strong>{t("setup.copyTheseDetailsIntoANewRow", ". Copy these details into a new row and click Apply.")}
                  </p>
                </div>
              </div>
              <CopyRow label={t("setup.dockName", "Dock name")} value="MakeChurchEazy" />
              <CopyRow label={t("setup.dockUrl", "Dock URL")} value={dockUrl} />
              {check === "missing" && (
                <p className="obs-error" role="alert">
                  {t("setup.weCantSeeTheDockInObs", "We can't see the Dock in OBS yet. Check that the URL is copied exactly, click Apply, and make sure the MakeChurchEazy dock is showing in OBS. Then try again.")}
                </p>
              )}
              <div className="obs-manual__actions">
                <button
                  type="button"
                  className="obs-manual__btn obs-manual__btn--primary"
                  onClick={() => void checkDock()}
                  disabled={check === "checking"}
                >
                  {check === "checking" && <Loader2 size={18} className="obs-manual__spin" aria-hidden="true" />}
                  {check === "checking" ? t("setup.lookingForTheDockInObs", "Looking for the Dock in OBS…") : t("setup.iveAddedTheDock", "I've added the dock")}
                  {check !== "checking" && <ArrowRight size={18} aria-hidden="true" />}
                </button>
                {check === "missing" && onSkip && (
                  <button type="button" className="obs-manual__btn" onClick={onSkip}>{t("setup.skipForNow", "Skip for now")}</button>
                )}
              </div>
              <p className="obs-manual__note">{t("setup.alreadyAddedItOpenDocksMakechurcheazy", "Already added it? Open Docks → MakeChurchEazy.")}</p>
            </div>
          )}

          <aside className="obs-manual__aside" aria-label={t("setup.videoGuide", "Video guide")}>
            <span className="obs-manual__eyebrow">{t("setup.videoGuide", "Video guide")}</span>
            {!onDockStep ? (
              <>
                <h3>{t("setup.setUpObsManually", "Set up OBS manually")}</h3>
                <button
                  type="button"
                  className={`obs-manual__video${noPicture ? "" : " obs-manual__video--picture"}`}
                  onClick={() => openLink(SETUP_VIDEO_URL)}
                  aria-label={t("setup.watchTheManualObsSetupOnYoutube", "Watch the manual OBS setup on YouTube")}
                >
                  {noPicture
                    ? <img src={OBS_LOGO_BASE64} alt="" />
                    : <img className="obs-manual__picture" src={SETUP_VIDEO_PICTURE} alt="" onError={() => setNoPicture(true)} />}
                  <span className="obs-manual__play" aria-hidden="true"><Play size={24} fill="currentColor" /></span>
                  {noPicture && <img src="/logos/make_church_easy_icon.png" alt="" />}
                </button>
                <WatchLink label={t("setup.watchSetupTutorial", "Watch setup tutorial")} url={SETUP_VIDEO_URL} />
              </>
            ) : (
              <>
                <h3>{t("setup.findCustomBrowserDocksInObs", "Find Custom Browser Docks in OBS")}</h3>
                <DocksMenuDrawing />
                <WatchLink label={t("setup.watchDockTutorial", "Watch dock tutorial")} url={DOCK_VIDEO_URL} />
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
