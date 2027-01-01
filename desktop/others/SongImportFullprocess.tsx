import { createPortal } from "react-dom";
import i18n from "i18next";
import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  FileSearch,
  FileText,
  FileUp,
  Loader2,
  Music2,
  Plus,
  RefreshCcw,
  Trash2,
  Upload,
  X,
} from "../src/components/icons/NativeIcons";
import {
  assessExtractedTextQuality,
  extractTextFromFile,
  getFileTypeLabel,
  normalizeExtractedLyricsText,
  type ExtractedTextQuality,
} from "../src/worship/bulkImportService";
import {
  processDocumentLocally,
} from "../src/worship/bulkImportAiService";
import {
  buildFallbackDraft,
  createEmptyImportSection,
  estimateDraftSlideCount,
  importSmartSongs,
} from "../src/worship/smartImportService";
import { parseWorshipLyricSections } from "../src/worship/slideEngine";
import type {
  SmartImportSectionDraft,
  SmartImportSongDraft,
} from "../src/worship/smartImportTypes";
import { englishOf } from "../src/i18n/englishOf";
import "./SongimportFullprocess.css";

type ImportStep = "pick" | "review" | "importing" | "done";
type SourceMode = "file" | "text";

interface SongImportFullprocessProps {
  onClose: () => void;
  onImported: () => void;
  saveBatch?: NonNullable<Parameters<typeof importSmartSongs>[1]>["saveBatch"];
}

interface EditableImportSongDraft extends SmartImportSongDraft {
  enabled: boolean;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function extractNumber(value: string): string | undefined {
  const match = value.match(/\b(\d+|[ivxlcdm]+)\b/i);
  return match?.[1];
}

function toSectionDrafts(lyrics: string): SmartImportSectionDraft[] {
  const normalized = normalizeExtractedLyricsText(lyrics);
  const parsed = parseWorshipLyricSections(normalized, 2);
  if (parsed.length === 0) {
    return [{
      ...createEmptyImportSection("verse"),
      content: normalized,
    }];
  }

  return parsed.map((section, index) => ({
    id: uid(`import-section-${index + 1}`),
    type: section.type,
    label: section.label,
    number: extractNumber(section.label),
    content: section.lines.join("\n"),
    warnings: [],
  }));
}

function defaultSongTitle(sourceName: string, index = 0): string {
  const base = sourceName.replace(/\.[^.]+$/, "").trim() || i18n.t("ui.impUntitled");
  return index > 0 ? `${base} ${index + 1}` : base;
}

function titleCountLabel(count: number): string {
  return i18n.t("ui.impSongs", { count });
}

function compactNumberRanges(values: number[]): string[] {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start: number | null = null;
  let previous: number | null = null;

  sorted.forEach((value) => {
    if (start === null || previous === null) {
      start = value;
      previous = value;
      return;
    }

    if (value === previous + 1) {
      previous = value;
      return;
    }

    ranges.push(start === previous ? `${start}` : `${start}-${previous}`);
    start = value;
    previous = value;
  });

  if (start !== null && previous !== null) {
    ranges.push(start === previous ? `${start}` : `${start}-${previous}`);
  }

  return ranges;
}

function summarizeImportedTitles(titles: string[]): string {
  if (titles.length === 0) return i18n.t("ui.impNoSongs");

  const hymnNumbers = titles
    .map((title) => title.match(/\bhymn\s+(\d+)\b/i)?.[1])
    .filter((value): value is string => Boolean(value))
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value));

  if (hymnNumbers.length >= Math.max(3, Math.floor(titles.length * 0.5))) {
    const ranges = compactNumberRanges(hymnNumbers);
    const visibleRanges = ranges.slice(0, 8);
    const hiddenRangeCount = ranges.length - visibleRanges.length;
    return i18n.t("ui.impHymns", {
      list: `${visibleRanges.join(", ")}${hiddenRangeCount > 0 ? `, ${i18n.t("ui.impMore", { count: hiddenRangeCount })}` : ""}`,
    });
  }

  const visibleTitles = titles.slice(0, 5);
  const hiddenCount = titles.length - visibleTitles.length;
  return `${visibleTitles.join(", ")}${hiddenCount > 0 ? `, ${i18n.t("ui.impMore", { count: hiddenCount })}` : ""}`;
}

