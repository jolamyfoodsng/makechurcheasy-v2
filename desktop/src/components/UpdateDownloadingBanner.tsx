import { useTranslation } from "react-i18next";
import {
  useUpdateDownload,
  updateDownloadManager,
} from "../services/updateDownloadManager";
import { Loader2, ArrowUpRight, CheckCircle2, RotateCw } from "./icons/NativeIcons";
import "./UpdateDownloadingBanner.css";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UpdateDownloadingBanner() {
  const { t: tr } = useTranslation();
  const { status, progress, version, isModalVisible, readyBannerDismissed } = useUpdateDownload();

  if (status === "ready" && !isModalVisible && !readyBannerDismissed) {
    return (
      <aside
        className="update-downloading-banner update-downloading-banner--ready"
        role="status"
        aria-live="polite"
        aria-label={tr("ui.softwareUpdateReadyToInstall")}
      >
        <div className="update-downloading-banner__row">
          <div className="update-downloading-banner__info">
            <CheckCircle2 size={16} className="update-downloading-banner__ready-icon" />
            <div className="update-downloading-banner__text">
              <span>{tr("ui.update")} {version ? `v${version}` : ""} {tr("ui.isReady")}</span>
              <span className="update-downloading-banner__bytes">
                {tr("ui.restartWhenConvenientItAlsoInstallsWhen")}
              </span>
            </div>
          </div>

          <div className="update-downloading-banner__actions">
            <button
              type="button"
              className="update-downloading-banner__btn update-downloading-banner__btn--primary"
              onClick={() => void updateDownloadManager.installNow()}
              title={tr("ui.installTheUpdateAndRestartMakechurcheazy")}
            >
              <RotateCw size={14} />
              <span>{tr("ui.restartNow2")}</span>
            </button>
            <button
              type="button"
              className="update-downloading-banner__btn"
              onClick={() => updateDownloadManager.dismissReadyBanner()}
              title={tr("ui.installWhenICloseMakechurcheazy")}
            >
              <span>{tr("ui.later")}</span>
            </button>
          </div>
        </div>
      </aside>
    );
  }

  const isBusy =
    status === "downloading" ||
    status === "installing" ||
    status === "relaunching";

  // Only display the pinned banner when downloading/installing in the background (modal is closed)
  if (!isBusy || isModalVisible) {
    return null;
  }

  const isDownloading = status === "downloading";
  const isInstalling = status === "installing";
  const isRelaunching = status === "relaunching";

  return (
    <aside
      className="update-downloading-banner"
      role="status"
      aria-live="polite"
      aria-label={tr("ui.softwareUpdateDownloadInProgress")}
    >
      <div className="update-downloading-banner__row">
        <div className="update-downloading-banner__info">
          <Loader2 size={16} className="update-downloading-banner__spinner" />
          <div className="update-downloading-banner__text">
            <span>
              {isDownloading && (
                <>
                  {tr("ui.downloadingUpdate3")} {version ? `v${version}` : ""}...
                  {progress.percent > 0 ? ` (${progress.percent}%)` : ""}
                </>
              )}
              {isInstalling && <>{tr("ui.installingUpdate2")}</>}
              {isRelaunching && <>{tr("ui.restartingMakechurcheazy")}</>}
            </span>
            {isDownloading && progress.contentLength > 0 && (
              <span className="update-downloading-banner__bytes">
                · {formatBytes(progress.downloaded)} {tr("ui.of")} {formatBytes(progress.contentLength)}
              </span>
            )}
          </div>
        </div>

        <div className="update-downloading-banner__actions">
          <button
            type="button"
            className="update-downloading-banner__btn"
            onClick={() => updateDownloadManager.openModal()}
            title={tr("ui.openUpdateDetails")}
          >
            <span>{tr("ui.viewDetails")}</span>
            <ArrowUpRight size={14} />
          </button>
        </div>
      </div>

      <div className="update-downloading-banner__track">
        <div
          className={`update-downloading-banner__fill ${!isDownloading ? "update-downloading-banner__fill--pulse" : ""}`}
          style={{ width: isDownloading ? `${Math.max(4, progress.percent)}%` : "100%" }}
        />
      </div>
    </aside>
  );
}
