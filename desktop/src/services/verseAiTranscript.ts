/**
 * verseAiTranscript.ts — saves a Verse AI session to the transcript library.
 *
 * lmDockService calls this whenever a session ends, whoever ended it: the page, the Dock, the menu
 * bar, silence, the screen turning off, or running out of credits.
 */
import type { VoiceBibleCandidate } from "./voiceBibleTypes";

export interface SessionLine {
  text: string;
  /** Seconds from the start of the session. */
  time: number;
}

export interface SessionRecord {
  lines: SessionLine[];
  verses: VoiceBibleCandidate[];
  durationSeconds: number;
}

export interface SavedTranscriptNotice {
  id: string;
  /** False when it is only on this computer because the account could not be reached. */
  synced: boolean;
}

export function formatSessionTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function buildSessionText(lines: SessionLine[]): string {
  return lines.map((line) => `${formatSessionTime(line.time)}\t${line.text}`).join("\n");
}

function sessionTitle(durationSeconds: number): string {
  const date = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const length = durationSeconds >= 60
    ? `${Math.floor(durationSeconds / 60)}m ${durationSeconds % 60}s`
    : `${durationSeconds}s`;
  return `${date} — ${length}`;
}

export async function saveVerseAiSession(record: SessionRecord): Promise<SavedTranscriptNotice> {
  const [{ createTranscript, saveTranscript }, church] = await Promise.all([
    import("../transcripts/transcriptService"),
    // A missing church name must not cost anyone their transcript.
    import("./store").then(({ loadData }) => loadData()).then((data) => data.churchName || "").catch(() => ""),
  ]);
  const transcript = createTranscript({
    title: sessionTitle(record.durationSeconds),
    church,
    language: "English",
    durationSeconds: record.durationSeconds,
    transcriptText: buildSessionText(record.lines),
    sourceType: "transcription",
    scriptures: record.verses.map((verse) => ({
      id: `sc-${verse.book}-${verse.chapter}-${verse.verse}`,
      transcriptId: "",
      reference: verse.label,
      verseText: verse.snippet,
      confidence: verse.confidence,
    })),
  });
  const result = await saveTranscript(transcript);
  return { id: transcript.id, synced: result.ok };
}
