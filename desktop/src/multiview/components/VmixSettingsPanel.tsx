import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, CheckCircle, ExternalLink, RefreshCw } from "../../components/icons/NativeIcons";
import {
  DEFAULT_VMIX_SETTINGS,
  VMIX_OVERLAY_CHANNELS,
  VmixClient,
  VmixError,
  loadVmixSettings,
  saveVmixSettings,
  type VmixOverlayChannel,
  type VmixSettings,
} from "../../services/vmixClient";
import { requestVmixResync } from "../../services/vmixOutputEngine";
import { openVmixDockWindow } from "../../services/vmixDockWindow";
import "./VmixSettingsPanel.css";

const POLL_MS = 3000;

type Connection =
  | { state: "checking" }
  | { state: "connected"; version: string }
  | { state: "error"; messageKey: string };

function errorKey(error: unknown): string {
  const code = error instanceof VmixError ? error.code : "unreachable";
  if (code === "not_vmix") {
    return "vmixSettings.notVmix";
  }
  if (code === "http") return "vmixSettings.http";
  return "vmixSettings.unreachable";
}

/**
 * Settings → vMix: where MakeChurchEazy finds vMix and how it shows things there.
 * Uses the same saved settings as the vMix Dock card, so a change here applies there too.
 */
export function VmixSettingsPanel({ isFreePlan }: { isFreePlan: boolean }) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<VmixSettings>(() => loadVmixSettings());
  // Host and port are typed freely and saved when the field is left.
  const [hostDraft, setHostDraft] = useState(settings.host);
  const [portDraft, setPortDraft] = useState(String(settings.port));
  const [connection, setConnection] = useState<Connection>({ state: "checking" });
  const [dockError, setDockError] = useState("");

  const client = useMemo(() => new VmixClient(settings), [settings]);

  const check = useCallback(async () => {
    try {
      const status = await client.getStatus();
      setConnection({ state: "connected", version: status.version || "?" });
    } catch (err) {
      setConnection({ state: "error", messageKey: errorKey(err) });
    }
  }, [client]);

  useEffect(() => {
    void check();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [check]);

  const apply = useCallback((patch: Partial<VmixSettings>) => {
    setSettings((prev) => {
      const next = saveVmixSettings({ ...prev, ...patch });
      setHostDraft(next.host);
      setPortDraft(String(next.port));
      return next;
    });
    requestVmixResync();
  }, []);

  const commitAddress = () => {
    if (hostDraft.trim() === settings.host && portDraft.trim() === String(settings.port)) return;
    setConnection({ state: "checking" });
    apply({ host: hostDraft, port: Number(portDraft) });
  };

  const testNow = () => {
    commitAddress();
    setConnection({ state: "checking" });
    void check();
  };

  const resetAddress = () => {
    setConnection({ state: "checking" });
    apply({ host: DEFAULT_VMIX_SETTINGS.host, port: DEFAULT_VMIX_SETTINGS.port });
  };

  const openDock = () => {
    setDockError("");
    openVmixDockWindow().catch((err) => setDockError(err instanceof Error ? err.message : String(err)));
  };

  const statusTone = connection.state === "connected" ? "ok" : connection.state === "checking" ? "wait" : "off";

  return (
    <>
      <div className="settings-section">
        <div className="section-header">
          <h3 className="section-title">{t("vmixSettings.connection")}</h3>
          <p className="section-desc">{t("vmixSettings.connectionDesc")}</p>
        </div>

        <div className="settings-card fields-rows-stack">
          <div className={`vmix-settings__status vmix-settings__status--${statusTone}`} role="status">
            <span className="vmix-settings__dot" aria-hidden="true" />
            <div className="vmix-settings__status-text">
              <strong>
                {connection.state === "connected"
                  ? t("vmixSettings.connectedTo", { version: connection.version })
                  : connection.state === "checking"
                    ? t("vmixSettings.looking")
                    : t("vmixSettings.notFound")}
              </strong>
              <span>
                {connection.state === "connected"
                  ? t("vmixSettings.answering", { address: `${settings.host}:${settings.port}` })
                  : connection.state === "checking"
                    ? t("vmixSettings.checkingAt", { address: `${settings.host}:${settings.port}` })
                    : t(connection.messageKey, { address: `${settings.host}:${settings.port}` })}
              </span>
            </div>
          </div>

          <hr className="settings-divider" />

          <div className="form-group">
            <label className="form-label" htmlFor="vmix-host">{t("vmixSettings.address")}</label>
            <div className="custom-input-container vmix-settings__address">
              <input
                id="vmix-host"
                type="text"
                className="custom-textbox"
                value={hostDraft}
                onChange={(e) => setHostDraft(e.target.value)}
                onBlur={commitAddress}
                onKeyDown={(e) => { if (e.key === "Enter") commitAddress(); }}
                placeholder={DEFAULT_VMIX_SETTINGS.host}
                spellCheck={false}
              />
              <input
                type="number"
                className="custom-textbox vmix-settings__port"
                aria-label={t("vmixSettings.port")}
                value={portDraft}
                min={1}
                max={65535}
                onChange={(e) => setPortDraft(e.target.value)}
                onBlur={commitAddress}
                onKeyDown={(e) => { if (e.key === "Enter") commitAddress(); }}
                placeholder={String(DEFAULT_VMIX_SETTINGS.port)}
              />
              <button
                type="button"
                className="action-btn btn-primary"
                onClick={testNow}
                disabled={connection.state === "checking"}
                title={t("vmixSettings.testHint")}
              >
                {connection.state === "checking"
                  ? (<><RefreshCw size={14} className="animate-spin" /><span>{t("vmixSettings.checking")}</span></>)
                  : (<><CheckCircle size={14} /><span>{t("vmixSettings.test")}</span></>)}
              </button>
            </div>
            <span className="vmix-settings__hint">
              {t("vmixSettings.addressHint", { host: DEFAULT_VMIX_SETTINGS.host, port: DEFAULT_VMIX_SETTINGS.port })}{" "}
              <button type="button" className="vmix-settings__link" onClick={resetAddress}>{t("vmixSettings.useDefaults")}</button>
            </span>
          </div>
        </div>
      </div>

      <div className="settings-section">
        <div className="section-header">
          <h3 className="section-title">{t("vmixSettings.showing")}</h3>
          <p className="section-desc">{t("vmixSettings.showingDesc")}</p>
        </div>

        {isFreePlan && (
          <div className="vmix-settings__notice" role="note">
            <AlertCircle size={16} />
            <span>{t("vmixSettings.freeNote")}</span>
          </div>
        )}

        <div className="settings-card fields-rows-stack">
          <div className="switch-row vmix-settings__row">
            <div className="switch-left">
              <span className="switch-title">{t("vmixSettings.output")}</span>
              <span className="switch-subtitle">
                {settings.outputMode === "titles"
                  ? t("vmixSettings.titlesHint")
                  : t("vmixSettings.browserHint")}
              </span>
            </div>
            <select
              className="custom-select vmix-settings__select"
              value={settings.outputMode}
              onChange={(e) => apply({ outputMode: e.target.value === "browser" ? "browser" : "titles" })}
              aria-label={t("vmixSettings.output")}
            >
              <option value="titles">{t("vmixSettings.titles")}</option>
              <option value="browser">{t("vmixSettings.browser")}</option>
            </select>
          </div>

          <hr className="settings-divider" />

          <div className="switch-row vmix-settings__row">
            <div className="switch-left">
              <span className="switch-title">{t("vmixSettings.overlay")}</span>
              <span className="switch-subtitle">{t("vmixSettings.overlayHint")}</span>
            </div>
            <select
              className="custom-select vmix-settings__select"
              value={settings.overlay}
              onChange={(e) => apply({ overlay: Number(e.target.value) as VmixOverlayChannel })}
              aria-label={t("vmixSettings.overlay")}
            >
              {VMIX_OVERLAY_CHANNELS.map((channel) => (
                <option key={channel} value={channel}>{t("vmixSettings.overlayN", { number: channel })}</option>
              ))}
            </select>
          </div>

          <hr className="settings-divider" />

          <div className="switch-row vmix-settings__row">
            <div className="switch-left">
              <span className="switch-title">{t("vmixSettings.auto")}</span>
              <span className="switch-subtitle">{t("vmixSettings.autoHint")}</span>
            </div>
            <label className="switch-toggle-label">
              <input
                type="checkbox"
                checked={settings.autoOverlay}
                onChange={() => apply({ autoOverlay: !settings.autoOverlay })}
              />
              <span className="switch-slider" />
            </label>
          </div>
        </div>
      </div>

      <div className="settings-section">
        <div className="section-header">
          <h3 className="section-title">{t("vmixSettings.dock")}</h3>
          <p className="section-desc">
            {isFreePlan
              ? t("vmixSettings.dockFree")
              : t("vmixSettings.dockPaid")}
          </p>
        </div>
        <div className="settings-card">
          <button type="button" className="action-btn" onClick={openDock}>
            <ExternalLink size={14} />
            <span>{t("vmixSettings.openDock")}</span>
          </button>
          {dockError && <p className="vmix-settings__error" role="alert">{dockError}</p>}
        </div>
      </div>
    </>
  );
}
