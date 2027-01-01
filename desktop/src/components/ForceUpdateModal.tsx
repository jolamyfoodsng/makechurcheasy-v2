/**
 * ForceUpdateModal.tsx — Blocking modal shown when the app version is too old.
 *
 * Progressive urgency:
 *   - Day 14-20: Persistent (can't dismiss, but app still works)
 *   - Day 21+: Full lockout (app is blocked until updated)
 *
 * The modal downloads and installs the update inline.
 */

import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useState, useCallback, useMemo } from "react";
import {
  checkForUpdate,
  downloadAndInstallVerifiedUpdate,
  type UpdateCheckResult,
  type DownloadProgress,
} from "../services/updateService";
import { getReleaseHighlights } from "../services/releaseNotesService";
import type { Update } from "@tauri-apps/plugin-updater";
import ModalDialog, { ModalProgress, type ModalAction } from "./ModalDialog";
import UpdateReleaseNotes from "./UpdateReleaseNotes";
import { AlertTriangle, Download, Lock, RefreshCw } from "./icons/NativeIcons";

interface ForceUpdateModalProps {
  result: UpdateCheckResult;
  daysOld: number;
  /** If true, app is fully blocked */
  locked: boolean;
}

type UpdateStatus = "prompt" | "downloading" | "installing" | "relaunching" | "error";

function formatCountdown(daysOld: number): string {
  const remaining = Math.max(0, 21 - daysOld);
  if (remaining === 0) return i18n.t("ui.appIsLocked");
  return i18n.t("ui.daysUntilLock", { count: remaining });
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ForceUpdateModal({ result, daysOld, locked }: ForceUpdateModalProps) {
  const { t: tr } = useTranslation();
  const [status, setStatus] = useState<UpdateStatus>("prompt");
  const [progress, setProgress] = useState<DownloadProgress>({ contentLength: 0, downloaded: 0 });
  const [errorMsg, setErrorMsg] = useState("");

  const percentComplete =
    progress.contentLength > 0
      ? Math.round((progress.downloaded / progress.contentLength) * 100)
      : 0;

  const highlights = useMemo(() => {
    return getReleaseHighlights(result.version, result.notes);
  }, [result.version, result.notes]);

  const handleUpdate = useCallback(async () => {
    // If no Update object (fake/test result), check for a real update first
    let update = result.update;
    if (!update) {
      try {
        setStatus("downloading");
        setProgress({ contentLength: 0, downloaded: 0 });
        const realResult = await checkForUpdate();
        if (realResult.update) {
          update = realResult.update;
        } else if (realResult.error) {
          // Network error — can't reach update server
          const isOffline = /network|fetch|failed to fetch|internet|ENOTFOUND|ECONNREFUSED/i.test(realResult.error);
          setErrorMsg(
            isOffline
              ? i18n.t("ui.noInternetConnectionPleaseConnectToThe")
              : realResult.error || i18n.t("ui.couldNotCheckForUpdates")
          );
          setStatus("error");
          return;
        } else {
          // No real update available — app is up to date
          setErrorMsg(i18n.t("ui.yourAppIsAlreadyUpToDate"));
          setStatus("error");
          return;
        }
      } catch (err: any) {
        const msg = err?.message || String(err);
        const isOffline = /network|fetch|failed to fetch|internet|ENOTFOUND|ECONNREFUSED/i.test(msg);
        setErrorMsg(
          isOffline
            ? i18n.t("ui.noInternetConnectionPleaseConnectToThe")
            : msg || i18n.t("ui.couldNotCheckForUpdates")
        );
        setStatus("error");
        return;
      }
    }
    try {
      setStatus("downloading");
      await downloadAndInstallVerifiedUpdate(
        update as Update,
        (p) => setProgress(p),
        (s) => setStatus(s)
      );
    } catch (err: any) {
      console.error("[ForceUpdate] Update failed:", err);
      setErrorMsg(err?.message || i18n.t("ui.updateFailedPleaseTryAgain"));
      setStatus("error");
    }
  }, [result.update]);

  const handleRetry = useCallback(() => {
    setStatus("prompt");
    setProgress({ contentLength: 0, downloaded: 0 });
    setErrorMsg("");
  }, []);

  const isBusy = status === "downloading" || status === "installing" || status === "relaunching";
  const outOfDate = tr("ui.versionOutOfDateDays", { count: daysOld });
  const versionLine = result.version
    ? result.currentVersion
      ? i18n.t("ui.versionAvailableYouHave", { version: result.version, current: result.currentVersion })
      : i18n.t("ui.makechurcheazyIsAvailable", { value: result.version })
    : i18n.t("ui.aNewVersionOfMakechurcheazyIsAvailable");

  const title =
    status === "downloading" ? i18n.t("ui.downloadingUpdate3")
      : status === "installing" ? i18n.t("ui.installingUpdate3")
        : status === "relaunching" ? i18n.t("ui.restartingMakechurcheazy2")
          : status === "error" ? i18n.t("ui.updateFailed")
            : i18n.t("ui.updateRequired2");

  const icon =
    status === "error" ? <AlertTriangle size={26} />
      : status === "prompt" ? (locked ? <Lock size={26} /> : <Download size={26} />)
        : <RefreshCw size={26} />;

  const body =
    status === "prompt" ? (
      <>
        <p>{versionLine} {tr("ui.updateToKeepUsingTheApp")}</p>
        <p>{outOfDate}</p>
      </>
    ) : status === "error" ? (
      <p>{errorMsg}</p>
    ) : status === "relaunching" ? (
      <p>{tr("ui.makechurcheazyWillOpenAgainInAMoment")}</p>
    ) : (
      <p>{tr("ui.keepMakechurcheazyOpenUntilThisFinishes")}</p>
    );

  const extra =
    status === "prompt" && (highlights.length > 0 || result.notes) ? (
      <UpdateReleaseNotes version={result.version} notes={result.notes} maxItems={3} maxHeight={180} />
    ) : status === "downloading" ? (
      <ModalProgress
        label={result.version ? tr("ui.makechurcheazy2", { version: result.version }) : tr("ui.update")}
        value={`${percentComplete}% · ${formatBytes(progress.downloaded)} / ${formatBytes(progress.contentLength)}`}
        percent={percentComplete}
      />
    ) : status === "installing" ? (
      <ModalProgress label={tr("ui.installing2")} value={i18n.t("ui.almostDoneValue")} percent={100} />
    ) : undefined;

  const actions: ModalAction[] =
    status === "prompt"
      ? [{ label: tr("ui.updateNow"), variant: "primary", autoFocus: true, icon: <Download size={14} />, onClick: () => void handleUpdate() }]
      : status === "error"
        ? [{ label: tr("ui.tryAgain"), variant: "primary", autoFocus: true, icon: <RefreshCw size={14} />, onClick: handleRetry }]
        : [];

  // Blocking: no close button, Esc or backdrop. The countdown says how long the app keeps working.
  return (
    <ModalDialog
      tone={status === "error" || locked ? "danger" : "warning"}
      role="alertdialog"
      icon={icon}
      iconBusy={isBusy}
      eyebrow={locked ? tr("ui.appIsLocked") : formatCountdown(daysOld)}
      title={title}
      extra={extra}
      actions={actions}
      width={460}
      zIndex={99999}
    >
      {body}
    </ModalDialog>
  );
}
