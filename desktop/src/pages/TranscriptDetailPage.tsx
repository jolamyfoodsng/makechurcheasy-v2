import { uiLocale } from "../i18n/uiLocale";
import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import jsPDF from 'jspdf';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Church,
  Clock,
  Copy,
  Download,
  Edit2,
  FileCode,
  FileText,
  Info,
  Languages,
  Search,
  ShieldCheck,
  Timer,
  X,
  Zap,
} from '../components/icons/NativeIcons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkPremiumAccess, getPremiumAccessDeniedMessage } from '../services/premiumActionGuard';
import { useAuth } from '../contexts/AuthContext';
import { trackTranscriptExported } from '../services/tracking';
import { loadTranscripts } from '../transcripts/transcriptService';
import type { Transcript, TranscriptScripture } from '../transcripts/transcriptTypes';
import './TranscriptDetailPage.css';
import WatchTutorialButton from "../components/WatchTutorialButton";

/* ── Helpers ── */

interface ParsedLine {
  time: string;
  text: string;
  highlight?: { type: string; text: string };
}

function parseTranscriptLines(raw: string): ParsedLine[] {
  if (!raw) return [];
  return raw.split('\n').filter(Boolean).map((line, i) => {
    const timestampMatch = line.match(/^(\d{2}:\d{2}:\d{2})[\t ]+(.*)$/);
    if (timestampMatch) return { time: timestampMatch[1], text: timestampMatch[2] };
    return { time: formatTimeFallback(i * 5), text: line };
  });
}

function formatTimeFallback(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `00:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const SCRIPTURE_COLORS = ['yellow', 'green', 'blue', 'purple', 'red', 'cyan', 'pink', 'orange'];

interface DetectedScripture {
  id: number;
  ref: string;
  time: string;
  text: string;
  color: string;
}

function mapScriptures(
  scriptures: TranscriptScripture[],
  lines: ParsedLine[],
): DetectedScripture[] {
  return scriptures.map((s, i) => {
    // Find the line that contains the start of this verse
    let time = '00:00:00';
    if (s.verseText) {
      const prefix = s.verseText.substring(0, 30);
      const idx = lines.findIndex(l => l.text.includes(prefix));
      if (idx >= 0) time = lines[idx].time;
    }
    return {
      id: i + 1,
      ref: s.reference,
      time,
      text: s.verseText,
      color: SCRIPTURE_COLORS[i % SCRIPTURE_COLORS.length],
    };
  });
}

function assignHighlights(
  lines: ParsedLine[],
  scriptures: TranscriptScripture[],
): ParsedLine[] {
  return lines.map(line => {
    for (let i = 0; i < scriptures.length; i++) {
      const verse = scriptures[i].verseText;
      if (!verse) continue;
      // Try matching a meaningful prefix of the verse in the line
      for (let len = Math.min(verse.length, 60); len >= 20; len -= 10) {
        const snippet = verse.substring(0, len);
        if (line.text.includes(snippet)) {
          return { ...line, highlight: { type: SCRIPTURE_COLORS[i % SCRIPTURE_COLORS.length], text: snippet } };
        }
      }
    }
    return line;
  });
}

function formatDurationLabel(sec: number): string {
  if (sec >= 3600) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${h}h ${m}m ${s}s`;
  }
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  }
  return `${sec}s`;
}

/* ── Export Helpers ── */

