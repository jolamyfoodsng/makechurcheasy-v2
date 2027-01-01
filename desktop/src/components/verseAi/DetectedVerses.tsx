/** DetectedVerses.tsx — the verses Verse AI heard, newest first. Click one to hold it in the preview. */
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { BookOpen, X } from "../icons/NativeIcons";
import type { VoiceBibleCandidate } from "../../services/voiceBibleTypes";
import { moveRowFocus } from "./rowFocus";
import { verseKey } from "./verseSelection";

export default function DetectedVerses({ verses, latestKey, shownKey, onScreenKey, title, latestLabel, empty, onPick, onRemove }: {
  verses: VoiceBibleCandidate[];
  latestKey: string;
  shownKey: string;
  /** The verse on the output, when the output is running. */
  onScreenKey: string;
  title: string;
  latestLabel: string;
  empty: ReactNode;
  onPick: (verse: VoiceBibleCandidate) => void;
  onRemove: (verse: VoiceBibleCandidate) => void;
}) {
  const { t: tr } = useTranslation();
  const hasShown = verses.some((verse) => verseKey(verse) === shownKey);
  return (
    <section className="vai-panel vai-detected" aria-labelledby="vai-detected-title">
      <header className="vai-panel__head">
        <BookOpen size={16} aria-hidden="true" />
        <h2 id="vai-detected-title">{title}</h2>
        {verses.length > 0 && <span className="vai-count">{verses.length}</span>}
      </header>
      {verses.length === 0 ? <div className="vai-empty">{empty}</div> : (
        <ul className="vai-verses" onKeyDown={moveRowFocus}>
          {verses.map((verse, index) => {
            const key = verseKey(verse);
            const shown = key === shownKey;
            return (
              <li key={key} className={`vai-verse${shown ? " is-shown" : ""}`}>
                <button
                  type="button"
                  data-row
                  className="vai-verse__main"
                  aria-pressed={shown}
                  tabIndex={shown || (!hasShown && index === 0) ? 0 : -1}
                  onClick={() => onPick(verse)}
                >
                  <span className="vai-verse__top">
                    <strong>{verse.label}</strong>
                    <span className="vai-tag">{verse.translation || "KJV"}</span>
                    {key === latestKey && <span className="vai-tag vai-tag--accent">{latestLabel}</span>}
                    {key === onScreenKey && <span className="vai-tag vai-tag--live">{tr("ui.onOutput")}</span>}
                    <span className="vai-verse__score">{Math.round(verse.confidence * 100)}{tr("ui.match")}</span>
                  </span>
                  <span className="vai-verse__text">{verse.snippet}</span>
                </button>
                <button type="button" className="vai-icon-btn" onClick={() => onRemove(verse)} aria-label={tr("ui.remove2", { label: verse.label })} title={tr("ui.removeFromThisList2")}>
                  <X size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
