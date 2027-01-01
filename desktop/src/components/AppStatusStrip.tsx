/**
 * AppStatusStrip.tsx — slim bar at the top of the app.
 *
 *   left:  live status pills (OBS Connected, Listening…)
 *          "Free plan · Upgrade"          (only while the user is on the Free plan)
 *   right: "Having any issues? Contact support · WhatsApp"   (on every page except the Dashboard, whose
 *          help card already carries support and the live class)
 *          "6 days left · Update now"     (only while a forced update is counting down)
 *          "Update available · Update"    (an optional update the user put off; stays
 *                                          until they install it, reopens the dialog)
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import Icon from "./Icon";
import LiveStatusBar from "./LiveStatusBar";
import { AlertTriangle, CheckCircle2, Download, HelpCircle, MessageCircle, RefreshCw } from "./icons/NativeIcons";
import { updateDownloadManager, useUpdateDownload } from "../services/updateDownloadManager";
import { useAdminControls } from "../hooks/useAdminControls";
import { openSupportDialog } from "../services/supportDialog";
import { supportChannelHref } from "./SupportDialog";
import { getCurrentUser } from "../services/authService";
import { getEffectivePlan } from "../services/licenseService";
import { openDashboardSubscriptionPlans } from "../services/subscriptionNavigation";
import {
  formatTimeLeft,
  getLiveCountdown,
  getPublishedForcedUpdateState,
  installLatestUpdate,
  openUpdateDownload,
  requestForcedUpdateModal,
  subscribeForcedUpdateState,
} from "../services/forcedUpdateService";
import "./app-status-strip.css";

type InstallPhase = "idle" | "downloading" | "installing" | "relaunching";

function readIsFreePlan(): boolean {
  try {
    const user = getCurrentUser();
    if (!user) return false;
    return getEffectivePlan(user) === "free";
  } catch {
    return false;
  }
}

export default function AppStatusStrip() {
  const { t: tr } = useTranslation();
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const onDashboard = pathname === "/" || pathname === "";
  const forced = useSyncExternalStore(
    subscribeForcedUpdateState,
    getPublishedForcedUpdateState,
    () => null,
  );
  const [isFree, setIsFree] = useState(readIsFreePlan);
  const [, setTick] = useState(0);
  const [phase, setPhase] = useState<InstallPhase>("idle");
  const [percent, setPercent] = useState(0);

  const optional = useUpdateDownload();
  const [updateError, setUpdateError] = useState<string | null>(null);
  const whatsapp = useAdminControls().support.channels.find((c) => c.kind === "whatsapp" && c.enabled && c.value);

  // Download and install the update inside the app, straight from the releases.
  const startUpdate = useCallback(async (downloadUrl: string) => {
    const isNativeTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
    if (!isNativeTauri) {
      // A browser can't install anything; this is the only case that uses a link.
      void openUpdateDownload(downloadUrl);
      return;
    }
    try {
      setUpdateError(null);
      setPercent(0);
      setPhase("downloading");
      await installLatestUpdate(
        (p) => setPercent(p.contentLength > 0 ? Math.round((p.downloaded / p.contentLength) * 100) : 0),
        (status) => setPhase(status as InstallPhase),
      );
    } catch (err) {
      console.error("[AppStatusStrip] In-app update failed:", err);
      setPhase("idle");
      setUpdateError(err instanceof Error ? err.message : tr("ui.theUpdateCouldNotBeInstalled"));
    }
  }, []);

  // Plan can change after a license refresh; the countdown needs a minute tick.
  useEffect(() => {
    const refresh = () => setIsFree(readIsFreePlan());
    const planId = window.setInterval(refresh, 10_000);
    const tickId = window.setInterval(() => setTick((n) => n + 1), 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(planId);
      window.clearInterval(tickId);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const live = forced ? getLiveCountdown(forced) : null;
  const showUpdate = Boolean(
    forced &&
      forced.active &&
      live &&
      live.hoursRemaining !== null &&
      !live.expired,
  );
  const isEmergency = forced?.lockType === "emergency-lock";

  const urgent = Boolean(live?.finalDay);

  // Optional update reminder: shown whenever the dialog is closed, so putting
  // it off never hides it completely.
  const optionalStatus = optional.status;
  const showOptional =
    !showUpdate &&
    !optional.isModalVisible &&
    (optionalStatus === "available" ||
      optionalStatus === "downloading" ||
      optionalStatus === "ready" ||
      optionalStatus === "installing" ||
      optionalStatus === "relaunching" ||
      optionalStatus === "error");
  const optionalVersion = optional.version ? `v${optional.version.replace(/^v/i, "")}` : "";

  return (
    <div className={`app-status-strip${isFree ? " app-status-strip--free" : ""}`} role="status">
      <div className="app-status-strip__side app-status-strip__side--start">
        <LiveStatusBar inline />
        {isFree && (
          <div className="app-status-strip__chip app-status-strip__chip--plan">
            <Icon name="star" size={13} />
            <span className="app-status-strip__label">{t("sidebar.onFreePlan")}</span>
            <span className="app-status-strip__limits">
              {t("home.strip.freeLimits")}
            </span>
            <button
              type="button"
              className="app-status-strip__action app-status-strip__action--plan"
              onClick={() => void openDashboardSubscriptionPlans({ source: "free-plan-strip" })}
              title={t("home.strip.seePlans")}
            >
              {t("sidebar.upgrade")}
            </button>
          </div>
        )}
      </div>

      <div className="app-status-strip__side app-status-strip__side--end">
        {!onDashboard && (
          <div className="app-status-strip__support">
            <span className="app-status-strip__support-text">{t("home.help.havingIssues")}</span>
            <button
              type="button"
              className="app-status-strip__support-link"
              onClick={openSupportDialog}
              title={t("home.help.openSupport")}
            >
              <HelpCircle size={13} aria-hidden="true" />
              {t("home.help.contactSupport")}
            </button>
            {whatsapp && (
              <a
                className="app-status-strip__support-link"
                href={supportChannelHref(whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                title={whatsapp.label}
              >
                <MessageCircle size={13} aria-hidden="true" />
                {tr("ui.whatsapp")}
              </a>
            )}
          </div>
        )}
        {showOptional && (
          <div
            className={`app-status-strip__chip app-status-strip__chip--optional${
              optionalStatus === "error" ? " app-status-strip__chip--optional-error" : ""
            }`}
          >
            {optionalStatus === "error" ? (
              <AlertTriangle size={13} aria-hidden="true" />
            ) : optionalStatus === "ready" ? (
              <CheckCircle2 size={13} aria-hidden="true" />
            ) : optionalStatus === "available" ? (
              <Download size={13} aria-hidden="true" />
            ) : (
              <RefreshCw size={13} aria-hidden="true" />
            )}
            <button
              type="button"
              className="app-status-strip__label app-status-strip__label--button"
              onClick={() => updateDownloadManager.openModal()}
              title={tr("ui.showUpdateDetails")}
            >
              {optionalStatus === "available" && `${tr("ui.updateAvailableShort")}${optionalVersion ? ` · ${optionalVersion}` : ""}`}
              {optionalStatus === "downloading" &&
                (optional.progress.percent > 0
                  ? tr("ui.downloadingUpdate", { percent: optional.progress.percent })
                  : tr("ui.downloadingUpdate2"))}
              {optionalStatus === "ready" && tr("ui.ready", { value: optionalVersion || tr("ui.update") })}
              {optionalStatus === "installing" && tr("ui.installingUpdate")}
              {optionalStatus === "relaunching" && tr("ui.restarting")}
              {optionalStatus === "error" && tr("ui.updateFailed")}
            </button>
            {(optionalStatus === "available" || optionalStatus === "ready" || optionalStatus === "error") && (
              <button
                type="button"
                className="app-status-strip__optional-btn"
                onClick={() => {
                  if (optionalStatus === "ready") void updateDownloadManager.installNow();
                  else if (optionalStatus === "error") updateDownloadManager.retry();
                  else updateDownloadManager.openModal();
                }}
                title={
                  optionalStatus === "ready"
                    ? tr("ui.restartMakechurcheazyToFinishUpdating")
                    : tr("ui.updateTo", { value: optionalVersion || tr("ui.theLatestVersion") })
                }
              >
                {optionalStatus === "ready" ? tr("ui.restart") : optionalStatus === "error" ? tr("ui.tryAgain") : tr("ui.update")}
              </button>
            )}
          </div>
        )}
        {showUpdate && live && live.hoursRemaining !== null && (
          <div
            className={`app-status-strip__chip ${
              urgent ? "app-status-strip__chip--urgent" : "app-status-strip__chip--update"
            }`}
          >
            <Icon name={isEmergency ? "warning" : "system_update"} size={13} />
            <button
              type="button"
              className="app-status-strip__label app-status-strip__label--button"
              onClick={() => requestForcedUpdateModal()}
              title={updateError ?? tr("ui.showUpdateDetails")}
            >
              {updateError
                ? tr("ui.updateFailed")
                : isEmergency
                  ? tr("ui.maintenanceIn", { value: formatTimeLeft(live.hoursRemaining).replace(" left", "") })
                  : formatTimeLeft(live.hoursRemaining)}
            </button>
            {!isEmergency && forced && (
              <button
                type="button"
                className="app-status-strip__action app-status-strip__action--update"
                disabled={phase !== "idle"}
                onClick={() => void startUpdate(forced.downloadUrl)}
                title={tr("ui.updateToV", { value: forced.requiredVersion || tr("ui.theLatestVersion") })}
              >
                {phase === "idle" && (updateError ? tr("ui.tryAgain") : tr("ui.updateNow"))}
                {phase === "downloading" && (percent > 0 ? tr("ui.downloading", { percent }) : tr("ui.downloading2"))}
                {phase === "installing" && tr("ui.installing")}
                {phase === "relaunching" && tr("ui.restarting")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
