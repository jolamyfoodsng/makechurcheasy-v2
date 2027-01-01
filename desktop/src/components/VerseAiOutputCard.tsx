/**
 * VerseAiOutputCard.tsx — output setup on the Verse AI page.
 *
 * Verse AI's own NDI® source and its own Bible theme, kept apart from the Dock and the Studio.
 * Sending and clearing a verse live beside the verse itself (VerseActions).
 */
import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Plus, Radio, Square } from "./icons/NativeIcons";
import type { VerseAiOutput } from "./verseAi/useVerseAiOutput";
import "./VerseAiOutputCard.css";

export default function VerseAiOutputCard({ output, onShowGuide }: { output: VerseAiOutput; onShowGuide: () => void }) {
  const { t: tr } = useTranslation();
  const navigate = useNavigate();
  const { supported, status, mode, themes, theme, busy } = output;

  if (!supported) {
    return (
      <section className="vao" aria-label={tr("ui.verseAiOutput")}>
        <h3 className="vao__title">{tr("ui.output2")}</h3>
        <p className="vao__hint">{tr("ui.sendingVersesFromThisPageWorksOn")}</p>
        <button type="button" className="app-btn" onClick={onShowGuide}>{tr("ui.showMeHow")}</button>
      </section>
    );
  }

  const watching = status.connections === 1 ? "1 receiver is watching" : i18n.t("ui.receiversAreWatching", { connections: status.connections });
  return (
    <section className="vao" aria-label={tr("ui.verseAiOutput")}>
      <h3 className="vao__title">{tr("ui.outputNdi")}</h3>
      <div className="vao__row">
        <button type="button" id="vao-connect" className="app-btn vao__grow" disabled={busy} onClick={() => void output.connect()}>
          <Radio size={14} /> {status.running ? tr("ui.reconnectNdi") : tr("ui.connectWithNdi")}
        </button>
        {status.running && (
          <button type="button" className="app-btn" disabled={busy} onClick={() => void output.disconnect()}><Square size={14} /> {tr("ui.stopNdi")}</button>
        )}
      </div>
      {status.error ? (
        <p className="vao__hint vao__hint--error" role="alert">{status.error}</p>
      ) : status.running ? (
        <p className="vao__hint">{tr("ui.sendingAs")} <strong>{status.sourceName || tr("ui.makechurcheazyVerseAi")}</strong>. {status.connections > 0 ? `${watching}.` : tr("ui.noReceiverIsWatchingYet")}</p>
      ) : (
        <p className="vao__hint">{tr("ui.needsTheFreeNdiToolsThenAdd")} <button type="button" className="vao__link" onClick={onShowGuide}>{tr("ui.showMeHow")}</button></p>
      )}

      <label className="vao__label" htmlFor="vao-theme">{tr("ui.bibleThemeForThisOutputOnly")}</label>
      <div className="vao__row">
        <select id="vao-theme" className="vao__grow" value={theme?.id ?? ""} onChange={(e) => output.pickTheme(e.target.value)} disabled={themes.length === 0}>
          {themes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <button type="button" className="app-btn" onClick={() => navigate("/production/themes")} title={tr("ui.createYourOwnThemeOnTheThemes")}>
          <Plus size={14} /> {tr("ui.new")}
        </button>
      </div>
      <div className="vao__seg" role="group" aria-label={tr("ui.look")}>
        <button type="button" aria-pressed={mode === "fullscreen"} onClick={() => void output.pickMode("fullscreen")}>{tr("ui.fullScreen")}</button>
        <button type="button" aria-pressed={mode === "lower-third"} onClick={() => void output.pickMode("lower-third")}>{tr("ui.lowerThird2")}</button>
      </div>
    </section>
  );
}
