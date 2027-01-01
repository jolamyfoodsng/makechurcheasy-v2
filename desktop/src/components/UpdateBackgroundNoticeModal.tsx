import { useTranslation } from "react-i18next";
import {
  useUpdateDownload,
  updateDownloadManager,
} from "../services/updateDownloadManager";
import { CloudDownload } from "./icons/NativeIcons";
import ModalDialog, { ModalProgress } from "./ModalDialog";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UpdateBackgroundNoticeModal() {
  const { t: tr } = useTranslation();
  const { showBackgroundNotice, progress, version } = useUpdateDownload();

  if (!showBackgroundNotice) return null;

  return (
    <ModalDialog
      tone="info"
      zIndex={100000}
      icon={<CloudDownload size={26} />}
      title={tr("ui.yourUpdateWillContinueDownloading")}
      onClose={() => updateDownloadManager.closeBackgroundNotice()}
      extra={
        <ModalProgress
          label={tr("ui.makechurcheazy3", { value: version ? `v${version}` : tr("ui.update") })}
          value={`${progress.percent}%${progress.contentLength > 0 ? ` (${formatBytes(progress.downloaded)} / ${formatBytes(progress.contentLength)})` : ""}`}
          percent={progress.percent}
        />
      }
      hint={tr("ui.youCanCheckLiveProgressAtAny")}
      actions={[
        {
          label: tr("ui.viewDownload"),
          variant: "ghost",
          onClick: () => {
            updateDownloadManager.closeBackgroundNotice();
            updateDownloadManager.openModal();
          },
        },
        { label: tr("ui.gotIt2"), variant: "primary", onClick: () => updateDownloadManager.closeBackgroundNotice() },
      ]}
    >
      {tr("ui.makechurcheazyIsDownloadingTheUpdateInThe")}
    </ModalDialog>
  );
}
