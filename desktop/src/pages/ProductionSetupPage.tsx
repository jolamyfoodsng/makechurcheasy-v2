/**
 * ProductionSetupPage.tsx — "OBS & vMix setup": pick the streaming software,
 * then follow its steps. OBS gets the Dock as a custom browser dock; vMix gets
 * the Dock in its own window that can stay on top of vMix.
 */

import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, Check, Copy, Loader2, Tv } from "../components/icons/NativeIcons";
import ObsManualSetup from "../components/ObsManualSetup";
import ObsSuccessScreen from "../components/ObsSuccessScreen";
import WatchTutorialButton from "../components/WatchTutorialButton";
import { OBS_LOGO_BASE64 } from "../assets/obsLogoBase64";
import { useAuth } from "../contexts/AuthContext";
import { getEffectivePlan } from "../services/licenseService";
import { VmixClient, loadVmixSettings } from "../services/vmixClient";
import { isVmixDockPinned, openVmixDockWindow, setVmixDockPinned } from "../services/vmixDockWindow";
import { trackProblem, trackVmixConnected } from "../services/activityTracking";
import { useFreeVmixLink } from "../services/freeVmixLink";
import { getPreferredWorkspace, setPreferredWorkspace } from "../services/workspacePreference";
import "./ProductionSetupPage.css";

type Software = "obs" | "vmix";

const VMIX_POLL_MS = 3000;

function useCopy(): [string | null, (id: string, text: string) => void] {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = useCallback((id: string, text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(id);
      window.setTimeout(() => setCopied((current) => (current === id ? null : current)), 2000);
    });
  }, []);
  return [copied, copy];
}

/** One numbered step: a short title, one line of instruction, and its button on the right. */
function Step({
  n,
  done,
  title,
  action,
  children,
}: {
  n: number;
  done?: boolean;
  title: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li className={`setup-step${done ? " setup-step--done" : ""}`}>
      <span className="setup-step__mark" aria-hidden="true">{done ? <Check size={14} /> : n}</span>
      <div className="setup-step__body">
        <h3 className="setup-step__title">{title}</h3>
        {children}
      </div>
      {action ? <div className="setup-step__action">{action}</div> : null}
    </li>
  );
}

/** Read-only link with a Copy button. */
function CopyLink({ id, label, value, copied, onCopy }: { id: string; label: string; value: string; copied: string | null; onCopy: (id: string, text: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="setup-link">
      <input readOnly value={value || "Getting the link…"} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="app-btn" onClick={() => onCopy(id, value)} disabled={!value}>
        {copied === id ? <Check size={14} /> : <Copy size={14} />}
        {copied === id ? t("setup.copied", "Copied") : t("setup.copy2", "Copy")}
      </button>
    </div>
  );
}

/** Opens the vMix Dock window and says whether it opened. */
function useOpenVmixDock() {
  const [state, setState] = useState<"idle" | "opening" | "open">("idle");
  const [error, setError] = useState("");
  const open = useCallback(() => {
    setError("");
    setState("opening");
    setPreferredWorkspace("vmix");
    openVmixDockWindow()
      .then(() => setState("open"))
      .catch((err) => {
        setState("idle");
        setError(err instanceof Error ? err.message : String(err));
        trackProblem("vmix_dock", err, { step: "Opening the vMix Dock window" });
      });
  }, []);
  return { state, error, open };
}

function OpenDockButton({ dock }: { dock: ReturnType<typeof useOpenVmixDock> }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="app-btn app-btn--primary" onClick={dock.open} disabled={dock.state === "opening"}>
      {dock.state === "opening" ? <Loader2 size={16} className="setup-spin" /> : <Tv size={16} />}
      {dock.state === "opening" ? t("setup.opening", "Opening…") : dock.state === "open" ? t("setup.showDock", "Show Dock") : t("setup.openDock", "Open Dock")}
    </button>
  );
}

