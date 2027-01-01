import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { BookOpen, Image as ImageIcon, Monitor, Music, Sparkles } from "../components/icons/NativeIcons";
import ModalDialog from "../components/ModalDialog";
import { clearStudioWelcomePending, hasStudioWelcomePending } from "../services/workspacePreference";
import "./StudioWelcomeModal.css";

export default function StudioWelcomeModal() {
  const { t: tr } = useTranslation();
  const [open, setOpen] = useState(() => hasStudioWelcomePending());

  useEffect(() => {
    if (open) clearStudioWelcomePending();
  }, [open]);

  if (!open) return null;

  const close = () => setOpen(false);

  return (
    <ModalDialog
      tone="brand"
      icon={<Sparkles size={25} />}
      title={tr("ui.welcomeToMakechurcheazyStudio")}
      width={580}
      onClose={close}
      hint={tr("ui.studioWorksWithoutObsYouCanConnect")}
      actions={[{ label: tr("ui.startExploring"), variant: "primary", autoFocus: true, onClick: close }]}
    >
      <p>{tr("ui.yourPresentationWorkspaceIsReadyPrepareYour")}</p>
      <div className="studio-welcome-steps">
        <div className="studio-welcome-step">
          <span className="studio-welcome-step__icon"><BookOpen size={17} /></span>
          <span><strong>{tr("ui.bible")}</strong><small>{tr("ui.findAPassageAndPrepareScriptureSlides")}</small></span>
        </div>
        <div className="studio-welcome-step">
          <span className="studio-welcome-step__icon"><Music size={17} /></span>
          <span><strong>{tr("ui.worshipNotes")}</strong><small>{tr("ui.bringSongLyricsAndServiceNotesInto")}</small></span>
        </div>
        <div className="studio-welcome-step">
          <span className="studio-welcome-step__icon"><ImageIcon size={17} /></span>
          <span><strong>{tr("ui.media")}</strong><small>{tr("ui.prepareImagesAndVideosForYourService")}</small></span>
        </div>
        <div className="studio-welcome-step">
          <span className="studio-welcome-step__icon"><Monitor size={17} /></span>
          <span><strong>{tr("ui.previewThenProject")}</strong><small>{tr("ui.checkYourSelectionBeforeSendingItTo")}</small></span>
        </div>
      </div>
    </ModalDialog>
  );
}
