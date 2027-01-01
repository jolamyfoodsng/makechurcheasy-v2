import { useTranslation } from "react-i18next";
import {
  useUpdateDownload,
  updateDownloadManager,
} from "../services/updateDownloadManager";
import { AlertTriangle } from "./icons/NativeIcons";
import ModalDialog, { ModalProgress } from "./ModalDialog";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UpdateCloseAppWarningModal() {
  const { t: tr } = useTranslation();
  const { showAppCloseWarning, progress, version } = useUpdateDownload();

  if (!showAppCloseWarning) return null;

  return (
    <ModalDialog
      tone="warning"
      role="alertdialog"
      zIndex={100001}
      icon={<AlertTriangle size={26} />}
      title={tr("ui.downloadIsStillInProgress")}
      // Only the buttons or the X answer this one: a stray click or Esc must not decide for the person.
      onClose={() => updateDownloadManager.cancelAppClose()}
      closeOnBackdrop={false}
      closeOnEscape={false}
      showClose
      extra={
        <ModalProgress
          label={tr("ui.currentProgress")}
          value={`${progress.percent}%${progress.contentLength > 0 ? ` · ${formatBytes(progress.downloaded)} / ${formatBytes(progress.contentLength)}` : ""}`}
          percent={progress.percent}
        />
      }
      actions={[
        { label: tr("ui.quitAnyway"), variant: "dangerGhost", onClick: () => void updateDownloadManager.confirmAppClose() },
        { label: tr("ui.keepDownloading"), variant: "primary", autoFocus: true, onClick: () => updateDownloadManager.cancelAppClose() },
      ]}
    >
      {tr("ui.makechurcheazyIsCurrentlyDownloadingTheLatestUpdate")} {version ? `(v${version})` : ""}{tr("ui.ifYouCloseTheApplicationNowThe")}
    </ModalDialog>
  );
}