function sanitizeFilename(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

function buildFilename(transcript: Transcript, type: 'Transcript' | 'Summary' = 'Transcript'): string {
  const date = new Date(transcript.createdAt).toLocaleDateString(uiLocale(), {
    month: 'short', day: 'numeric', year: 'numeric',
  });
  const duration = formatDurationLabel(transcript.durationSeconds).replace(/\s+/g, '');

  const title = transcript.title?.trim();
  const church = transcript.church?.trim();

  if (title) {
    return sanitizeFilename(`${title} - ${date} - ${type}`);
  }
  if (church) {
    return sanitizeFilename(`${church} - ${date} - ${type}`);
  }
  return sanitizeFilename(`${type} - ${date} - ${duration}`);
}

async function saveViaTauriDialog(defaultName: string, bytes: Uint8Array, filterName: string, extensions: string[]): Promise<boolean> {
  try {
    const filePath = await save({
      defaultPath: defaultName,
      filters: [{ name: filterName, extensions }],
    });
    if (!filePath) return false;
    await writeFile(filePath, bytes);
    return true;
  } catch (err) {
    console.error('[Export] saveViaTauriDialog error:', err);
    throw err;
  }
}

/* ── Unicode font loading for jsPDF ── */

let _charisFontLoaded = false;

async function loadCharisSILFont(doc: jsPDF) {
  if (_charisFontLoaded) return;
  try {
    const [regRes, boldRes] = await Promise.all([
      fetch('/fonts/charis-sil/CharisSIL-Regular.ttf'),
      fetch('/fonts/charis-sil/CharisSIL-Bold.ttf'),
    ]);
    const [regBuf, boldBuf] = await Promise.all([
      regRes.arrayBuffer(),
      boldRes.arrayBuffer(),
    ]);
    const toBase64 = (buf: ArrayBuffer) => {
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
      return window.btoa(bin);
    };
    doc.addFileToVFS('CharisSIL-Regular.ttf', toBase64(regBuf));
    doc.addFont('CharisSIL-Regular.ttf', 'CharisSIL', 'normal');
    doc.addFileToVFS('CharisSIL-Bold.ttf', toBase64(boldBuf));
    doc.addFont('CharisSIL-Bold.ttf', 'CharisSIL', 'bold');
    _charisFontLoaded = true;
  } catch (err) {
    console.warn('[PDF Export] Failed to load Charis SIL font, falling back to helvetica:', err);
  }
}

async function exportPDF(
  transcript: Transcript,
  lines: ParsedLine[],
  scriptures: DetectedScripture[],
): Promise<Uint8Array> {
  const doc = new jsPDF();
  await loadCharisSILFont(doc);

  const useFont = (style: 'bold' | 'normal') => {
    doc.setFont(_charisFontLoaded ? 'CharisSIL' : 'helvetica', style);
  };

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 20;
  const maxW = pageW - margin * 2;
  let y = margin;

  const checkPage = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Title
  useFont('bold');
  doc.setFontSize(16);
  const titleLines = doc.splitTextToSize(transcript.title, maxW);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 7 + 4;

  // Metadata
  useFont('normal');
  doc.setFontSize(9);
  doc.setTextColor(120, 120, 120);
  const meta: string[] = [];
  if (transcript.church) meta.push(transcript.church);
  meta.push(new Date(transcript.createdAt).toLocaleDateString(uiLocale(), { month: 'long', day: 'numeric', year: 'numeric' }));
  meta.push(formatDurationLabel(transcript.durationSeconds));
  meta.push(transcript.language);
  doc.text(meta.join('  ·  '), margin, y);
  y += 10;
  doc.setTextColor(0, 0, 0);

  // Divider
  doc.setDrawColor(220, 220, 220);
  doc.line(margin, y, pageW - margin, y);
  y += 10;

  // Transcript heading
  useFont('bold');
  doc.setFontSize(12);
  doc.text('Transcript', margin, y);
  y += 8;

  // Transcript lines
  useFont('normal');
  doc.setFontSize(9);
  for (const line of lines) {
    const full = `${line.time}    ${line.text}`;
    const wrapped = doc.splitTextToSize(full, maxW);
    checkPage(wrapped.length * 4.2 + 2);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4.2 + 1.5;
  }

  // Scriptures section
  if (scriptures.length > 0) {
    y += 8;
    checkPage(16);
    useFont('bold');
    doc.setFontSize(12);
    doc.text(i18n.t("ui.detectedScriptures"), margin, y);
    y += 8;
    useFont('normal');
    doc.setFontSize(9);
    for (const s of scriptures) {
      const line = `${s.ref}  —  ${s.text}`;
      const wrapped = doc.splitTextToSize(line, maxW);
      checkPage(wrapped.length * 4.2 + 3);
      useFont('bold');
      doc.text(wrapped[0], margin, y);
      if (wrapped.length > 1) {
        useFont('normal');
        doc.text(wrapped.slice(1), margin, y + 4);
        y += wrapped.length * 4.2;
      } else {
        y += 5;
      }
      useFont('normal');
      doc.setTextColor(120, 120, 120);
      doc.text(s.time, margin, y);
      doc.setTextColor(0, 0, 0);
      y += 5;
    }
  }

  const arrayBuf = doc.output('arraybuffer');
  return new Uint8Array(arrayBuf);
}

async function exportDOCX(
  transcript: Transcript,
  lines: ParsedLine[],
  scriptures: DetectedScripture[],
): Promise<Uint8Array> {
  const children: Paragraph[] = [];

  // Title
  children.push(new Paragraph({
    children: [new TextRun({ text: transcript.title, bold: true, size: 32, font: 'Calibri' })],
    spacing: { after: 200 },
  }));

  // Metadata
  const meta: string[] = [];
  if (transcript.church) meta.push(transcript.church);
  meta.push(new Date(transcript.createdAt).toLocaleDateString(uiLocale(), { month: 'long', day: 'numeric', year: 'numeric' }));
  meta.push(formatDurationLabel(transcript.durationSeconds));
  meta.push(transcript.language);
  children.push(new Paragraph({
    children: [new TextRun({ text: meta.join('  ·  '), size: 18, color: '888888', font: 'Calibri' })],
    spacing: { after: 300 },
  }));

  // Divider
  children.push(new Paragraph({
    children: [new TextRun({ text: '' })],
    spacing: { after: 200 },
    border: { bottom: { style: 'single' as const, size: 1, color: 'DDDDDD', space: 1 } },
  }));

  // Transcript heading
  children.push(new Paragraph({
    children: [new TextRun({ text: i18n.t("ui.transcript"), bold: true, size: 26, font: 'Calibri' })],
    spacing: { before: 200, after: 150 },
  }));

  // Transcript lines
  for (const line of lines) {
    children.push(new Paragraph({
      children: [
        new TextRun({ text: `${line.time}    `, font: 'Courier New', size: 18, color: '6D7CFF' }),
        new TextRun({ text: line.text, size: 20, font: 'Calibri' }),
      ],
      spacing: { after: 60 },
    }));
  }

  // Scriptures section
  if (scriptures.length > 0) {
    children.push(new Paragraph({
      children: [new TextRun({ text: i18n.t("ui.detectedScriptures"), bold: true, size: 26, font: 'Calibri' })],
      spacing: { before: 400, after: 150 },
    }));
    for (const s of scriptures) {
      children.push(new Paragraph({
        children: [
          new TextRun({ text: s.ref, bold: true, size: 20, font: 'Calibri' }),
          new TextRun({ text: `  —  ${s.text}`, size: 20, font: 'Calibri' }),
        ],
        spacing: { after: 40 },
      }));
      children.push(new Paragraph({
        children: [new TextRun({ text: s.time, size: 16, color: '888888', font: 'Courier New' })],
        spacing: { after: 100 },
      }));
    }
  }

  const doc = new Document({
    sections: [{
      properties: { page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      children,
    }],
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}

function copyTranscriptText(lines: ParsedLine[]): string {
  return lines.map(l => `${l.time}    ${l.text}`).join('\n');
}

/* ── AccessDeniedDialog ── */

interface AccessDeniedDialogProps {
  isOpen: boolean;
  reason: string;
  onClose: () => void;
}

function AccessDeniedDialog({ isOpen, reason, onClose }: AccessDeniedDialogProps) {
  const { t: tr } = useTranslation();
  const msg = getPremiumAccessDeniedMessage(reason);
  return (
    <div className={`modal-overlay ${isOpen ? 'open' : ''}`} onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={20} color="var(--error)" />
            <h2 className="modal-title">{msg.title}</h2>
          </div>
          <button className="modal-close" onClick={onClose} title={tr("ui.close")}><X size={18} /></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{msg.description}</p>
        </div>
        <div className="modal-footer" style={{ gap: 8 }}>
          {msg.action === 'upgrade' && (
            <button className="btn btn-primary btn-block" onClick={onClose} title={tr("ui.upgrade")}>
              <Zap size={16} /> {tr("ui.upgradePlan")}
            </button>
          )}
          {msg.action === 'reconnect' && (
            <button className="btn btn-primary btn-block" onClick={onClose} title={tr("ui.search")}>
              <Search size={16} /> {tr("ui.checkConnection")}
            </button>
          )}
          {msg.action === 'contact' && (
            <button className="btn btn-primary btn-block" onClick={onClose} title={tr("ui.info")}>
              <Info size={16} /> {tr("ui.contactSupport")}
            </button>
          )}
          <button className="btn btn-outline btn-block" onClick={onClose} title={tr("ui.close")}>{tr("ui.close")}</button>
        </div>
      </div>
    </div>
  );
}

/* ── Main Component ── */

interface TranscriptDetailProps {
  transcriptId: string;
  onBack: () => void;
}

export default function TranscriptDetailPage({ transcriptId, onBack }: TranscriptDetailProps) {
  const { t: tr } = useTranslation();
  const { isAdmin } = useAuth();
  const isAdminUser = Boolean(isAdmin);
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'idle' | 'pdf' | 'docx' | 'done_pdf' | 'done_docx'>('idle');
  const [copyState, setCopyState] = useState<'idle' | 'done'>('idle');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [translationExporting, setTranslationExporting] = useState<Record<string, 'idle' | 'pdf' | 'docx' | 'done_pdf' | 'done_docx'>>({});
  const [sidebarTab, setSidebarTab] = useState<'scriptures' | 'translations'>('scriptures');
  const [selectedTranslationId, setSelectedTranslationId] = useState<string | null>(null);
  const [accessDeniedDialog, setAccessDeniedDialog] = useState<{ open: boolean; reason: string }>({ open: false, reason: '' });
  const transcriptScrollRef = useRef<HTMLDivElement>(null);

  // New translations can't be made. The ones already saved stay readable and exportable.
  const [userPlan, setUserPlan] = useState<string>(isAdminUser ? 'admin' : 'free');
  const canUseTranslations = isAdminUser || ['basic', 'growth', 'admin', 'unlimited'].includes(userPlan);

  useEffect(() => {
    loadTranscripts()
      .then(all => {
        setTranscript(all.find(t => t.id === transcriptId) ?? null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [transcriptId]);

  useEffect(() => {
    void checkPremiumAccess('translation').then((access) => {
      setUserPlan(access.plan ?? (isAdminUser ? 'admin' : 'free'));
    });
  }, [isAdminUser]);

  const parsedLines = useMemo(
    () => transcript ? parseTranscriptLines(transcript.transcriptText) : [],
    [transcript],
  );

  const displayLines = useMemo(
    () => transcript ? assignHighlights(parsedLines, transcript.scriptures) : parsedLines,
    [parsedLines, transcript],
  );

  const detected = useMemo(
    () => transcript ? mapScriptures(transcript.scriptures, parsedLines) : [],
    [transcript, parsedLines],
  );

  const selectedTranslation = useMemo(
    () => transcript?.translations.find((item) => item.id === selectedTranslationId) ?? null,
    [transcript, selectedTranslationId],
  );

  const visibleTranscriptLines = useMemo(
    () => selectedTranslation
      ? parseTranscriptLines(selectedTranslation.translatedText)
      : displayLines,
    [displayLines, selectedTranslation],
  );

  useEffect(() => {
    if (transcriptScrollRef.current) transcriptScrollRef.current.scrollTop = 0;
  }, [selectedTranslationId]);

  const doExport = useCallback(async (type: 'pdf' | 'docx') => {
    if (!transcript || exporting !== 'idle') return;
    const access = await checkPremiumAccess('transcriptExport');
    if (!access.allowed) {
      setAccessDeniedDialog({ open: true, reason: access.reason || 'feature_not_available' });
      return;
    }
    setExporting(type);
    try {
      const filename = buildFilename(transcript, 'Transcript');
      let bytes: Uint8Array;
      if (type === 'pdf') {
        bytes = await exportPDF(transcript, displayLines, detected);
      } else {
        bytes = await exportDOCX(transcript, displayLines, detected);
      }
      const saved = type === 'pdf'
        ? await saveViaTauriDialog(`${filename}.pdf`, bytes, 'PDF', ['pdf'])
        : await saveViaTauriDialog(`${filename}.docx`, bytes, i18n.t("ui.wordDocument2"), ['docx']);
      if (saved) {
        setExporting(`done_${type}` as typeof exporting);
        trackTranscriptExported(type);
        setTimeout(() => setExporting('idle'), 2000);
      } else {
        setExporting('idle');
      }
    } catch (err) {
      console.error('[Export] failed:', err);
      setExporting('idle');
    }
  }, [transcript, displayLines, detected, exporting]);

  const doExportTranslation = useCallback(async (translationId: string, translatedText: string, language: string, type: 'pdf' | 'docx') => {
    if (!transcript) return;
    const access = await checkPremiumAccess('translationExport');
    if (!access.allowed) {
      setAccessDeniedDialog({ open: true, reason: access.reason || 'feature_not_available' });
      return;
    }
    const prev = translationExporting[translationId];
    if (prev && prev !== 'idle' && !prev.startsWith('done')) return;
    setTranslationExporting(prev => ({ ...prev, [translationId]: type }));
    try {
      const lines = translatedText.split('\n').filter(l => l.trim()).map(l => {
        const m = l.match(/^(\d{2}:\d{2}:\d{2})\s+(.*)$/);
        return { time: m?.[1] || '', text: m?.[2] || l };
      });
      const exportTranscript = { ...transcript, title: `${transcript.title} (${language})`, transcriptText: translatedText };
      const filename = buildFilename(exportTranscript, 'Transcript');
      let bytes: Uint8Array;
      if (type === 'pdf') {
        bytes = await exportPDF(exportTranscript, lines, []);
      } else {
        bytes = await exportDOCX(exportTranscript, lines, []);
      }
      const saved = type === 'pdf'
        ? await saveViaTauriDialog(`${filename}.pdf`, bytes, 'PDF', ['pdf'])
        : await saveViaTauriDialog(`${filename}.docx`, bytes, i18n.t("ui.wordDocument2"), ['docx']);
      if (saved) {
        setTranslationExporting(prev => ({ ...prev, [translationId]: `done_${type}` as any }));
        trackTranscriptExported(type);
        setTimeout(() => setTranslationExporting(prev => ({ ...prev, [translationId]: 'idle' })), 2000);
      } else {
        setTranslationExporting(prev => ({ ...prev, [translationId]: 'idle' }));
      }
    } catch (err) {
      console.error('[Export] translation export failed:', err);
      setTranslationExporting(prev => ({ ...prev, [translationId]: 'idle' }));
    }
  }, [transcript, translationExporting]);

  const handleCopy = useCallback(() => {
    if (copyState === 'done') return;
    const text = copyTranscriptText(visibleTranscriptLines);
    navigator.clipboard.writeText(text).then(() => {
      setCopyState('done');
      setTimeout(() => setCopyState('idle'), 2000);
    });
  }, [visibleTranscriptLines, copyState]);

  const renderHighlight = (text: string, highlight?: { type: string; text: string }) => {
    if (!highlight) return text;
    const parts = text.split(highlight.text);
    if (parts.length < 2) return text;
    return (
      <>
        {parts[0]}
        <span className={`hl-${highlight.type}`}>{highlight.text}</span>
        {parts.slice(1).join(highlight.text)}
      </>
    );
  };

  const getIconColorClass = (color: string) => {
    switch (color) {
      case 'yellow': return 'icon-yellow';
      case 'green': return 'icon-green';
      case 'blue': return 'icon-blue';
      case 'purple': return 'icon-purple';
      case 'red': return 'icon-yellow';
      default: return 'icon-yellow';
    }
  };

  /* ── Loading / Not-found states ── */

  if (loading) {
    return (
      <div className="detail-view">
        <div className="back-link" style={{ padding: 24, color: 'var(--app-text-muted)' }}>{tr("ui.loadingTranscript")}</div>
      </div>
    );
  }

  if (!transcript) {
    return (
      <div className="detail-view">
        <div style={{ padding: 24 }}>
          <button className="back-link" onClick={onBack} title={tr("ui.goBack")}>
            <ArrowLeft size={16} /> {tr("ui.backToTranscripts")}
          </button>
          <h2 className="main-title" style={{ marginTop: 24 }}>{tr("ui.transcriptNotFound")}</h2>
          <p style={{ color: 'var(--app-text-muted)' }}>{tr("ui.theTranscriptYouReLookingForDoesn")}</p>
        </div>
      </div>
    );
  }

  /* ── Derived data ── */

  const createdDate = new Date(transcript.createdAt);
  const dateLabel = createdDate.toLocaleDateString(uiLocale(), { month: 'short', day: 'numeric', year: 'numeric' });
  const timeLabel = createdDate.toLocaleTimeString(uiLocale(), { hour: 'numeric', minute: '2-digit' });
  const durationLabel = formatDurationLabel(transcript.durationSeconds);

  const showTranslations = canUseTranslations && transcript.translations.length > 0;

  return (
    <div className="detail-view">
      {/* Header Section */}
      <div className="detail-header-section">
        <button className="back-link" onClick={onBack} title={tr("ui.goBack")}>
          <ArrowLeft size={16} /> {tr("ui.backToTranscripts")}
        </button>

        <div className="detail-title-row">
          <div className="title-left">
            <div className="title-flex">
              <h1 className="main-title">{transcript.title}</h1>
              <button className="edit-btn" title={tr("ui.editTitle")}><Edit2 size={12} /></button>
            </div>
            <div className="meta-row">
              {transcript.church && <div className="meta-item"><Church size={14} /> {transcript.church}</div>}
              <div className="meta-item"><Calendar size={14} /> {dateLabel}</div>
              <div className="meta-item"><Clock size={14} /> {timeLabel}</div>
              <div className="meta-item"><Timer size={14} /> {durationLabel}</div>
              <div className="meta-item">
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }}></div>
                {transcript.language}
              </div>
            </div>
          </div>

          <div className="title-actions">
            <WatchTutorialButton page="transcript-detail" size="compact" />
            <div className="btn-export" style={{ position: 'relative' }}>
              <button
                className="btn-export-main"
                style={{
                  transition: 'all 0.3s',
                  backgroundColor: (exporting === 'done_pdf' || exporting === 'done_docx') ? 'rgba(16, 185, 129, 0.1)' : undefined,
                  color: (exporting === 'done_pdf' || exporting === 'done_docx') ? '#34d399' : undefined
                }}
                onClick={() => {
                  if (exporting !== 'idle') return;
                  setShowExportMenu(!showExportMenu);
                }}
                disabled={exporting !== 'idle' && !exporting.startsWith('done')}
                title={tr("ui.done")}>
                {exporting !== 'idle' && !exporting.startsWith('done') ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 14, height: 14, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                    {tr("ui.saving")}
                  </span>
                ) : exporting === 'done_pdf' || exporting === 'done_docx' ? (
                  <><CheckCircle2 size={16} /> {tr("ui.exported")}</>
                ) : (
                  <><Download size={16} /> {tr("ui.export")} <ChevronDown size={14} style={{ marginLeft: 2, opacity: 0.6 }} /></>
                )}
              </button>
              {showExportMenu && (
                <>
                  <div
                    style={{ position: 'fixed', inset: 0, zIndex: 99 }}
                    onClick={() => setShowExportMenu(false)}
                  />
                  <div className="export-popover">
                    <button
                      className="export-popover-item"
                      onClick={() => { setShowExportMenu(false); doExport('pdf'); }}
                      title={tr("ui.export")}>
                      <FileText size={15} />
                      <span>{tr("ui.exportAsPdf")}</span>
                    </button>
                    <div className="export-popover-divider" />
                    <button
                      className="export-popover-item"
                      onClick={() => { setShowExportMenu(false); doExport('docx'); }}
                      title={tr("ui.export")}>
                      <FileCode size={15} />
                      <span>{tr("ui.exportAsDocx")}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="detail-tabs">
          <button className="tab-btn active" title={tr("ui.transcript")}>{tr("ui.transcript")}</button>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="detail-content">

        {/* Left/Center Transcript Panel */}
        <div className="transcript-panel">
          <div className="transcript-toolbar">
            {selectedTranslation ? (
              <div className="transcript-language-heading">
                <button
                  type="button"
                  className="transcript-language-back"
                  onClick={() => setSelectedTranslationId(null)}
                  title={tr("ui.backToOriginalTranscript")}
                >
                  <ArrowLeft size={16} />
                </button>
                <div>
                  <span className="transcript-language-label">{tr("ui.translatedTranscript")}</span>
                  <strong>{selectedTranslation.language}</strong>
                </div>
              </div>
            ) : (
              <div className="search-input-wrapper">
                <input type="text" className="search-input" placeholder={tr("ui.searchInTranscript")} />
              </div>
            )}
            <div className="toolbar-actions">
              <button
                className="btn-icon-only"
                style={{
                  background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                  color: copyState === 'done' ? '#34d399' : undefined
                }}
                onClick={handleCopy}
                title={tr("ui.copy2")}>
                {copyState === 'done' ? <CheckCircle2 size={16} color="#34d399" /> : <Copy size={16} className="text-muted" />}
              </button>
            </div>
          </div>

          <div className="transcript-scroll" ref={transcriptScrollRef}>
            {visibleTranscriptLines.map((line, i) => (
              <div key={i} className={`t-line-wrapper ${line.highlight ? 'has-highlight' : ''}`}
                style={line.highlight ? { borderLeftColor: `var(--hl-${line.highlight.type})` } : {}}>
                <div className="t-timestamp">{line.time}</div>
                <div className="t-content">
                  {selectedTranslation ? line.text : renderHighlight(line.text, line.highlight)}
                </div>
              </div>
            ))}
            <div style={{ height: '80px' }}></div>
          </div>


        </div>

        {/* Right Sidebar - Scriptures & Translations */}
        <div className="right-sidebar">
          {/* Sidebar Tabs */}
          <div className="sidebar-tabs">
            <button
              className={`sidebar-tab ${sidebarTab === 'scriptures' ? 'active' : ''}`}
              onClick={() => setSidebarTab('scriptures')}
              title={tr("ui.scripturesDetectedTitle")}>
              <BookOpen size={14} />
              {tr("ui.scriptures")}
              {detected.length > 0 && (
                <span className="tab-count">{detected.length}</span>
              )}
            </button>
            {showTranslations && (
              <button
                className={`sidebar-tab ${sidebarTab === 'translations' ? 'active' : ''}`}
                onClick={() => setSidebarTab('translations')}
                title={tr("ui.translations")}
              >
                <Languages size={14} />
                {tr("ui.translations")}
                {transcript.translations.length > 0 && (
                  <span className="tab-count">{transcript.translations.length}</span>
                )}
              </button>
            )}
          </div>

          {/* Scriptures Tab */}
          {sidebarTab === 'scriptures' && (
            <div className="sidebar-tab-content">
              <div className="scripture-cards">
                {detected.map((scrip) => (
                  <div key={scrip.id} className="s-card">
                    <div className="s-card-header">
                      <div className="s-card-title-group">
                        <div className={`s-icon ${getIconColorClass(scrip.color)}`}>
                          <BookOpen size={16} />
                        </div>
                        <div className="s-title">{scrip.ref}</div>
                      </div>
                      <div className="s-actions">
                        <ArrowUpRight size={14} className="s-action-icon" />
                        <Copy size={14} className="s-action-icon" />
                      </div>
                    </div>
                    <div className="s-text">{scrip.text}</div>
                    <div className="s-time">{scrip.time}</div>
                  </div>
                ))}
                {detected.length === 0 && (
                  <div className="sidebar-empty-state">
                    <BookOpen size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
                    <p>{tr("ui.noScripturesDetectedInThisTranscript")}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Translations Tab */}
          {showTranslations && sidebarTab === 'translations' && (
            <div className="sidebar-tab-content">
              <div className="translation-cards">
                {transcript.translations.map((t) => {
                  const expState = translationExporting[t.id] || 'idle';
                  const isExporting = expState !== 'idle' && !expState.startsWith('done');
                  return (
                    <div key={t.id} className="translation-card">
                      <div className="translation-card-header">
                        <div className="translation-lang">
                          <Languages size={14} />
                          <span>{t.language}</span>
                        </div>
                        <div className="translation-date">
                          {new Date(t.createdAt).toLocaleDateString(uiLocale(), { month: 'short', day: 'numeric' })}
                        </div>
                      </div>
                      <div className="translation-preview">
                        {t.translatedText.substring(0, 150)}...
                      </div>
                      <div className="translation-actions">
                        <button
                          className="btn-icon-small"
                          title={tr("ui.viewTranslation")}
                          aria-label={tr("ui.viewTranscript", { language: t.language })}
                          onClick={() => {
                            setSelectedTranslationId(t.id);
                            setSidebarTab('translations');
                            setCopyState('idle');
                          }}
                        >
                          <ArrowUpRight size={12} />
                        </button>
                        <button
                          className="btn-icon-small"
                          title={tr("ui.copyTranslation")}
                          onClick={async () => {
                            const access = await checkPremiumAccess('translationExport');
                            if (!access.allowed) {
                              setAccessDeniedDialog({ open: true, reason: access.reason || 'feature_not_available' });
                              return;
                            }
                            navigator.clipboard.writeText(t.translatedText);
                          }}
                        >
                          <Copy size={12} />
                        </button>
                        {canUseTranslations && (
                          <div className="translation-export-group">
                            <button
                              className={`btn-icon-small ${expState === 'done_pdf' ? 'export-success' : ''}`}
                              title={tr("ui.exportAsPdf")}
                              disabled={isExporting}
                              onClick={() => doExportTranslation(t.id, t.translatedText, t.language, 'pdf')}
                            >
                              {isExporting && expState === 'pdf' ? (
                                <div className="btn-spinner" />
                              ) : expState === 'done_pdf' ? (
                                <CheckCircle2 size={12} />
                              ) : (
                                <FileText size={12} />
                              )}
                            </button>
                            <button
                              className={`btn-icon-small ${expState === 'done_docx' ? 'export-success' : ''}`}
                              title={tr("ui.exportAsWord")}
                              disabled={isExporting}
                              onClick={() => doExportTranslation(t.id, t.translatedText, t.language, 'docx')}
                            >
                              {isExporting && expState === 'docx' ? (
                                <div className="btn-spinner" />
                              ) : expState === 'done_docx' ? (
                                <CheckCircle2 size={12} />
                              ) : (
                                <FileCode size={12} />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

      </div>

      <AccessDeniedDialog
        isOpen={accessDeniedDialog.open}
        reason={accessDeniedDialog.reason}
        onClose={() => setAccessDeniedDialog({ open: false, reason: '' })}
      />

    </div>
  );
}
