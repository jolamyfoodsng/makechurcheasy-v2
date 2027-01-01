/**
 * ServiceCompletedModal.tsx — End-of-service summary
 *
 * Shows service stats (duration, bible verses, songs played)
 * with options to start a new service or return to dashboard.
 */

import { useTranslation } from "react-i18next";
import { useCallback } from "react";
import Icon from "./Icon";

interface ServiceCompletedModalProps {
  open: boolean;
  duration: string;
  bibleVerses: number;
  songsPlayed: number;
  lowerThirds: number;
  onStartNew: () => void;
  onDashboard: () => void;
}

export function ServiceCompletedModal({
  open,
  duration,
  bibleVerses,
  songsPlayed,
  lowerThirds,
  onStartNew,
  onDashboard,
}: ServiceCompletedModalProps) {
  const { t: tr } = useTranslation();
  const handleBackdrop = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === e.currentTarget) onDashboard();
    },
    [onDashboard]
  );

  if (!open) return null;

  return (
    <div className="sc-backdrop" onClick={handleBackdrop}>
      <div className="sc-modal">
        {/* Header */}
        <div className="sc-header">
          <div className="sc-check-wrap">
            <Icon name="check_circle" size={20} />
          </div>
          <h1 className="sc-title">{tr("ui.serviceCompleted")}</h1>
          <p className="sc-subtitle">
            {tr("ui.greatJobHereIsASummaryOf")}
          </p>
        </div>

        {/* Stats */}
        <div className="sc-stats">
          <div className="sc-stats-card">
            <div className="sc-stat-row">
              <div className="sc-stat-left">
                <div className="sc-stat-icon">
                  <Icon name="schedule" size={20} />
                </div>
                <span className="sc-stat-label">{tr("ui.totalDuration")}</span>
              </div>
              <span className="sc-stat-value">{duration}</span>
            </div>

            <div className="sc-stat-row">
              <div className="sc-stat-left">
                <div className="sc-stat-icon">
                  <Icon name="menu_book" size={20} />
                </div>
                <span className="sc-stat-label">{tr("ui.bibleVersesDisplayed")}</span>
              </div>
              <span className="sc-stat-value">{bibleVerses}</span>
            </div>

            <div className="sc-stat-row">
              <div className="sc-stat-left">
                <div className="sc-stat-icon">
                  <Icon name="library_music" size={20} />
                </div>
                <span className="sc-stat-label">{tr("ui.songsUsed")}</span>
              </div>
              <span className="sc-stat-value">{songsPlayed}</span>
            </div>

            {lowerThirds > 0 && (
              <div className="sc-stat-row">
                <div className="sc-stat-left">
                  <div className="sc-stat-icon">
                    <Icon name="subtitles" size={20} />
                  </div>
                  <span className="sc-stat-label">{tr("ui.lowerThirdsShown")}</span>
                </div>
                <span className="sc-stat-value">{lowerThirds}</span>
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="sc-actions">
          <button className="sc-btn-new" onClick={onStartNew} title={tr("ui.start")}>
            <Icon name="add_circle" size={20} />
            {tr("ui.startNewService")}
          </button>
          <button className="sc-btn-dashboard" onClick={onDashboard} title={tr("ui.returnToDashboard")}>
            {tr("ui.returnToDashboard")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ServiceCompletedModal;
