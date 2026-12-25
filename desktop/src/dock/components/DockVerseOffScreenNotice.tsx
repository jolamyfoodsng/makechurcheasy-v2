import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Icon from "../DockIcon";
import { dockObsClient } from "../dockObsClient";
import "./DockSceneRoutingControl.css";

/** A verse was sent while another scene, such as the camera, is live. Stays until the verse is on screen, cleared or dismissed. */
export default function DockVerseOffScreenNotice() {
  const { t } = useTranslation();
  const [liveScene, setLiveScene] = useState<string | null>(null);

  useEffect(() => dockObsClient.onBibleOffScreenChange(setLiveScene), []);

  if (!liveScene) return null;
  return (
    <div className="dock-display-output-notice dock-verse-off-screen-notice" role="status" aria-live="polite">
      <Icon name="warning" size={14} className="dock-display-output-notice__icon" />
      <span className="dock-display-output-notice__text">
        <strong>{t("page.verseOffScreenTitle", "This verse isn’t on screen")}</strong>
        <br />
        {t(
          "page.verseOffScreenDescription",
          "“{{scene}}” is live in OBS. Switch to MCE Presentation to show the verse.",
          { scene: liveScene },
        )}
      </span>
      <button
        type="button"
        className="dock-btn dock-btn--ghost dock-btn--compact dock-display-output-notice__close"
        onClick={() => dockObsClient.dismissBibleOffScreen()}
        aria-label={t("common.close", "Close")}
        title={t("common.close", "Close")}
      >
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}