function DockOpenStatus({ dock }: { dock: ReturnType<typeof useOpenVmixDock> }) {
  const { t } = useTranslation();
  return (
    <>
      {dock.state === "open" && (
        <p className="setup-status setup-status--ok" role="status">
          <span className="setup-status__dot" aria-hidden="true" />
          {t("setup.theDockIsOpenLookForThe", "The Dock is open. Look for the window called “MakeChurchEazy Dock”.")}
        </p>
      )}
      {dock.error && <p className="obs-error" role="alert">{dock.error}</p>}
    </>
  );
}

/**
 * vMix on the free plan: MakeChurchEazy creates and changes nothing in vMix
 * (as with OBS scenes). The church adds the presentation link to vMix itself.
 */
function VmixFreeSetup() {
  const { t } = useTranslation();
  const { link, opened } = useFreeVmixLink(true);
  const [copied, copy] = useCopy();
  const [overlay] = useState(() => loadVmixSettings().overlay);
  const dock = useOpenVmixDock();

  return (
    <section className="app-surface setup-panel" aria-labelledby="setup-vmix-title">
      <div className="app-surface__header">
        <div>
          <h2 id="setup-vmix-title" className="app-surface__title">{t("setup.setUpVmix", "Set up vMix")}</h2>
          <p className="setup-panel__lead">{t("setup.5StepsOnceOnTheFreePlan", "5 steps, once. On the free plan you add the link to vMix yourself.")}</p>
        </div>
      </div>
      <div className="app-surface__body">
        <div className="app-banner app-banner--warning setup-panel__banner">
          <div className="app-banner__content">
            <AlertCircle size={16} />
            <span>{t("setup.oneClickVmixSetupWithInstantVmix", "One-click vMix setup with instant vMix titles is on the paid plans.")}</span>
          </div>
        </div>
        <ol className="setup-steps">
          <Step n={1} title={t("setup.copyThePresentationLink", "Copy the presentation link")}>
            <CopyLink id="vmix-link" label={t("setup.presentationLink", "Presentation link")} value={link} copied={copied} onCopy={copy} />
          </Step>
          <Step n={2} done={opened} title={t("setup.addItToVmix", "Add it to vMix")}>
            <p>{t("setup.inVmix", "In vMix:")}{" "}<strong>{t("setup.addInputWebBrowser", "Add Input → Web Browser")}</strong>{t("setup.pasteTheLinkSetTheSizeTo", ". Paste the link, set the size to 1920 × 1080 and click OK.")}</p>
            <p className={`setup-status${opened ? " setup-status--ok" : ""}`} role="status">
              <span className="setup-status__dot" aria-hidden="true" />
              {opened ? t("setup.theLinkIsOpen", "The link is open") : t("setup.waitingForTheLinkToOpen", "Waiting for the link to open…")}
            </p>
          </Step>
          <Step n={3} title={t("setup.putItOverYourCameras", "Put it over your cameras")}>
            <p>{t("setup.underTheNewInputInVmixClick", "Under the new input in vMix, click")}{" "}<strong>{overlay}</strong>{" "}{t("setup.toTurnOnOverlay", "to turn on Overlay")}{" "}{overlay}{t("setup.yourCamerasStayVisibleUntilYouShow", ". Your cameras stay visible until you show something.")}</p>
          </Step>
          <Step n={4} done={dock.state === "open"} title={t("setup.openTheDock", "Open the Dock")} action={<OpenDockButton dock={dock} />}>
            <p>{t("setup.itOpensInItsOwnWindowBeside", "It opens in its own window, beside vMix.")}</p>
            <DockOpenStatus dock={dock} />
          </Step>
          <Step n={5} title={t("setup.present", "Present")}>
            <p>{t("setup.clickAVerseSongOrNoteIn", "Click a verse, song or note in the Dock. It should appear in vMix.")}</p>
          </Step>
        </ol>
      </div>
    </section>
  );
}

