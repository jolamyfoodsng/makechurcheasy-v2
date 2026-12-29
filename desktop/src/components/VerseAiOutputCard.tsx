/**
 * VerseAiOutputCard.tsx — output setup on the Verse AI page.
 *
 * Verse AI's own NDI® source and its own Bible theme, kept apart from the Dock and the Studio.
 * Sending and clearing a verse live beside the verse itself (VerseActions).
 */
import { useNavigate } from "react-router-dom";
import { Plus, Radio, Square } from "./icons/NativeIcons";
import type { VerseAiOutput } from "./verseAi/useVerseAiOutput";
import "./VerseAiOutputCard.css";

export default function VerseAiOutputCard({ output, onShowGuide }: { output: VerseAiOutput; onShowGuide: () => void }) {
  const navigate = useNavigate();
  const { supported, status, mode, themes, theme, busy } = output;

  if (!supported) {
    return (
      <section className="vao" aria-label="Verse AI output">
        <h3 className="vao__title">Output</h3>
        <p className="vao__hint">Sending verses from this page works on Mac for now. On Windows, use the Dock in OBS or vMix.</p>
        <button type="button" className="app-btn" onClick={onShowGuide}>Show me how</button>
      </section>
    );
  }

  const watching = status.connections === 1 ? "1 receiver is watching" : `${status.connections} receivers are watching`;
  return (
    <section className="vao" aria-label="Verse AI output">
      <h3 className="vao__title">Output (NDI)</h3>
      <div className="vao__row">
        <button type="button" id="vao-connect" className="app-btn vao__grow" disabled={busy} onClick={() => void output.connect()}>
          <Radio size={14} /> {status.running ? "Reconnect NDI" : "Connect with NDI"}
        </button>
        {status.running && (
          <button type="button" className="app-btn" disabled={busy} onClick={() => void output.disconnect()}><Square size={14} /> Stop NDI</button>
        )}
      </div>
      {status.error ? (
        <p className="vao__hint vao__hint--error" role="alert">{status.error}</p>
      ) : status.running ? (
        <p className="vao__hint">Sending as <strong>{status.sourceName || "MakeChurchEazy – Verse AI"}</strong>. {status.connections > 0 ? `${watching}.` : "No receiver is watching yet."}</p>
      ) : (
        <p className="vao__hint">Needs the free NDI Tools. Then add the NDI source “MakeChurchEazy – Verse AI” in OBS or vMix. <button type="button" className="vao__link" onClick={onShowGuide}>Show me how</button></p>
      )}

      <label className="vao__label" htmlFor="vao-theme">Bible theme for this output only</label>
      <div className="vao__row">
        <select id="vao-theme" className="vao__grow" value={theme?.id ?? ""} onChange={(e) => output.pickTheme(e.target.value)} disabled={themes.length === 0}>
          {themes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <button type="button" className="app-btn" onClick={() => navigate("/production/themes")} title="Create your own theme on the Themes page">
          <Plus size={14} /> New
        </button>
      </div>
      <div className="vao__seg" role="group" aria-label="Look">
        <button type="button" aria-pressed={mode === "fullscreen"} onClick={() => void output.pickMode("fullscreen")}>Full screen</button>
        <button type="button" aria-pressed={mode === "lower-third"} onClick={() => void output.pickMode("lower-third")}>Lower third</button>
      </div>
    </section>
  );
}