function sanitizeDraftsForImport(drafts: EditableImportSongDraft[]): SmartImportSongDraft[] {
  return drafts
    .filter((draft) => draft.enabled)
    .map((draft) => ({
      ...draft,
      title: draft.title.trim(),
      artist: draft.artist?.trim() || "",
      hymnNumber: draft.hymnNumber?.trim() || undefined,
      sections: draft.sections
        .map((section) => ({
          ...section,
          label: section.label.trim(),
          number: section.number?.trim() || undefined,
          content: normalizeExtractedLyricsText(section.content),
          warnings: section.warnings ?? [],
        }))
        .filter((section) => section.content.trim().length > 0),
    }))
    .filter((draft) => draft.title.length > 0 && draft.sections.length > 0);
}

export default function SongImportFullprocess({
  onClose,
  onImported,
  saveBatch,
}: SongImportFullprocessProps) {
  const { t: tr } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<ImportStep>("pick");
  const [sourceMode, setSourceMode] = useState<SourceMode>("file");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [sourceName, setSourceName] = useState(() => tr("ui.impImportedDocument"));
  const [drafts, setDrafts] = useState<EditableImportSongDraft[]>([]);
  const [activeSongId, setActiveSongId] = useState<string | null>(null);
  const [quality, setQuality] = useState<ExtractedTextQuality | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loadingLabel, setLoadingLabel] = useState(() => tr("ui.impPreparing"));
  const [savingSongs, setSavingSongs] = useState(false);
  const [importProgress, setImportProgress] = useState({ saved: 0, total: 0 });
  const [importedTitles, setImportedTitles] = useState<string[]>([]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => previous?.focus();
  }, []);

  useEffect(() => { dialogRef.current?.focus(); }, [step]);

  const activeSong = useMemo(
    () => drafts.find((draft) => draft.id === activeSongId) ?? drafts[0] ?? null,
    [activeSongId, drafts],
  );

  const enabledCount = useMemo(
    () => drafts.filter((draft) => draft.enabled).length,
    [drafts],
  );

  const handleReset = () => {
    setStep("pick");
    setSelectedFile(null);
    setPastedText("");
    setSourceName(tr("ui.impImportedDocument"));
    setDrafts([]);
    setActiveSongId(null);
    setQuality(null);
    setWarnings([]);
    setError("");
    setLoadingLabel(tr("ui.impPreparing"));
    setImportProgress({ saved: 0, total: 0 });
    setImportedTitles([]);
  };

  const handleDetectSongs = async (fileOverride?: File) => {
    setError("");
    setWarnings([]);

    try {
      setStep("importing");
      setSavingSongs(false);
      setLoadingLabel(tr("ui.impExtracting"));

      const fileToProcess = fileOverride ?? selectedFile;
      const resolvedSourceName = sourceMode === "file"
        ? fileToProcess?.name || tr("ui.impImportedDocument")
        : tr("ui.impPastedLyrics");

      const nextWarnings: string[] = [];
      let normalizedText = "";
      let textQuality: ExtractedTextQuality | null = null;

      if (sourceMode === "file") {
        try {
          if (!fileToProcess) {
            throw new Error(tr("ui.impChooseFirst"));
          }
          const rawText = await extractTextFromFile(fileToProcess);
          normalizedText = normalizeExtractedLyricsText(rawText);
          if (normalizedText.trim()) {
            textQuality = assessExtractedTextQuality(normalizedText);
            if (!textQuality.usable) {
              nextWarnings.push(tr("ui.impNoisyFile"));
            }
          } else {
            throw new Error(tr("ui.impNoReadable"));
          }
        } catch (extractError) {
          const message = extractError instanceof Error ? extractError.message : String(extractError);
          throw new Error(tr("ui.impExtractionFailed", { message }));
        }
      } else {
        normalizedText = normalizeExtractedLyricsText(pastedText);
        if (!normalizedText.trim()) {
          throw new Error(tr("ui.impPasteReadable"));
        }
        textQuality = assessExtractedTextQuality(normalizedText);
        if (!textQuality.usable) {
          nextWarnings.push(tr("ui.impNoisyText"));
        }
      }

      setQuality(textQuality);
      setSourceName(resolvedSourceName);

      setLoadingLabel(tr("ui.impStructuring"));
      setImportProgress({ saved: 0, total: 0 });

      let processedSongs: SmartImportSongDraft[] = [];

      try {
        const localResult = await processDocumentLocally(
          normalizedText,
          resolvedSourceName,
          ({ completed, total, label }) => {
            setLoadingLabel(label);
            setImportProgress({ saved: completed, total });
          },
        );
        processedSongs = localResult.songs;
        nextWarnings.push(...localResult.warnings);
      } catch (localError) {
        const message = localError instanceof Error ? localError.message : String(localError);
        const fallbackDrafts = buildFallbackDraft(normalizedText, resolvedSourceName);
        if (fallbackDrafts.length === 0) {
          throw new Error(tr("ui.impLocalFailed", { message }));
        }
        processedSongs = fallbackDrafts;
        nextWarnings.push(tr("ui.impOpenedAsText"));
      }

      if (processedSongs.length === 0) {
        throw new Error(tr("ui.impNoneDetected"));
      }

      const editableDrafts = processedSongs.map((draft) => ({
        ...draft,
        enabled: !draft.warnings.some((warning) => englishOf(warning).includes("not fully recovered")),
        title: draft.title.trim() || defaultSongTitle(resolvedSourceName),
        sections: draft.sections.length > 0 ? draft.sections : toSectionDrafts(normalizedText),
      }));

      setDrafts(editableDrafts);
      setActiveSongId(editableDrafts[0]?.id ?? null);
      setWarnings(nextWarnings);
      setImportProgress({ saved: 0, total: 0 });
      setStep("review");
    } catch (detectError) {
      setError(detectError instanceof Error ? detectError.message : String(detectError));
      setImportProgress({ saved: 0, total: 0 });
      setStep("pick");
    }
  };

  const handleFileSelected = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setError("");
    void handleDetectSongs(file);
  };

  const handleImport = async () => {
    setError("");

    const sanitizedDrafts = sanitizeDraftsForImport(drafts);
    if (sanitizedDrafts.length === 0) {
      setError(tr("ui.impSelectOne"));
      return;
    }

    try {
      setStep("importing");
      setSavingSongs(true);
      setLoadingLabel(tr("ui.impSaving"));
      setImportProgress({ saved: 0, total: sanitizedDrafts.length });

      const imported = await importSmartSongs(
        sanitizedDrafts,
        {
          sourceName,
          saveBatch,
          // A PowerPoint already has deliberate slide boundaries. Keep those
          // boundaries instead of re-chunking the deck as lyric lines.
          autoSplit: !/\.(pptx|odp)$/i.test(sourceName),
        },
        (saved, total) => setImportProgress({ saved, total }),
      );

      setImportedTitles(imported.map((song) => song.metadata.title));
      onImported();
      setStep("done");
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : String(importError));
      setStep("review");
    }
  };

  const updateSong = (songId: string, updater: (draft: EditableImportSongDraft) => EditableImportSongDraft) => {
    setDrafts((current) => current.map((draft) => (draft.id === songId ? updater(draft) : draft)));
  };

  const updateActiveSection = (
    songId: string,
    sectionId: string,
    field: "label" | "type" | "content",
    value: string,
  ) => {
    updateSong(songId, (draft) => ({
      ...draft,
      sections: draft.sections.map((section) => {
        if (section.id !== sectionId) return section;
        if (field === "type") {
          return { ...section, type: value as SmartImportSectionDraft["type"] };
        }
        return { ...section, [field]: value };
      }),
    }));
  };

  const activeSongLyricsPreview = useMemo(() => {
    if (!activeSong) return "";
    return activeSong.sections
      .map((section) => [section.label, section.content].filter(Boolean).join("\n"))
      .join("\n\n");
  }, [activeSong]);

  const importedTitleSummary = useMemo(
    () => summarizeImportedTitles(importedTitles),
    [importedTitles],
  );
  const importedTitlePreview = importedTitles.slice(0, 6);
  const hiddenImportedTitleCount = Math.max(0, importedTitles.length - importedTitlePreview.length);

  return createPortal(
    <div className="song-import-modal-backdrop" onMouseDown={step === "importing" ? undefined : onClose}>
      <div
        className="song-import-modal"
        ref={dialogRef}
        tabIndex={-1}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape" && step !== "importing") onClose();
          if (event.key === "Tab") {
            const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea, select, [tabindex="0"]') ?? []).filter((node) => node.getClientRects().length);
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-label={tr("ui.impBulkTitle")}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="song-import-modal__header">
          <div>
            <p className="song-import-modal__eyebrow">{tr("dashboard.feature.worship")}</p>
            <h2>{tr("ui.impBulkTitle")}</h2>
            <p className="song-import-modal__description">
              {tr("ui.impBulkHint")}
            </p>
          </div>

          <div className="song-import-modal__header-actions">
            {step === "review" && (
              <button
                type="button"
                className="song-import-btn song-import-btn--secondary"
                onClick={handleReset}
                title={tr("ui.startOver")}
              >
                <RefreshCcw size={16} />
                {tr("ui.startOver")}
              </button>
            )}
            <button
              type="button"
              className="song-import-modal__close"
              onClick={onClose}
              title={tr("worship.bulkImport.close")}
              aria-label={tr("ui.impCloseBulk")}
              disabled={step === "importing"}
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="song-import-steps">
          <div className={`song-import-step${step === "pick" ? " is-active" : ""}`}>{tr("ui.impStep1")}</div>
          <div className={`song-import-step${step === "review" ? " is-active" : ""}`}>{tr("ui.impStep2")}</div>
          <div className={`song-import-step${step === "importing" ? " is-active" : ""}`}>{tr("ui.impStep3")}</div>
          <div className={`song-import-step${step === "done" ? " is-active" : ""}`}>{tr("ui.impStep4")}</div>
        </div>

        {error && (
          <div className="song-import-alert song-import-alert--error">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {step === "pick" && (
          <section className="song-import-pick">
            <div className="song-import-pick__workspace">
              <div className="song-import-source-tabs">
                <button
                  type="button"
                  className={`song-import-source-tab${sourceMode === "file" ? " is-active" : ""}`}
                  onClick={() => setSourceMode("file")}
                >
                  <FileUp size={16} />
                  {tr("ui.impFileUpload")}
                </button>
                <button
                  type="button"
                  className={`song-import-source-tab${sourceMode === "text" ? " is-active" : ""}`}
                  onClick={() => setSourceMode("text")}
                >
                  <ClipboardPaste size={16} />
                  {tr("ui.impPasteText")}
                </button>
              </div>

              {sourceMode === "file" ? (
                <div
                  className="song-import-dropzone"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); fileInputRef.current?.click(); } }}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    handleFileSelected(event.dataTransfer.files?.[0] ?? null);
                  }}
                >
                  <input
                    ref={fileInputRef}
                    className="song-import-hidden-input"
                    type="file"
                    accept=".pdf,.docx,.doc,.pptx,.ppt,.odt,.odp,.rtf,.html,.htm,.md,.markdown,.txt"
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => { handleFileSelected(event.target.files?.[0] ?? null); event.target.value = ""; }}
                  />
                  <Upload size={28} />
                  <h3>{selectedFile ? selectedFile.name : tr("ui.impDrop")}</h3>
                  <p>
                    {selectedFile
                      ? tr("ui.impReady", { type: getFileTypeLabel(selectedFile.name) })
                      : tr("ui.impFormats")}
                  </p>
                </div>
              ) : (
                <div className="song-import-paste">
                  <label htmlFor="song-import-text">{tr("ui.impPasteLabel")}</label>
                  <textarea
                    id="song-import-text"
                    value={pastedText}
                    onChange={(event) => setPastedText(event.target.value)}
                    placeholder={tr("ui.impPasteHint")}
                  />
                </div>
              )}
            </div>

            <aside className="song-import-pick__sidebar">
              <div className="song-import-side-card">
                <div className="song-import-side-card__icon">
                  <FileSearch size={18} />
                </div>
                <div>
                  <h3>{tr("ui.impNext")}</h3>
                  <p>{tr("ui.impNextHint")}</p>
                </div>
              </div>

              <div className="song-import-side-card">
                <div className="song-import-side-card__icon">
                  <Music2 size={18} />
                </div>
                <div>
                  <h3>{tr("ui.impOneNumber")}</h3>
                  <p>{tr("ui.impOneNumberHint")}</p>
                </div>
              </div>
            </aside>
          </section>
        )}

        {step === "review" && activeSong && (
          <section className="song-import-review">
            <div className="song-import-review__summary">
              <div className="song-import-summary-card">
                <span className="song-import-summary-card__label">{tr("ui.impSource")}</span>
                <strong>{sourceName}</strong>
              </div>
              <div className="song-import-summary-card">
                <span className="song-import-summary-card__label">{tr("ui.impDetected")}</span>
                <strong>{titleCountLabel(drafts.length)}</strong>
              </div>
              <div className="song-import-summary-card">
                <span className="song-import-summary-card__label">{tr("ui.impImporting")}</span>
                <strong>{tr("ui.impSelected", { count: enabledCount })}</strong>
              </div>
              <div className="song-import-summary-card">
                <span className="song-import-summary-card__label">{tr("ui.impQuality")}</span>
                <strong>{quality ? `${quality.score}/100` : "--"}</strong>
              </div>
            </div>

            {warnings.length > 0 && (
              <div className="song-import-alert song-import-alert--warning">
                <AlertCircle size={18} />
                <div>
                  {warnings.map((warning) => (
                    <p key={warning}>{warning}</p>
                  ))}
                </div>
              </div>
            )}

            <div className="song-import-review__body">
              <aside className="song-import-review__list">
                {drafts.map((draft) => {
                  const slideCount = estimateDraftSlideCount(draft, {
                    linesPerSlide: 2,
                    autoSplit: !/\.(pptx|odp)$/i.test(sourceName),
                  });
                  return (
                    <div
                      key={draft.id}
                      className={`song-import-song-tile${draft.id === activeSong.id ? " is-active" : ""}`}
                      onClick={() => setActiveSongId(draft.id)}
                    >
                      <div className="song-import-song-tile__head">
                        <label
                          className="song-import-checkbox"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={draft.enabled}
                            onChange={(event) => {
                              updateSong(draft.id, (current) => ({ ...current, enabled: event.target.checked }));
                            }}
                          />
                          <span>{draft.enabled ? tr("library.songsTab.import") : tr("setup.skip")}</span>
                        </label>
                        <button
                          type="button"
                          className="song-import-icon-btn"
                          title={tr("ui.impRemove")}
                          onClick={(event) => {
                            event.stopPropagation();
                            setDrafts((current) => {
                              const next = current.filter((item) => item.id !== draft.id);
                              if (draft.id === activeSongId) {
                                setActiveSongId(next[0]?.id ?? null);
                              }
                              return next;
                            });
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <button type="button" className="song-import-song-title" onClick={() => setActiveSongId(draft.id)}>
                        <strong>{draft.hymnNumber && !draft.title.split(/\s+/).includes(draft.hymnNumber) ? `${draft.hymnNumber}. ` : ""}{draft.title || tr("ui.impUntitled")}</strong>
                      </button>
                      <span>{tr("ui.impSections", { count: draft.sections.length })}</span>
                      <span>{tr("ui.impSlides", { count: slideCount })}</span>
                    </div>
                  );
                })}
              </aside>

              <div className="song-import-review__editor">
                <div className="song-import-editor-grid">
                  <label>
                    <span>{tr("ui.songTitle2")}</span>
                    <input
                      value={activeSong.title}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateSong(activeSong.id, (draft) => ({ ...draft, title: value }));
                      }}
                    />
                  </label>

                  <label>
                    <span>{tr("worship.song.artist")}</span>
                    <input
                      value={activeSong.artist ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateSong(activeSong.id, (draft) => ({ ...draft, artist: value }));
                      }}
                      placeholder={tr("obsConnectGate.optional")}
                    />
                  </label>

                  <label>
                    <span>{tr("ui.impHymnNumber")}</span>
                    <input
                      value={activeSong.hymnNumber ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateSong(activeSong.id, (draft) => ({ ...draft, hymnNumber: value }));
                      }}
                      placeholder={tr("obsConnectGate.optional")}
                    />
                  </label>
                </div>

                <div className="song-import-sections">
                  <div className="song-import-sections__head">
                    <h3>{tr("ui.impSectionsTitle")}</h3>
                    <button
                      type="button"
                      className="song-import-btn song-import-btn--secondary"
                      onClick={() => {
                        updateSong(activeSong.id, (draft) => ({
                          ...draft,
                          sections: [...draft.sections, createEmptyImportSection("verse")],
                        }));
                      }}
                    >
                      <Plus size={16} />
                      {tr("ui.impAddSection")}
                    </button>
                  </div>

                  {activeSong.sections.map((section) => (
                    <div key={section.id} className="song-import-section-card">
                      <div className="song-import-section-card__row">
                        <input
                          value={section.label}
                          onChange={(event) => updateActiveSection(activeSong.id, section.id, "label", event.target.value)}
                          placeholder={tr("ui.impSectionLabel")}
                        />

                        <select
                          value={section.type}
                          onChange={(event) => updateActiveSection(activeSong.id, section.id, "type", event.target.value)}
                        >
                          <option value="verse">{tr("ui.impVerse")}</option>
                          <option value="chorus">{tr("ui.impChorus")}</option>
                          <option value="bridge">{tr("ui.impBridge")}</option>
                          <option value="pre-chorus">{tr("ui.impPreChorus")}</option>
                          <option value="tag">{tr("ui.impTag")}</option>
                          <option value="intro">{tr("ui.impIntro")}</option>
                          <option value="outro">{tr("ui.impOutro")}</option>
                          <option value="other">{tr("ui.impOther")}</option>
                          <option value="refrain">{tr("ui.impRefrain")}</option>
                        </select>
                      </div>

                      <textarea
                        value={section.content}
                        onChange={(event) => updateActiveSection(activeSong.id, section.id, "content", event.target.value)}
                        placeholder={tr("ui.impSectionLyrics")}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <aside className="song-import-review__preview">
                <div className="song-import-preview-card">
                  <h3>{tr("bibleModule.slidePreview.preview")}</h3>
                  <pre>{activeSongLyricsPreview}</pre>
                </div>

                {quality && (
                  <div className="song-import-preview-card">
                    <h3>{tr("ui.impStats")}</h3>
                    <dl className="song-import-stats">
                      <div>
                        <dt>{tr("ui.impWords")}</dt>
                        <dd>{quality.stats.words}</dd>
                      </div>
                      <div>
                        <dt>{tr("ui.impLines")}</dt>
                        <dd>{quality.stats.lines}</dd>
                      </div>
                      <div>
                        <dt>{tr("ui.impReadable")}</dt>
                        <dd>{quality.stats.readableLines}</dd>
                      </div>
                    </dl>
                  </div>
                )}
              </aside>
            </div>
          </section>
        )}

        {step === "importing" && (
          <section className="song-import-loading">
            <Loader2 className="song-import-loading__spinner" size={34} />
            <h3>{loadingLabel}</h3>
            <p>
              {importProgress.total > 0
                ? savingSongs
                  ? tr("ui.impSaved", importProgress)
                  : tr("ui.impBatches", importProgress)
                : tr("ui.impWait")}
            </p>
            {importProgress.total > 0 && (
              <div className="song-import-progress">
                <div
                  className="song-import-progress__bar"
                  style={{
                    width: `${Math.max(8, (importProgress.saved / Math.max(importProgress.total, 1)) * 100)}%`,
                  }}
                />
              </div>
            )}
          </section>
        )}

        {step === "done" && (
          <section className="song-import-done">
            <CheckCircle2 size={42} />
            <h3>{tr("ui.impComplete")}</h3>
            <p>{tr("ui.impAdded", { count: importedTitles.length })}</p>

            {importedTitles.length > 0 && (
              <div className="song-import-done__summary" aria-label={tr("ui.impSummary")}>
                <div className="song-import-done__stat">
                  <span>{tr("ui.impAddedLabel")}</span>
                  <strong>{titleCountLabel(importedTitles.length)}</strong>
                </div>
                <div className="song-import-done__stat">
                  <span>{tr("ui.impSource")}</span>
                  <strong>{sourceName}</strong>
                </div>
                <div className="song-import-done__stat song-import-done__stat--wide">
                  <span>{tr("ui.impSummary")}</span>
                  <strong>{importedTitleSummary}</strong>
                </div>
              </div>
            )}

            {importedTitlePreview.length > 0 && (
              <div className="song-import-done__preview" aria-label={tr("ui.impExamples")}>
                <span className="song-import-done__preview-label">{tr("ui.impExamples")}</span>
                <div>
                  {importedTitlePreview.map((title) => (
                    <span key={title}>{title}</span>
                  ))}
                  {hiddenImportedTitleCount > 0 ? <span>{tr("ui.impMore", { count: hiddenImportedTitleCount })}</span> : null}
                </div>
              </div>
            )}
          </section>
        )}

        <footer className="song-import-modal__footer">
          {step === "pick" && (
            <>
              <button
                type="button"
                className="song-import-btn song-import-btn--secondary"
                onClick={onClose}
              >
                {tr("worship.bulkImport.close")}
              </button>
              <button
                type="button"
                className="song-import-btn song-import-btn--primary"
                onClick={() => void handleDetectSongs()}
                disabled={sourceMode === "file" ? !selectedFile : !pastedText.trim()}
              >
                {tr("worship.bulkImport.footer.detectSongs")}
                <FileSearch size={16} />
              </button>
            </>
          )}

          {step === "review" && (
            <>
              <button
                type="button"
                className="song-import-btn song-import-btn--secondary"
                onClick={handleReset}
              >
                <ArrowLeft size={16} />
                {tr("worship.bulkImport.footer.back")}
              </button>
              <button
                type="button"
                className="song-import-btn song-import-btn--primary"
                onClick={() => void handleImport()}
                disabled={enabledCount === 0 || drafts.length === 0}
              >
                {tr("ui.impImportSelected")}
                <FileText size={16} />
              </button>
            </>
          )}

          {step === "done" && (
            <>
              <button
                type="button"
                className="song-import-btn song-import-btn--secondary"
                onClick={handleReset}
              >
                {tr("ui.impImportAnother")}
              </button>
              <button
                type="button"
                className="song-import-btn song-import-btn--primary"
                onClick={onClose}
              >
                {tr("worship.bulkImport.close")}
                <ArrowLeft size={16} className="song-import-btn__flip" />
              </button>
            </>
          )}
        </footer>
      </div>
    </div>, document.body
  );
}
