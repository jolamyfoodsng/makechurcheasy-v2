/** ObsSuccessScreen.tsx — "OBS Studio connected!", with how to project a first verse. Ends the OBS setup. */
import { useState } from "react";
import { ArrowRight, ChevronRight } from "./icons/NativeIcons";
import "../pages/OnboardingPage.css";

export default function ObsSuccessScreen({ onContinue }: { onContinue: () => void }) {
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
          <h1 className="ob-card-title">OBS Studio connected!</h1>
        </div>
        <p className="ob-card-subtitle">
          Your MakeChurchEazy dock is now in OBS. Use it to project Bible verses, lyrics and media.
        </p>

        <h2 className="ob-obs-success__title">Project your first Bible verse</h2>
        <ol className="ob-obs-steps">
          <li>
            <span className="ob-obs-steps__num">1</span>
            <div>
              <strong>Find the dock</strong>
              <span>Look for the MakeChurchEazy window. Drag it to the side of OBS where you want it.</span>
            </div>
          </li>
          <li>
            <span className="ob-obs-steps__num">2</span>
            <div>
              <strong>Search for a verse</strong>
              <span>Type John 3:16 in the search bar.</span>
            </div>
          </li>
          <li>
            <span className="ob-obs-steps__num">3</span>
            <div>
              <strong>Click to project</strong>
              <span>Click the verse to display it in OBS.</span>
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
            <span>Can&apos;t see the dock?</span>
          </button>
          {showDockHelp && (
            <div className="ob-obs-help__panel" id="ob-obs-help-panel">
              <p>
                In OBS, open the <strong>Docks</strong> menu at the top and tick <strong>MakeChurchEazy</strong>.
                The dock then appears in OBS. You can drag it to the left or right, or leave it where it lands.
              </p>
              <img
                src="/onboarding/obs-docks-menu.jpg"
                alt="The OBS Docks menu with MakeChurchEazy ticked"
                width={250}
                height={362}
              />
            </div>
          )}
        </div>

        <button
          className="ob-btn ob-btn--primary ob-obs-success__cta"
          onClick={onContinue}
          title="Continue"
        >
          <span>Got it, continue</span> <ArrowRight size={16} />
        </button>
      </div>
      <img
        className="ob-obs-success__preview"
        src="/onboarding/obs-dock-preview.jpg"
        alt="OBS Studio with the MakeChurchEazy dock on the right: 1 find the dock, 2 search for a verse, 3 click a verse to project it"
        width={925}
        height={730}
      />
    </div>
  );
}
