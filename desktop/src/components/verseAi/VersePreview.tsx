/** VersePreview.tsx — the verse about to go out, and the ways to correct it. */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Eye } from "../icons/NativeIcons";
import { useInstalledTranslations } from "../../dock/useInstalledTranslations";
import { resolveScriptureProjection } from "../../services/scriptureProjection";
import type { VoiceBibleCandidate } from "../../services/voiceBibleTypes";
import { stepVerse, verseFromText } from "./verseSelection";

export default function VersePreview({ verse, held, manual, waiting, defaultTranslation, onChoose, onShowWaiting, onRelease }: {
  verse: VoiceBibleCandidate | null;
  held: boolean;
  manual: boolean;
  waiting: VoiceBibleCandidate | null;
  defaultTranslation: string;
  onChoose: (verse: VoiceBibleCandidate, manual: boolean) => void;
  onShowWaiting: () => void;
  onRelease: () => void;
}) {
  const { t: tr } = useTranslation();
  const installed = useInstalledTranslations();
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const [passage, setPassage] = useState({ key: "", text: "", missing: "" });
  const request = useRef(0);
  const translation = (verse?.translation || defaultTranslation || "KJV").toUpperCase();
  const key = verse ? `${verse.book}|${verse.chapter}|${verse.verse}|${verse.endVerse ?? ""}|${translation}` : "";
  const versions = installed.some((option) => option.value === translation)
    ? installed
    : [{ value: translation, label: translation }, ...installed];

  useEffect(() => {
    setProblem("");
    if (!verse) return;
    let cancelled = false;
    resolveScriptureProjection(verse, translation)
      .then((full) => { if (!cancelled) setPassage({ key, text: full.snippet || verse.snippet, missing: "" }); })
      .catch((err) => {
        if (!cancelled) setPassage({ key, text: verse.snippet, missing: err instanceof Error ? err.message : i18n.t("ui.thisVerseCouldNotBeLoaded") });
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  /** Only the last thing asked for may change the preview. */
  const change = async (load: () => Promise<VoiceBibleCandidate>): Promise<boolean> => {
    const mine = ++request.current;
    setProblem("");
    try {
      const next = await load();
      if (mine !== request.current) return false;
      onChoose(next, true);
      return true;
    } catch (err) {
      if (mine === request.current) setProblem(err instanceof Error ? err.message : i18n.t("ui.thatVerseCouldNotBeLoaded"));
      return false;
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await change(() => verseFromText(typed, translation))) setTyped("");
  };

  return (
    <section className="vai-panel vai-preview" aria-labelledby="vai-preview-title">
      <header className="vai-panel__head">
        <Eye size={16} aria-hidden="true" />
        <h2 id="vai-preview-title">{tr("ui.preview")}</h2>
      </header>

      <form className="vai-find" onSubmit={(event) => void submit(event)}>
        <input
          className="vai-input"
          value={typed}
          onChange={(event) => { setTyped(event.target.value); setProblem(""); }}
          placeholder={tr("ui.wrongVerseTypeJohn316")}
          aria-label={tr("ui.typeABibleReference")}
          aria-invalid={Boolean(problem)}
          aria-describedby={problem ? "vai-find-problem" : undefined}
        />
        <button type="submit" className="app-btn" disabled={!typed.trim()}>{tr("ui.show")}</button>
      </form>
      {problem && <p id="vai-find-problem" className="vai-note vai-note--error" role="alert">{problem}</p>}

      {!verse ? (
        <div className="vai-empty">
          <BookOpen size={26} aria-hidden="true" />
          <h3>{tr("ui.noVerseYet")}</h3>
          <p>{tr("ui.detectedVersesShowHereYouCanAlso")}</p>
        </div>
      ) : (
        <div className="vai-preview__body">
          <div className="vai-preview__title">
            <h3>{verse.label}</h3>
            {!manual && <span className="vai-verse__score">{Math.round(verse.confidence * 100)}{tr("ui.match")}</span>}
          </div>
          <div className="vai-preview__tools">
            <button type="button" className="app-btn" onClick={() => void change(() => stepVerse({ ...verse, translation }, -1))}>
              <ChevronLeft size={14} /> {tr("ui.previous")}
            </button>
            <button type="button" className="app-btn" onClick={() => void change(() => stepVerse({ ...verse, translation }, 1))}>
              {tr("ui.next")} <ChevronRight size={14} />
            </button>
            <select
              className="vai-input"
              aria-label={tr("ui.bibleVersion")}
              value={translation}
              onChange={(event) => {
                const next = event.target.value;
                void change(() => resolveScriptureProjection(verse, next));
              }}
            >
              {versions.map((option) => <option key={option.value} value={option.value}>{option.value}</option>)}
            </select>
          </div>
          {(waiting || held) && (
            <div className="vai-held">
              <span>{waiting ? <>{tr("ui.justHeard")} <strong>{waiting.label}</strong></> : tr("ui.holdingThisVerseNewVersesWillNot")}</span>
              <button type="button" className="app-btn" onClick={waiting ? onShowWaiting : onRelease}>{waiting ? tr("ui.showIt") : tr("ui.followNewVerses")}</button>
            </div>
          )}
          {passage.key === key && passage.missing && <p className="vai-note vai-note--error" role="alert">{passage.missing}</p>}
          <blockquote className="vai-passage" aria-busy={passage.key !== key}>
            {passage.key === key ? passage.text : verse.snippet}
          </blockquote>
        </div>
      )}
    </section>
  );
}
