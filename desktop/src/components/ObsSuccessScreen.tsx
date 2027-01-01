/** ObsSuccessScreen.tsx — "OBS Studio connected!", with how to project a first verse. Ends the OBS setup. */
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { ArrowRight, ChevronRight } from "./icons/NativeIcons";
import "../pages/OnboardingPage.css";

export default function ObsSuccessScreen({ onContinue }: { onContinue: () => void }) {
  const { t: tr } = useTranslation();
  const [showDockHelp, setShowDockHelp] = useState(false);
  return (
    <div className="ob-card ob-obs-success ob-obs-fade">
      <div className="ob-obs-success__copy">
        <div className="ob-obs-success__head">
          <span className="ob-obs-check ob-obs-check--small" aria-hidden="true">
            <svg viewBox="0 0 52 52" width="44" height="44">
              <circle className="ob-obs-check__ring" cx="26" cy="26" r="24" fill="none" />
              <path className="ob-obs-check__tick" fill="none" d="M15 27l8 8 15-17" />
            </svg>
          </span>
          <h1 className="ob-card-title">{tr("ui.obsStudioConnected")}</h1>
        </div>
        <p className="ob-card-subtitle">
          {tr("ui.yourMakechurcheazyDockIsNowInObs")}
        </p>

        <h2 className="ob-obs-success__title">{tr("ui.projectYourFirstBibleVerse")}</h2>
        <ol className="ob-obs-steps">
          <li>
            <span className="ob-obs-steps__num">1</span>
            <div>
              <strong>{tr("ui.findTheDock")}</strong>
              <span>{tr("ui.lookForTheMakechurcheazyWindowDragIt")}</span>
            </div>
          </li>
          <li>
            <span className="ob-obs-steps__num">2</span>
            <div>
              <strong>{tr("ui.searchForAVerse")}</strong>
              <span>{tr("ui.typeJohn316InTheSearch")}</span>
            </div>
          </li>
          <li>
            <span className="ob-obs-steps__num">3</span>
            <div>
              <strong>{tr("ui.clickToProject")}</strong>
              <span>{tr("ui.clickTheVerseToDisplayItIn")}</span>
            </div>
          </li>
        </ol>
        <div className="ob-obs-help">
          <button
            type="button"
            className={`ob-obs-help__toggle${showDockHelp ? " is-open" : ""}`}
            onClick={() => setShowDockHelp((open) => !open)}
            aria-expanded={showDockHelp}
            aria-controls="ob-obs-help-panel"
          >
            <ChevronRight size={14} aria-hidden="true" />
            <span>{tr("ui.canTSeeTheDock")}</span>
          </button>
          {showDockHelp && (
            <div className="ob-obs-help__panel" id="ob-obs-help-panel">
              <p>
                {tr("ui.inObsOpenThe")} <strong>{tr("ui.docks")}</strong> {tr("ui.menuAtTheTopAndTick")} <strong>MakeChurchEazy</strong>{tr("ui.theDockThenAppearsInObsYou")}
              </p>
              <img
                src="/onboarding/obs-docks-menu.jpg"
                alt={tr("ui.theObsDocksMenuWithMakechurcheazyTicked")}
                width={250}
                height={362}
              />
            </div>
          )}
        </div>

        <button
          className="ob-btn ob-btn--primary ob-obs-success__cta"
          onClick={onContinue}
          title={tr("ui.continue")}
        >
          <span>{tr("ui.gotItContinue")}</span> <ArrowRight size={16} />
        </button>
      </div>
      <img
        className="ob-obs-success__preview"
        src="/onboarding/obs-dock-preview.jpg"
        alt={tr("ui.obsStudioWithTheMakechurcheazyDockOn")}
        width={925}
        height={730}
      />
    </div>
  );
}