function VmixSetup() {
  const { t } = useTranslation();
  const [vmixVersion, setVmixVersion] = useState<string | null>(null);
  const [pinned, setPinned] = useState(() => isVmixDockPinned());
  const dock = useOpenVmixDock();
  const settings = useMemo(() => loadVmixSettings(), []);

  useEffect(() => {
    const client = new VmixClient(settings);
    let cancelled = false;
    const check = () => {
      client.getStatus()
        .then((status) => {
          if (cancelled) return;
          setVmixVersion(status.version || "?");
          trackVmixConnected(status.version, status.edition);
        })
        .catch(() => { if (!cancelled) setVmixVersion(null); });
    };
    check();
    const timer = window.setInterval(check, VMIX_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [settings]);

  // Waiting on this page for a minute without vMix answering means the Web Controller step is not working.
  const vmixFound = Boolean(vmixVersion);
  useEffect(() => {
    if (vmixFound) return;
    const timer = window.setTimeout(() => {
      trackProblem("vmix_connect", "vMix was not found after waiting a minute", { step: "Turn on vMix Web Controller" });
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, [vmixFound]);

  const togglePinned = useCallback((next: boolean) => {
    setPinned(next);
    void setVmixDockPinned(next).catch(() => undefined);
  }, []);

  return (
    <section className="app-surface setup-panel" aria-labelledby="setup-vmix-title">
      <div className="app-surface__header">
        <div>
          <h2 id="setup-vmix-title" className="app-surface__title">{t("setup.setUpVmix", "Set up vMix")}</h2>
          <p className="setup-panel__lead">{t("setup.4StepsOnceThenEverythingYouClick", "4 steps, once. Then everything you click shows over your vMix cameras.")}</p>
        </div>
      </div>
      <div className="app-surface__body">
        <ol className="setup-steps">
          <Step n={1} done={Boolean(vmixVersion)} title={t("setup.turnOnVmixWebController", "Turn on vMix Web Controller")}>
            <p>{t("setup.inVmix", "In vMix:")}{" "}<strong>{t("setup.settingsWebController", "Settings → Web Controller")}</strong>{t("setup.tick", ", tick")}{" "}<strong>{t("setup.enable", "Enable")}</strong>{t("setup.port2", ", port")}{" "}{settings.port}.</p>
            <p className={`setup-status${vmixVersion ? " setup-status--ok" : ""}`} role="status">
              <span className="setup-status__dot" aria-hidden="true" />
              {vmixVersion ? t("setup.vmixFoundVersion", "vMix found (version {{vmixVersion}})", { vmixVersion }) : t("setup.waitingForVmixAt", "Waiting for vMix at {{host}}:{{port}}…", { host: settings.host, port: settings.port })}
            </p>
          </Step>
          <Step
            n={2}
            title={t("setup.openTheDock", "Open the Dock")}
            done={dock.state === "open"}
            action={<OpenDockButton dock={dock} />}
          >
            <p>{t("setup.itOpensInItsOwnWindowBeside", "It opens in its own window, beside vMix.")}</p>
            <label className="setup-check">
              <input type="checkbox" checked={pinned} onChange={(e) => togglePinned(e.target.checked)} />
              <span>{t("setup.keepTheDockOnTopOfVmix", "Keep the Dock on top of vMix")}</span>
            </label>
            <DockOpenStatus dock={dock} />
          </Step>
          <Step n={3} title={t("setup.clickSetUpVmixInTheDock", "Click “Set up vMix” in the Dock")}>
            <p>{t("setup.itAddsOneTitle", "It adds one title,")}{" "}<strong>{t("setup.mcePresentation", "MCE Presentation")}</strong>{t("setup.onOverlay1YourOwnInputsStay", ", on Overlay 1. Your own inputs stay as they are.")}</p>
            <p className="setup-note">{t("setup.usingYourOwnVmixTitlesPickThem", "Using your own vMix titles? Pick them in the Dock's vMix card.")}</p>
          </Step>
          <Step n={4} title={t("setup.present", "Present")}>
            <p>{t("setup.clickAVerseSongOrNoteIn2", "Click a verse, song or note in the Dock.")}{" "}<strong>{t("setup.hide", "Hide")}</strong>{" "}{t("setup.takesItOff", "takes it off.")}</p>
          </Step>
        </ol>
      </div>
    </section>
  );
}

function ObsSetup() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [done, setDone] = useState(false);
  return (
    <section className={`app-surface setup-panel ${done ? "setup-panel--success" : "setup-panel--obs"}`} aria-label={t("setup.setUpObsStudio", "Set up OBS Studio")}>
      {done ? <ObsSuccessScreen onContinue={() => navigate("/")} /> : <ObsManualSetup onDone={() => setDone(true)} />}
    </section>
  );
}

/** The vMix mark: a grid of coloured squares. */
function VmixMark() {
  const colors = ["#1d6fe0", "#1d6fe0", "#3fb34f", "#1d6fe0", "#1d6fe0", "#1d6fe0", "#f5a623", "#1d6fe0", "#1d6fe0"];
  return (
    <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
      {colors.map((color, index) => (
        <rect key={index} x={(index % 3) * 12} y={Math.floor(index / 3) * 12} width="10" height="10" rx="1" fill={color} />
      ))}
    </svg>
  );
}

export default function ProductionSetupPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isFreePlan = Boolean(user) && getEffectivePlan(user) === "free";
  // ?software= lets the home page's chips open this page on the one they tapped,
  // instead of whatever was set up last.
  const [searchParams] = useSearchParams();
  const requested = searchParams.get("software");
  const [software, setSoftware] = useState<Software>(() => {
    if (requested === "obs" || requested === "vmix") return requested;
    return getPreferredWorkspace() === "vmix" ? "vmix" : "obs";
  });

  const options: Array<{ id: Software; title: string; desc: string; logo: React.ReactNode }> = [
    { id: "obs", title: t("setup.obsStudio", "OBS Studio"), desc: t("setup.useTheDockInsideObs", "Use the dock inside OBS."), logo: <img src={OBS_LOGO_BASE64} alt="" width={36} height={36} /> },
    { id: "vmix", title: t("setup.vmix", "vMix"), desc: t("setup.useTheDockBesideVmix", "Use the dock beside vMix."), logo: <VmixMark /> },
  ];

  return (
    <div className="app-page">
      <div className="app-page__inner setup-page">
        <header className="app-page__header">
          <div className="app-page__header-copy">
            <p className="app-page__eyebrow">{t("setup.setup", "Setup")}</p>
            <h1 className="app-page__title">{t("setup.obsVmixSetup", "OBS & vMix setup")}</h1>
            <p className="app-page__subtitle">
              {t("setup.chooseTheSoftwareYouUseToStream", "Choose the software you use to stream.")}
            </p>
          </div>
          <WatchTutorialButton page="setup" />
        </header>

        <div className="setup-choice" role="radiogroup" aria-label={t("setup.streamingSoftware", "Streaming software")}>
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={software === option.id}
              className={`setup-choice__option${software === option.id ? " setup-choice__option--active" : ""}`}
              onClick={() => setSoftware(option.id)}
            >
              <span className="setup-choice__logo">{option.logo}</span>
              <span className="setup-choice__text">
                <span className="setup-choice__title">{option.title}</span>
                <span className="setup-choice__desc">{option.desc}</span>
              </span>
              <span className="setup-choice__mark" aria-hidden="true">
                {software === option.id && <Check size={14} />}
              </span>
            </button>
          ))}
        </div>

        {software === "vmix" ? (isFreePlan ? <VmixFreeSetup /> : <VmixSetup />) : <ObsSetup />}
      </div>
    </div>
  );
}
