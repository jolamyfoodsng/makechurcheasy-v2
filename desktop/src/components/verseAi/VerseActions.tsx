/** VerseActions.tsx — send the previewed verse, clear it, and say honestly what is out right now. */
import { useRef } from "react";
import { BookOpen, Check, Copy, MonitorUp } from "../icons/NativeIcons";
import type { VoiceBibleCandidate } from "../../services/voiceBibleTypes";
import type { VerseAiOutput } from "./useVerseAiOutput";

export default function VerseActions({ verse, output, locked, copied, onProject, onCopyVerse, onCopyReference, onSetUp, onShowGuide }: {
  verse: VoiceBibleCandidate | null;
  output: VerseAiOutput;
  /** The plan does not include Verse AI. */
  locked: boolean;
  copied: "verse" | "reference" | null;
  onProject: (verse: VoiceBibleCandidate) => void;
  onCopyVerse: () => void;
  onCopyReference: () => void;
  onSetUp: () => void;
  onShowGuide: () => void;
}) {
  const { supported, status, screen, error } = output;
  const out = screen.verse;
  const shortcut = supported ? "⌘ Return" : "Ctrl+Enter";
  // The verse can change between pressing and letting go of the button; send the one that was pressed.
  const pressed = useRef<VoiceBibleCandidate | null>(null);

  return (
    <section className="vai-panel vai-actions" aria-label="Send to the output">
      {!supported ? (
        <div className="vai-actions__state">
          <span>To show this verse on screen, use the Dock in OBS or vMix.</span>
          <button type="button" className="app-btn" onClick={onShowGuide}>Show me how</button>
        </div>
      ) : (
        <>
          <div className="vai-actions__state">
            {status.running ? (
              <span className={out ? "is-live" : undefined}>
                <i className="vai-dot" aria-hidden="true" />
                {out ? <>On the output: <strong>{out.label}</strong></> : "Nothing on the output"}
                {status.connections === 0 && " (nothing is receiving it yet)"}
              </span>
            ) : (
              <>
                <span>{out ? <><strong>{out.label}</strong> will show again when the output reconnects.</> : "Connect the output to project verses from here."}</span>
                <button type="button" className="app-btn" onClick={onSetUp}>Set up output</button>
              </>
            )}
          </div>
          <div className="vai-actions__row">
            <button
              type="button"
              className="app-btn app-btn--primary vai-project"
              disabled={!verse || !status.running || locked}
              title={`Send this verse to the output (${shortcut})`}
              aria-keyshortcuts="Meta+Enter Control+Enter"
              onPointerDown={() => { pressed.current = verse; }}
              onPointerLeave={() => { pressed.current = null; }}
              onClick={() => {
                const target = pressed.current ?? verse;
                pressed.current = null;
                if (target) onProject(target);
              }}
            >
              <MonitorUp size={16} /> <span>Project {verse ? verse.label : "verse"}</span>
            </button>
            <button type="button" className="app-btn vai-clear" disabled={!out} onClick={() => void output.clear()}>Clear</button>
          </div>
          <label className="vai-auto">
            <input type="checkbox" checked={screen.auto} disabled={locked} onChange={(event) => output.setAuto(event.target.checked)} />
            <span>
              Send verses automatically
              <small>Only verses the pastor names or quotes clearly, while this page is open.</small>
            </span>
          </label>
          {error && <p className="vai-note vai-note--error" role="alert">{error}</p>}
        </>
      )}
      <div className="vai-actions__copy">
        <button type="button" className="app-btn" disabled={!verse} onClick={onCopyVerse}>
          {copied === "verse" ? <Check size={14} /> : <Copy size={14} />} {copied === "verse" ? "Copied" : "Copy verse"}
        </button>
        <button type="button" className="app-btn" disabled={!verse} onClick={onCopyReference}>
          {copied === "reference" ? <Check size={14} /> : <BookOpen size={14} />} {copied === "reference" ? "Copied" : "Copy reference"}
        </button>
      </div>
    </section>
  );
}
