/**
 * DocsWorkspace.tsx — documents and sermon notes in the Studio.
 *
 *  Documents  PDF, Word and PowerPoint files, imported as one picture per page (the same way the
 *             Media page does it). Pick a document, then a page: click = Preview, double-click =
 *             Project. ‹ › step pages, − + zoom the thumbnails, Fit / Fill sets how a page fills
 *             the screen.
 *  Notes      sermon notes (from Verse AI and the Dock's Notes tab); each blank-line block is a slide.
 */
import { useTranslation } from "react-i18next";
import i18n from "../../i18n";
import { fuzzyFilter } from "../../services/fuzzySearch";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarPlus, ChevronDown, ChevronLeft, ChevronUp, Maximize2, ChevronRight, Eye, FileText, Loader2, Minus, NotebookPen, Pencil, Play, Plus, Search, Upload, X } from "../../components/icons/NativeIcons";
import type { MediaItem } from "../../library/libraryTypes";
import type { DockNote } from "../../dock/dockNotesStorage";
import type { StudioSlide } from "../studioEngine";
import StudioModal from "./StudioModal";
import { useNarrow } from "./useNarrow";
import StudioMenu, { menuAt, type StudioMenuState } from "./StudioMenu";
import { DOCUMENT_ACCEPT } from "../../services/importSafety";
import StudioTip, { DOCS_TIPS } from "./StudioTip";

export interface StudioDocument {
  id: string;
  name: string;
  pages: MediaItem[];
  createdAt: string;
}

