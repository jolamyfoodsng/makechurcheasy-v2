/**
 * ProductionSetupPage.tsx — "OBS & vMix setup": pick the streaming software,
 * then follow its steps. OBS gets the Dock as a custom browser dock; vMix gets
 * the Dock in its own window that can stay on top of vMix.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, Check, ChevronDown, Copy, ExternalLink, Eye, EyeOff, Lightbulb, Loader2, PlugZap, SlidersHorizontal, Tv } from "../components/icons/NativeIcons";
import { ObsConnectFlow, friendlyObsError, waitForObsReady } from "../components/ObsConnectFlow";
import { openUrl } from "@tauri-apps/plugin-opener";
import { getDefaultOBSPort } from "../services/desktopConfig";
import { persistOBSWebSocketConfig } from "../services/obsConnectionSettings";
import { OBS_LOGO_BASE64 } from "../assets/obsLogoBase64";
import { useAuth } from "../contexts/AuthContext";
import { writeDockOutputSoftware } from "../dock/dockOutputSoftware";
import { getEffectivePlan } from "../services/licenseService";
import { obsService } from "../services/obsService";
import { useDockBaseUrl } from "../services/overlayUrl";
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
  return (
    <div className="setup-link">
      <input readOnly value={value || "Getting the link…"} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="app-btn" onClick={() => onCopy(id, value)} disabled={!value}>
        {copied === id ? <Check size={14} /> : <Copy size={14} />}
        {copied === id ? "Copied" : "Copy"}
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
  return (
    <button type="button" className="app-btn app-btn--primary" onClick={dock.open} disabled={dock.state === "opening"}>
      {dock.state === "opening" ? <Loader2 size={16} className="setup-spin" /> : <Tv size={16} />}
      {dock.state === "opening" ? "Opening…" : dock.state === "open" ? "Show Dock" : "Open Dock"}
    </button>
  );
}

function DockOpenStatus({ dock }: { dock: ReturnType<typeof useOpenVmixDock> }) {
  return (
    <>
      {dock.state === "open" && (
        <p className="setup-status setup-status--ok" role="status">
          <span className="setup-status__dot" aria-hidden="true" />
          The Dock is open. Look for the window called “MakeChurchEazy Dock”.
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
  const { link, opened } = useFreeVmixLink(true);
  const [copied, copy] = useCopy();
  const [overlay] = useState(() => loadVmixSettings().overlay);
  const dock = useOpenVmixDock();

  return (
    <section className="app-surface setup-panel" aria-labelledby="setup-vmix-title">
      <div className="app-surface__header">
        <div>
          <h2 id="setup-vmix-title" className="app-surface__title">Set up vMix</h2>
          <p className="setup-panel__lead">5 steps, once. On the free plan you add the link to vMix yourself.</p>
        </div>
      </div>
      <div className="app-surface__body">
        <div className="app-banner app-banner--warning setup-panel__banner">
          <div className="app-banner__content">
            <AlertCircle size={16} />
            <span>One-click vMix setup with instant vMix titles is on the paid plans.</span>
          </div>
        </div>
        <ol className="setup-steps">
          <Step n={1} title="Copy the presentation link">
            <CopyLink id="vmix-link" label="Presentation link" value={link} copied={copied} onCopy={copy} />
          </Step>
          <Step n={2} done={opened} title="Add it to vMix">
            <p>In vMix: <strong>Add Input → Web Browser</strong>. Paste the link, set the size to 1920 × 1080 and click OK.</p>
            <p className={`setup-status${opened ? " setup-status--ok" : ""}`} role="status">
              <span className="setup-status__dot" aria-hidden="true" />
              {opened ? "The link is open" : "Waiting for the link to open…"}
            </p>
          </Step>
          <Step n={3} title="Put it over your cameras">
            <p>Under the new input in vMix, click <strong>{overlay}</strong> to turn on Overlay {overlay}. Your cameras stay visible until you show something.</p>
          </Step>
          <Step n={4} done={dock.state === "open"} title="Open the Dock" action={<OpenDockButton dock={dock} />}>
            <p>It opens in its own window, beside vMix.</p>
            <DockOpenStatus dock={dock} />
          </Step>
          <Step n={5} title="Present">
            <p>Click a verse, song or note in the Dock. It should appear in vMix.</p>
          </Step>
        </ol>
      </div>
    </section>
  );
}

function VmixSetup() {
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
          <h2 id="setup-vmix-title" className="app-surface__title">Set up vMix</h2>
          <p className="setup-panel__lead">4 steps, once. Then everything you click shows over your vMix cameras.</p>
        </div>
      </div>
      <div className="app-surface__body">
        <ol className="setup-steps">
          <Step n={1} done={Boolean(vmixVersion)} title="Turn on vMix Web Controller">
            <p>In vMix: <strong>Settings → Web Controller</strong>, tick <strong>Enable</strong>, port {settings.port}.</p>
            <p className={`setup-status${vmixVersion ? " setup-status--ok" : ""}`} role="status">
              <span className="setup-status__dot" aria-hidden="true" />
              {vmixVersion ? `vMix found (version ${vmixVersion})` : `Waiting for vMix at ${settings.host}:${settings.port}…`}
            </p>
          </Step>
          <Step
            n={2}
            title="Open the Dock"
            done={dock.state === "open"}
            action={<OpenDockButton dock={dock} />}
          >
            <p>It opens in its own window, beside vMix.</p>
            <label className="setup-check">
              <input type="checkbox" checked={pinned} onChange={(e) => togglePinned(e.target.checked)} />
              <span>Keep the Dock on top of vMix</span>
            </label>
            <DockOpenStatus dock={dock} />
          </Step>
          <Step n={3} title="Click “Set up vMix” in the Dock">
            <p>It adds one title, <strong>MCE Presentation</strong>, on Overlay 1. Your own inputs stay as they are.</p>
            <p className="setup-note">Using your own vMix titles? Pick them in the Dock&apos;s vMix card.</p>
          </Step>
          <Step n={4} title="Present">
            <p>Click a verse, song or note in the Dock. <strong>Hide</strong> takes it off.</p>
          </Step>
        </ol>
      </div>
    </section>
  );
}

const OBS_MANUAL_VIDEO_URL = "https://youtu.be/i-WnFFnuCMA?si=bnyZ0huirCa_oIaZ&t=16";

/** A row with a label, a value and a Copy button, for the dock's name and address. */
function CopyRow({ id, label, value, copied, onCopy }: { id: string; label: string; value: string; copied: string | null; onCopy: (id: string, text: string) => void }) {
  return (
    <div className="setup-copyrow">
      <span className="setup-copyrow__label">{label}</span>
      <span className="setup-copyrow__value">{value || "Getting the link…"}</span>
      <button type="button" className="app-btn" onClick={() => onCopy(id, value)} disabled={!value}>
        {copied === id ? <Check size={14} /> : <Copy size={14} />}
        {copied === id ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** Manual OBS setup: connect by hand, add the dock by hand, with a video beside it. */
function ObsManualSetup() {
  const [host, setHost] = useState("localhost");
  const [port, setPort] = useState(() => String(getDefaultOBSPort()));
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, copy] = useCopy();
  const base = useDockBaseUrl();
  const dockUrl = `${base}/dock`;

  const testConnection = useCallback(async () => {
    setTesting(true);
    setResult(null);
    setPreferredWorkspace("obs");
    writeDockOutputSoftware("obs");
    try {
      const url = `ws://${host}:${port}`;
      await obsService.connect(url, password || undefined);
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (!obsService.isConnected) {
        trackProblem("obs_connect", obsService.error, { step: "Connecting by hand" });
        setResult({ ok: false, text: friendlyObsError(obsService.error) });
        return;
      }
      await waitForObsReady(url, password || undefined, { current: false }, () => undefined, 30_000);
      await persistOBSWebSocketConfig(url, password || undefined, true);
      setResult({ ok: true, text: "Connected to OBS." });
    } catch (err) {
      trackProblem("obs_connect", err, { step: "Connecting by hand" });
      setResult({ ok: false, text: friendlyObsError(err instanceof Error ? err.message : "") });
    } finally {
      setTesting(false);
    }
  }, [host, port, password]);

  return (
    <div className="setup-manual">
      <div className="setup-manual__steps">
        <section className="setup-manual__step">
          <div className="setup-manual__head">
            <span className="setup-manual__num">1</span>
            <div>
              <h3>Connect to OBS</h3>
              <p>In OBS, open <strong>Tools → WebSocket Server Settings</strong> and enable WebSocket Server.</p>
            </div>
          </div>
          <div className="setup-manual__fields">
            <label className="setup-manual__field">
              <span>Host</span>
              <input value={host} onChange={(e) => setHost(e.target.value)} placeholder="localhost" />
            </label>
            <label className="setup-manual__field">
              <span>Port</span>
              <input value={port} onChange={(e) => setPort(e.target.value)} placeholder="4455" inputMode="numeric" />
            </label>
            <label className="setup-manual__field setup-manual__field--wide">
              <span>Password (optional)</span>
              <span className="setup-manual__password">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Only if you set one in OBS"
                />
                <button
                  type="button"
                  className="setup-manual__eye"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
          </div>
          <div className="setup-manual__test">
            <button type="button" className="app-btn app-btn--primary" onClick={() => void testConnection()} disabled={testing}>
              {testing ? <Loader2 size={16} className="setup-spin" /> : <PlugZap size={16} />}
              Test connection
            </button>
            {result && (
              <span className={`setup-manual__result${result.ok ? " is-ok" : " is-error"}`} role="status">
                {result.ok ? <Check size={14} /> : <AlertCircle size={14} />}
                {result.text}
              </span>
            )}
          </div>
        </section>

        <section className="setup-manual__step setup-manual__step--divided">
          <div className="setup-manual__head">
            <span className="setup-manual__num">2</span>
            <div>
              <h3>Add the dock</h3>
              <p>Open <strong>Docks → Custom Browser Docks</strong> in OBS. Enter the name and URL below, then click Apply.</p>
            </div>
          </div>
          <CopyRow id="dock-name" label="Dock name" value="MakeChurchEazy" copied={copied} onCopy={copy} />
          <CopyRow id="dock-url" label="Dock URL" value={dockUrl} copied={copied} onCopy={copy} />
        </section>
      </div>

      <aside className="setup-manual__aside" aria-label="Video guide">
        <span className="setup-manual__eyebrow">Video guide</span>
        <h3 className="setup-manual__aside-title">Set up OBS manually</h3>
        <button
          type="button"
          className="setup-manual__video"
          onClick={() => void openUrl(OBS_MANUAL_VIDEO_URL).catch(() => window.open(OBS_MANUAL_VIDEO_URL, "_blank", "noopener,noreferrer"))}
          aria-label="Watch the manual OBS setup on YouTube"
        >
          <img src={OBS_LOGO_BASE64} alt="" width={96} height={96} />
          <svg viewBox="0 0 64 44" width="64" height="44" aria-hidden="true">
            <rect width="64" height="44" rx="10" fill="#e02d2d" />
            <path d="M26 12l18 10-18 10z" fill="#ffffff" />
          </svg>
          <img src="/logos/make_church_easy_icon.png" alt="" width={96} height={96} className="setup-manual__video-app" />
        </button>
        <button
          type="button"
          className="setup-manual__watch"
          onClick={() => void openUrl(OBS_MANUAL_VIDEO_URL).catch(() => window.open(OBS_MANUAL_VIDEO_URL, "_blank", "noopener,noreferrer"))}
        >
          <span>Watch on YouTube</span>
          <ExternalLink size={14} aria-hidden="true" />
        </button>
        <div className="setup-manual__tip">
          <Lightbulb size={22} className="setup-manual__tip-icon" aria-hidden="true" />
          <div>
            <strong>Already have the dock?</strong>
            <p>Open <strong>Docks → MakeChurchEazy</strong> in OBS. You can skip step 2.</p>
          </div>
        </div>
      </aside>
    </div>
  );
}

function ObsSetup() {
  const navigate = useNavigate();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [failure, setFailure] = useState("");

  // When the automatic connection fails, the manual steps open by themselves.
  const handleFailure = useCallback((reason: string) => {
    setFailure(reason);
    setAdvancedOpen(true);
  }, []);

  return (
    <section className="app-surface setup-panel" aria-label="Set up OBS Studio">
      <div className="setup-obs__connect">
        <ObsConnectFlow
          embedded
          onNext={() => navigate("/")}
          onSkipDock={() => navigate("/")}
          onFailure={handleFailure}
        />
      </div>

      <div className="setup-advanced">
        <button
          type="button"
          className="setup-advanced__toggle"
          onClick={() => setAdvancedOpen((open) => !open)}
          aria-expanded={advancedOpen}
          aria-controls="setup-advanced-panel"
        >
          <SlidersHorizontal size={22} className="setup-advanced__icon" aria-hidden="true" />
          <span className="setup-advanced__copy">
            <span className="setup-advanced__title">Advanced setup</span>
            <span className="setup-advanced__desc">Set up manually if automatic connection fails.</span>
          </span>
          <ChevronDown size={18} className={`setup-advanced__chevron${advancedOpen ? " is-open" : ""}`} aria-hidden="true" />
        </button>

        {advancedOpen && (
          <div className="setup-advanced__panel" id="setup-advanced-panel">
            {failure && (
              <div className="app-banner app-banner--warning setup-panel__banner" role="alert">
                <div className="app-banner__content">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>Automatic setup couldn&apos;t finish: {failure} Follow these steps, or press Connect to OBS to try again.</span>
                </div>
              </div>
            )}
            <ObsManualSetup />
          </div>
        )}
      </div>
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
    { id: "obs", title: "OBS Studio", desc: "Use the dock inside OBS.", logo: <img src={OBS_LOGO_BASE64} alt="" width={36} height={36} /> },
    { id: "vmix", title: "vMix", desc: "Use the dock beside vMix.", logo: <VmixMark /> },
  ];

  return (
    <div className="app-page">
      <div className="app-page__inner setup-page">
        <header className="app-page__header">
          <div className="app-page__header-copy">
            <p className="app-page__eyebrow">Setup</p>
            <h1 className="app-page__title">OBS &amp; vMix setup</h1>
            <p className="app-page__subtitle">
              Choose the software you use to stream.
            </p>
          </div>
        </header>

        <div className="setup-choice" role="radiogroup" aria-label="Streaming software">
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
