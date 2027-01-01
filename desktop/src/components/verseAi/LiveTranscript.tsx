/** LiveTranscript.tsx — what was said, with search, copy and download. */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy, Download, FileText } from "../icons/NativeIcons";
import { fuzzyMatch } from "../../services/fuzzySearch";
import type { TranscriptEntry } from "../../services/voiceBibleTypes";
import { formatSessionTime } from "../../services/verseAiTranscript";
import { moveRowFocus } from "./rowFocus";

/** One line. Only redraws when its own line changes. */
const Line = memo(function Line({ entry, isLast, isCopied, copiedLabel, onCopy }: {
  entry: TranscriptEntry;
  isLast: boolean;
  isCopied: boolean;
  copiedLabel: string;
  onCopy: (id: string, text: string) => void;
}) {
  const { t: tr } = useTranslation();
  const time = entry.startTime ? <span className="vai-line__time">{formatSessionTime(entry.startTime)}</span> : null;
  if (!entry.finalized) return <div className="vai-line is-interim">{time}<span>{entry.text}</span></div>;
  return (
    <button type="button" data-row className="vai-line" tabIndex={isLast ? 0 : -1} title={tr("ui.copyThisLine")} onClick={() => onCopy(entry.id, entry.text)}>
      {time}
      <span>{entry.text}{isCopied && <em className="vai-line__copied"><Check size={12} /> {copiedLabel}</em>}</span>
    </button>
  );
});

export default function LiveTranscript({ entries, listening, onCopyText, onCopyAll, onDownload }: {
  entries: TranscriptEntry[];
  listening: boolean;
  onCopyText: (text: string) => Promise<boolean>;
  onCopyAll: () => Promise<boolean>;
  onDownload: () => void;
}) {
  const { t: tr } = useTranslation();
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const hasLines = entries.some((entry) => entry.finalized);

  const shown = useMemo(() => {
    const wanted = query.trim();
    return (wanted ? entries.filter((entry) => fuzzyMatch(wanted, entry.text)) : entries).slice(-120);
  }, [entries, query]);
  const lastId = [...shown].reverse().find((entry) => entry.finalized)?.id;

  // Follow the newest line only while the reader is at the bottom.
  useEffect(() => {
    const el = listRef.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [entries]);

  const flash = useCallback((id: string) => {
    setCopied(id);
    window.setTimeout(() => setCopied((current) => (current === id ? "" : current)), 1500);
  }, []);
  const copyLine = useCallback((id: string, text: string) => {
    void onCopyText(text).then((ok) => { if (ok) flash(id); });
  }, [flash, onCopyText]);

  return (
    <section className="vai-panel vai-transcript" aria-labelledby="vai-transcript-title">
      <header className="vai-panel__head">
        <FileText size={16} aria-hidden="true" />
        <h2 id="vai-transcript-title">{t("verseAi.liveTranscriptLabel")}</h2>
        <button type="button" className="vai-icon-btn" disabled={!hasLines} aria-label={t("verseAi.copyTranscriptTitle")} title={t("verseAi.copyTranscriptTitle")} onClick={() => void onCopyAll().then((ok) => { if (ok) flash("all"); })}>
          {copied === "all" ? <Check size={14} /> : <Copy size={14} />}
        </button>
        <button type="button" className="vai-icon-btn" disabled={!hasLines} aria-label={t("verseAi.downloadTranscriptTitle")} title={t("verseAi.downloadTranscriptTitle")} onClick={onDownload}>
          <Download size={14} />
        </button>
      </header>
      {hasLines && (
        <div className="vai-search">
          <input className="vai-input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("verseAi.searchTranscript")} aria-label={t("verseAi.searchTranscript")} />
        </div>
      )}
      <div
        className="vai-lines"
        ref={listRef}
        onKeyDown={moveRowFocus}
        onScroll={() => {
          const el = listRef.current;
          if (el) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {shown.map((entry) => (
          <Line key={entry.id} entry={entry} isLast={entry.id === lastId} isCopied={copied === entry.id} copiedLabel={t("verseAi.copiedLabel")} onCopy={copyLine} />
        ))}
        {shown.length === 0 && (
          <p className="vai-lines__empty">
            {query.trim() ? tr("ui.noLinesMatchYourSearch") : listening ? tr("ui.listeningWordsWillShowHere") : t("verseAi.transcriptEmpty")}
          </p>
        )}
      </div>
    </section>
  );
}
