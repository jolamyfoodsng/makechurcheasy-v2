/** Dialogs.tsx — every question and notice of the Multi-View editor. */

import { useTranslation } from "react-i18next";
import ModalDialog, { type ModalAction } from "../../components/ModalDialog";
import { AlertTriangle, Lock, Radio, Trash2, Upload, Video } from "./icons";
import type { MediaItem } from "../../library/libraryTypes";
import { openDashboardSubscriptionPlans } from "../../services/subscriptionNavigation";
import { mediaBoxUrl } from "../screens/mediaUrl";

export type Dialog =
  | { kind: "unsaved"; go: () => void }
  | { kind: "plan" }
  | { kind: "live"; go: () => void }
  | { kind: "deleteField"; name: string; go: () => void }
  | { kind: "pick"; only?: "image"; pick: (media: MediaItem) => void }
  | { kind: "limit"; what: "images" | "videos" }
  | { kind: "error"; text: string };

export default function Dialogs({ dialog, name, plan, library, importing, onClose, onSave, onImport }: {
  dialog: Dialog; name: string; plan: string; library: MediaItem[]; importing: boolean; onClose: () => void; onSave: (go: () => void) => void; onImport: () => void;
}) {
  const { t } = useTranslation();
  const cancel: ModalAction = { label: t("common.cancel", "Cancel"), onClick: onClose };
  const upgrade: ModalAction = { label: t("multiviewBuilder.seePlans", "See plans"), variant: "primary", onClick: () => { onClose(); void openDashboardSubscriptionPlans({ source: "multiview-builder" }); } };
  const plain = { interpolation: { escapeValue: false } };
  switch (dialog.kind) {
    case "unsaved":
      return (
        <ModalDialog tone="warning" icon={<AlertTriangle size={26} />} onClose={onClose} title={t("multiviewBuilder.unsavedTitle", "Save your changes?")} actions={[
          { label: t("multiviewBuilder.dontSave", "Don't save"), onClick: () => { onClose(); dialog.go(); } },
          { label: t("multiviewBuilder.save", "Save screen"), variant: "primary", onClick: () => { onClose(); onSave(dialog.go); } },
        ]}>{t("multiviewBuilder.unsavedText", { defaultValue: "\"{{name}}\" has changes that are not saved.", name, ...plain })}</ModalDialog>
      );
    case "plan":
      return (
        <ModalDialog icon={<Lock size={26} />} onClose={onClose} title={t("multiviewBuilder.planTitle", { defaultValue: "This screen needs the {{plan}} plan", plan })} actions={[cancel, upgrade]}>
          {t("multiviewBuilder.planText", "Multi-View starts on the Basic plan, with up to two live parts on a screen. Growth has three or more, and screens you build from scratch. Bible, worship, notes and each camera count as one part each.")}
        </ModalDialog>
      );
    case "live":
      return (
        <ModalDialog tone="warning" icon={<Radio size={26} />} onClose={onClose} title={t("multiviewBuilder.liveTitle", "This screen is live now")} actions={[
          cancel, { label: t("multiviewBuilder.liveUpdate", "Update it live"), variant: "primary", onClick: () => { onClose(); dialog.go(); } },
        ]}>{t("multiviewBuilder.liveText", "Sending it will change what people see straight away.")}</ModalDialog>
      );
    case "deleteField":
      return (
        <ModalDialog tone="danger" icon={<Trash2 size={26} />} onClose={onClose} title={t("multiviewBuilder.deleteFieldTitle", "Delete this field?")} actions={[
          cancel, { label: t("multiviewBuilder.delete", "Delete"), variant: "danger", onClick: () => { onClose(); dialog.go(); } },
        ]}>{t("multiviewBuilder.deleteFieldText", { defaultValue: "\"{{name}}\" goes from the list. Screens that already use it keep it.", name: dialog.name, ...plain })}</ModalDialog>
      );
    case "limit":
      return (
        <ModalDialog icon={<Lock size={26} />} onClose={onClose} actions={[cancel, upgrade]} title={dialog.what === "images" ? t("multiviewBuilder.imagesFull", "Your plan's pictures are full") : t("multiviewBuilder.videosFull", "Your plan's videos are full")}>
          {t("multiviewBuilder.limitText", "Graphics you import are kept in Media and count towards your plan. Choose one you already have, remove some, or upgrade.")}
        </ModalDialog>
      );
    case "pick": {
      const list = library.filter((media) => !dialog.only || media.type === dialog.only);
      return (
        <ModalDialog icon={null} width={640} onClose={onClose} title={t("multiviewBuilder.fromMedia", "Choose from Media")} actions={[
          cancel, { label: importing ? t("multiviewBuilder.importing", "Importing…") : t("multiviewBuilder.importNew", "Import new"), icon: <Upload size={14} />, variant: "primary", disabled: importing, onClick: onImport },
        ]} extra={list.length ? (
          <div className="mve-media mve-media--dialog">
            {list.map((media) => (
              <button key={media.id} type="button" title={media.name} aria-label={media.name} onClick={() => { onClose(); dialog.pick(media); }}>
                {media.thumbnailUrl ? <img src={media.thumbnailUrl} alt="" loading="lazy" /> : media.type === "video" ? <Video size={24} /> : <img src={mediaBoxUrl(media)} alt="" loading="lazy" />}
              </button>
            ))}
          </div>
        ) : undefined}>{list.length ? null : t("multiviewBuilder.noMedia", "Media is empty. Import a picture or video first.")}</ModalDialog>
      );
    }
    case "error":
      return (
        <ModalDialog tone="danger" icon={<AlertTriangle size={26} />} onClose={onClose} title={t("multiviewBuilder.errorTitle", "Something went wrong")} actions={[{ label: t("common.ok", "OK"), variant: "primary", onClick: onClose }]}>{dialog.text}</ModalDialog>
      );
  }
}