/** Group rendered pages into documents, newest first. */
export function groupDocuments(media: MediaItem[]): StudioDocument[] {
  const map = new Map<string, StudioDocument>();
  for (const item of media) {
    if (!item.documentId && item.source !== "document-conversion") continue;
    if (item.type !== "image") continue;
    const id = item.documentId || `doc-${item.documentSourceName || item.name}`;
    const doc = map.get(id) ?? { id, name: item.documentSourceName || item.name, pages: [], createdAt: item.createdAt };
    doc.pages.push(item);
    if (item.createdAt > doc.createdAt) doc.createdAt = item.createdAt;
    map.set(id, doc);
  }
  for (const doc of map.values()) doc.pages.sort((a, b) => (a.documentPageNumber ?? 0) - (b.documentPageNumber ?? 0));
  return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export type DocsSelection = { kind: "doc"; id: string } | { kind: "note"; id: string } | null;

interface DocsWorkspaceProps {
  documents: StudioDocument[];
  notes: DockNote[];
  selection: DocsSelection;
  onSelect: (selection: DocsSelection) => void;
  /** Slides of the open document or note. */
  slides: StudioSlide[];
  selectedKey: string;
  liveKey: string;
  base: string;
  onPick: (index: number) => void;
  onProject: (index: number) => void;
  onSchedule: (index: number) => void;
  onScheduleWhole: () => void;
  fit: "contain" | "cover";
  onFit: (fit: "contain" | "cover") => void;
  onImport: (files: FileList) => void;
  importing: string;
  /** How far a page that fills the screen is scrolled, 0 (top) to 100 (bottom). */
  scroll: number;
  onScroll: (percent: number) => void;
  /** Which part to show: documents only (Docs), notes only (Text → Notes), or both. */
  mode?: "all" | "documents" | "notes";
  /** Notes only: the Lines per slide + Translate row, shown above the slides. */
  tools?: ReactNode;
  /** Notes only: save changes made in the editor (blank lines between points make the slides). */
  onSaveNote?: (id: string, changes: { title: string; content: string }) => void;
}

const DOC_ACCEPT = DOCUMENT_ACCEPT;

const IMPORT_CHOICES: Array<{ label: string; sub: string; accept: string }> = [
  { label: "PDF", get sub() { return i18n.t("ui.onePicturePerPage"); }, accept: ".pdf,application/pdf" },
  { get label() { return i18n.t("ui.powerpointPresentation"); }, get sub() { return i18n.t("ui.pptxOnePicturePerSlide"); }, accept: ".pptx" },
  { get label() { return i18n.t("ui.wordDocument"); }, get sub() { return i18n.t("ui.docxOnePicturePerPage"); }, accept: ".docx" },
  { get label() { return i18n.t("ui.textWebPageOrOpendocument"); }, get sub() { return i18n.t("ui.txtMdRtfHtmlOdtOdpOne"); }, accept: ".txt,.md,.markdown,.rtf,.html,.htm,.odt,.odp" },
  { get label() { return i18n.t("ui.anyDocument"); }, get sub() { return i18n.t("ui.severalFilesAtOnceProgramsAndRenamed"); }, accept: DOC_ACCEPT },
];

export default function DocsWorkspace(props: DocsWorkspaceProps) {
  const { t: tr } = useTranslation();
  const { documents, notes, selection, slides, selectedKey, liveKey, base } = props;
  const mode = props.mode ?? "all";
  const showDocs = mode !== "notes";
  const showNotes = mode !== "documents";
  const searchLabel = mode === "notes" ? i18n.t("ui.searchNotes") : mode === "documents" ? i18n.t("ui.searchDocuments") : i18n.t("ui.searchDocumentsAndNotes");
  const [query, setQuery] = useState("");
  const [zoom, setZoom] = useState(2);
  const [menu, setMenu] = useState<StudioMenuState | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const narrow = useNarrow(rootRef, 560);
  const [importMenu, setImportMenu] = useState(false);
  const [listing, setListing] = useState(!selection);
  const selectionKey = selection ? `${selection.kind}:${selection.id}` : "";
  const openedRef = useRef(selectionKey);
  useEffect(() => {
    if (openedRef.current !== selectionKey) setListing(!selectionKey);
    openedRef.current = selectionKey;
  }, [selectionKey]);
  const [viewing, setViewing] = useState(false);
  const [editNote, setEditNote] = useState<{ id: string; title: string; content: string } | null>(null);
  const pickImport = (accept: string) => {
    setImportMenu(false);
    if (fileRef.current) {
      fileRef.current.accept = accept;
      fileRef.current.click();
    }
  };

  const needle = query.trim().toLowerCase();
  const docList = useMemo(() => fuzzyFilter(documents, needle, (d) => d.name), [documents, needle]);
  const noteList = useMemo(() => fuzzyFilter([...notes].sort((a, b) => b.updatedAt - a.updatedAt),
    needle, (n) => [n.title || "", n.content]), [notes, needle]);

  const selectedIndex = slides.findIndex((s) => s.key === selectedKey);
  const isDoc = selection?.kind === "doc";
  const title = isDoc
    ? documents.find((d) => d.id === selection.id)?.name
    : selection?.kind === "note" ? (notes.find((n) => n.id === selection.id)?.title || i18n.t("ui.untitledNote")) : "";

  const step = (delta: number) => {
    if (slides.length === 0) return;
    const next = Math.max(0, Math.min(slides.length - 1, (selectedIndex < 0 ? 0 : selectedIndex + delta)));
    props.onPick(next);
  };

  const itemMenu = (index: number, event: { clientX: number; clientY: number }) => setMenu(menuAt(event, [
    { label: tr("ui.preview"), icon: <Eye size={14} />, onSelect: () => props.onPick(index) },
    { label: tr("ui.project"), icon: <Play size={14} />, hint: tr("ui.doubleClick"), onSelect: () => props.onProject(index) },
    { label: isDoc ? tr("ui.addPageToSchedule") : tr("ui.addSlideToSchedule"), icon: <CalendarPlus size={14} />, divider: true, onSelect: () => props.onSchedule(index) },
    ...(isDoc ? [] : [{ label: tr("ui.addWholeNoteToSchedule"), icon: <CalendarPlus size={14} />, onSelect: props.onScheduleWhole }]),
  ]));

  return (
    <section ref={rootRef} className={`st-split2${narrow ? " is-narrow" : ""} ${listing || !selection ? "is-listing" : "is-open"}`} aria-label={mode === "notes" ? tr("ui.notes") : tr("ui.docs")}>
      <div className="st-lib">
        <div className="st-lib__top">
          <div className="st-searchbox">
            <Search size={13} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchLabel} aria-label={searchLabel} />
            {query && <button type="button" onClick={() => setQuery("")} aria-label={tr("ui.clearSearch")}><X size={12} /></button>}
          </div>
        </div>
        <div className="st-lib__list">
          {showDocs && mode === "all" && <div className="st-lib__group">{tr("ui.documents")}</div>}
          {showDocs && docList.length === 0 && <div className="st-empty st-empty--small">{documents.length ? tr("ui.noDocumentMatches") : tr("ui.importAPdfWordPowerpointOrText")}</div>}
          {showDocs && docList.map((d) => (
            <div key={d.id} className={`st-lib__row${selection?.kind === "doc" && selection.id === d.id ? " is-on" : ""}`}>
              <button type="button" className="st-lib__main" onClick={() => { setListing(false); props.onSelect({ kind: "doc", id: d.id }); }}>
                <span className="st-lib__title"><FileText size={12} /> {d.name}</span>
                <span className="st-lib__sub">{tr("ui.nPages", { count: d.pages.length })}</span>
              </button>
            </div>
          ))}
          {showNotes && mode === "all" && <div className="st-lib__group">{tr("ui.sermonNotes")}</div>}
          {showNotes && noteList.length === 0 && <div className="st-empty st-empty--small">{notes.length ? tr("ui.noNoteMatches") : tr("ui.notesFromVerseAiAndTheDock")}</div>}
          {showNotes && noteList.map((n) => (
            <div key={n.id} className={`st-lib__row${selection?.kind === "note" && selection.id === n.id ? " is-on" : ""}`}>
              <button type="button" className="st-lib__main" onClick={() => { setListing(false); props.onSelect({ kind: "note", id: n.id }); }}>
                <span className="st-lib__title"><NotebookPen size={12} /> {n.title || tr("ui.untitledNote")}</span>
                <span className="st-lib__sub">{n.content.split("\n").find((l) => l.trim()) || tr("ui.emptyNote")}</span>
              </button>
            </div>
          ))}
        </div>
        {showDocs && (
          <div className="st-lib__foot st-import">
            <StudioTip tips={DOCS_TIPS()} />
            {importMenu && (
              <div className="st-import__menu" role="menu">
                {IMPORT_CHOICES.map((c) => (
                  <button key={c.label} type="button" role="menuitem" onClick={() => pickImport(c.accept)}>
                    <strong>{c.label}</strong>
                    <span>{c.sub}</span>
                  </button>
                ))}
                <p className="st-import__tip">{tr("ui.googleDocsOrSlidesChooseFileDownload")}</p>
              </div>
            )}
            <button type="button" className="studio-btn studio-btn--primary" onClick={() => setImportMenu((v) => !v)} disabled={Boolean(props.importing)} aria-expanded={importMenu}>
              {props.importing ? <Loader2 size={13} className="st-spin" /> : <Upload size={13} />} {tr("ui.import")} <ChevronDown size={13} />
            </button>
            <input ref={fileRef} type="file" hidden multiple accept={DOC_ACCEPT} onChange={(e) => { if (e.target.files?.length) props.onImport(e.target.files); e.target.value = ""; }} />
          </div>
        )}
      </div>

      <div className="st-pages">
        {props.importing && <div className="st-banner" role="status">{props.importing}</div>}
        {!selection ? (
          <div className="st-empty st-empty--big"><FileText size={22} /> {mode === "notes" ? tr("ui.pickANoteOnTheLeft") : mode === "documents" ? tr("ui.pickADocumentOnTheLeft") : tr("ui.pickADocumentOrANoteOn")}</div>
        ) : (
          <>
            <button type="button" className="st2-back" onClick={() => setListing(true)}><ChevronLeft size={15} /> {tr("ui.backToLibrary")}</button>
            <div className="st-pages__bar">
              <h2 title={title}>{title}</h2>
              <div className="st-stepper">
                <button type="button" className="st-iconbtn" onClick={() => step(-1)} disabled={selectedIndex <= 0} aria-label={tr("ui.previousPage")} title={tr("ui.previousPage")}><ChevronLeft size={16} /></button>
                <span className="st-pages__count">{selectedIndex >= 0 ? selectedIndex + 1 : "–"} / {slides.length}</span>
                <button type="button" className="st-iconbtn" onClick={() => step(1)} disabled={selectedIndex >= slides.length - 1} aria-label={tr("ui.nextPage")} title={tr("ui.nextPage")}><ChevronRight size={16} /></button>
              </div>
              {isDoc && (
                <>
                  <div className="st-stepper" aria-label={tr("ui.zoom")}>
                    <button type="button" className="st-iconbtn" onClick={() => setZoom((z) => Math.max(1, z - 1))} aria-label={tr("ui.smallerPages")} title={tr("ui.smallerPages")}><Minus size={14} /></button>
                    <button type="button" className="st-iconbtn" onClick={() => setZoom((z) => Math.min(4, z + 1))} aria-label={tr("ui.biggerPages")} title={tr("ui.biggerPages")}><Plus size={14} /></button>
                  </div>
                  <div className="st-stepper st-docscroll" role="group" aria-label={tr("ui.scrollThePageOnTheScreen")} title={tr("ui.moveAPageThatFillsTheScreen")}>
                    <button type="button" className="st-iconbtn" onClick={() => props.onScroll(Math.max(0, props.scroll - 10))} disabled={props.scroll <= 0} aria-label={tr("ui.scrollUp")} title={tr("ui.scrollUp")}><ChevronUp size={15} /></button>
                    <input type="range" min={0} max={100} step={1} value={props.scroll} onChange={(e) => props.onScroll(Number(e.target.value))} aria-label={tr("ui.pagePosition")} />
                    <button type="button" className="st-iconbtn" onClick={() => props.onScroll(Math.min(100, props.scroll + 10))} disabled={props.scroll >= 100} aria-label={tr("ui.scrollDown")} title={tr("ui.scrollDown")}><ChevronDown size={15} /></button>
                  </div>
                  <button type="button" className="studio-btn" onClick={() => setViewing(true)} disabled={selectedIndex < 0} title={tr("ui.readThisPageHereAndScrollIt")}><Maximize2 size={13} /> {tr("ui.view")}</button>
                  <div className="st-seg" role="group" aria-label={tr("ui.pageOnTheScreen")}>
                    <button type="button" className={props.fit === "contain" ? "is-on" : ""} onClick={() => props.onFit("contain")} title={tr("ui.showTheWholePage")}>{tr("ui.fitToScreen")}</button>
                    <button type="button" className={props.fit === "cover" ? "is-on" : ""} onClick={() => props.onFit("cover")} title={tr("ui.fillTheScreenEdgesMayBeCut")}>{tr("ui.fill")}</button>
                  </div>
                </>
              )}
              {!isDoc && props.onSaveNote && selection?.kind === "note" && (
                <button type="button" className="studio-btn" onClick={() => { const n = notes.find((x) => x.id === selection.id); if (n) setEditNote({ id: n.id, title: n.title || "", content: n.content }); }} title={tr("ui.changeTheWordsOfThisNote")}><Pencil size={13} /> {tr("ui.edit3")}</button>
              )}
              <button type="button" className="studio-btn" onClick={props.onScheduleWhole}><CalendarPlus size={13} /> {tr("ui.addToSchedule")}</button>
            </div>
            {!isDoc && props.tools}
            <div className={isDoc ? `st-pages__grid st-pages__grid--z${zoom}` : "st-pages__notes"}>
              {slides.length === 0 && <div className="st-empty">{isDoc ? tr("ui.thisDocumentHasNoPages") : tr("ui.thisNoteIsEmpty")}</div>}
              {slides.map((slide, i) => {
                const isSel = slide.key === selectedKey;
                const isLive = slide.key === liveKey;
                const small = (slide as StudioSlide & { thumb?: string }).thumb;
                const thumb = small && /^(data:|https?:|blob:)/i.test(small) ? small : slide.media?.url ? `${base}${small || slide.media.url}` : "";
                return (
                  <div
                    key={slide.key}
                    role="button"
                    tabIndex={0}
                    className={`${isDoc ? "st-page" : "st-section"}${isSel ? " is-selected" : ""}${isLive ? " is-live" : ""}`}
                    onClick={() => props.onPick(i)}
                    onDoubleClick={() => props.onProject(i)}
                    onKeyDown={(e) => { if (e.key === "Enter") props.onPick(i); }}
                    onContextMenu={(e) => { e.preventDefault(); itemMenu(i, e); }}
                  >
                    {isDoc ? (
                      <>
                        <span className="st-page__img">{thumb ? <img src={thumb} alt="" loading="lazy" /> : <FileText size={20} />}</span>
                        <span className="st-page__num">{i + 1}{isLive && <span className="st-tag st-tag--live">LIVE</span>}</span>
                      </>
                    ) : (
                      <>
                        <span className="st-section__tag">{tr("ui.slide2")} {i + 1}</span>
                        <span className="st-section__text">{slide.text}</span>
                        {isLive && <span className="st-tag st-tag--live">LIVE</span>}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      {viewing && selectedIndex >= 0 && slides[selectedIndex]?.media?.url && (
        <StudioModal title={tr("ui.page3", { title, value: selectedIndex + 1 })} big onClose={() => setViewing(false)}
          actions={(
            <div className="st-stepper">
              <button type="button" className="st-iconbtn" onClick={() => step(-1)} disabled={selectedIndex <= 0} aria-label={tr("ui.previousPage")}><ChevronLeft size={16} /></button>
              <span className="st-pages__count">{selectedIndex + 1} / {slides.length}</span>
              <button type="button" className="st-iconbtn" onClick={() => step(1)} disabled={selectedIndex >= slides.length - 1} aria-label={tr("ui.nextPage")}><ChevronRight size={16} /></button>
            </div>
          )}>
          <div className="st-docview">
            <img src={`${base}${slides[selectedIndex]?.media?.url ?? ""}`} alt={tr("ui.page4", { value: selectedIndex + 1 })} />
          </div>
        </StudioModal>
      )}
      {editNote && (
        <StudioModal title={tr("ui.editNote")} onClose={() => setEditNote(null)}>
          <div className="st-noteedit">
            <label>{tr("ui.title")}<input value={editNote.title} onChange={(e) => setEditNote({ ...editNote, title: e.target.value })} /></label>
            <label>{tr("ui.wordsLeaveABlankLineBetweenSlides")}
              <textarea rows={14} value={editNote.content} onChange={(e) => setEditNote({ ...editNote, content: e.target.value })} autoFocus />
            </label>
            <div className="st-noteedit__actions">
              <button type="button" className="studio-btn" onClick={() => setEditNote(null)}>{tr("ui.cancel")}</button>
              <button
                type="button"
                className="studio-btn studio-btn--primary"
                disabled={!editNote.content.trim()}
                onClick={() => { props.onSaveNote?.(editNote.id, { title: editNote.title.trim(), content: editNote.content.trim() }); setEditNote(null); }}
              >{tr("ui.save")}</button>
            </div>
          </div>
        </StudioModal>
      )}
      <StudioMenu menu={menu} onClose={() => setMenu(null)} />
    </section>
  );
}
