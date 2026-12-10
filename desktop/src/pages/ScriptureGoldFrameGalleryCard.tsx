/**
 * ScriptureGoldFrameGalleryCard — a card in the Multi-View Layouts gallery. "Edit" opens the in-app
 * editor (ScriptureGoldFrameEditor); nothing is asked of OBS until the user sends it there. Mirrors
 * ScriptureCircleGalleryCard.tsx.
 */

import Icon from "../components/Icon";
import { loadScriptureGoldFrameSettings } from "../multiview/scriptureGoldFrameLook";
import ScriptureGoldFramePreview from "./ScriptureGoldFramePreview";
import "./ScriptureCircleEditor.css";

export default function ScriptureGoldFrameGalleryCard({ onEdit }: { onEdit: () => void }) {
  const settings = loadScriptureGoldFrameSettings();
  return (
    <div className="mvg-card">
      <div className="mvg-card-preview">
        <ScriptureGoldFramePreview settings={settings} placeholder="Camera" />
        <span className="mvg-card-slots">Camera + Scripture</span>
      </div>
      <div className="mvg-card-info">
        <h3 className="mvg-card-name">Scripture Gold Frame</h3>
        <p className="mvg-card-desc">Your camera in a gold-edged window beside the verse you click, in a matching gold card.</p>
        <div className="mvg-card-usecases">
          <span className="mvg-card-usecase">scripture</span>
          <span className="mvg-card-usecase">camera</span>
        </div>
      </div>
      <div className="mvg-card-actions">
        <button className="mvg-btn mvg-btn--sm mvg-btn--primary" onClick={onEdit} title="Edit Scripture Gold Frame">
          <Icon name="edit" size={14} /> Edit
        </button>
      </div>
    </div>
  );
}
