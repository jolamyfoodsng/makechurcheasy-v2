/**
 * aiAssist.ts — the small AI helpers in Worship and Notes (summaries).
 *
 * They are paid for with the same time that Verse AI listening uses (the transcription
 * balance), never with the normal credits. One use costs AI_ASSIST_SECONDS of that time.
 */

export type AiAssistTask = "summarize-note" | "summarize-song";

/** Time one AI helper use takes from the Verse AI balance (1 minute = 1 Verse AI credit). */
export const AI_ASSIST_SECONDS = 60;

/** Longest text sent to the model. */
export const AI_ASSIST_MAX_CHARS = 12_000;

export function isAiAssistTask(value: unknown): value is AiAssistTask {
  return value === "summarize-note" || value === "summarize-song";
}

export function cleanAiAssistText(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim().slice(0, AI_ASSIST_MAX_CHARS) : "";
}

export function buildAiAssistMessages(
  task: AiAssistTask,
  title: string,
  text: string,
): Array<{ role: "system" | "user"; content: string }> {
  const name = title.trim().slice(0, 200) || "Untitled";
  if (task === "summarize-song") {
    return [
      {
        role: "system",
        content:
          "You help a church media team. Read the song lyrics and answer in plain English, no markdown. " +
          "First line: one sentence saying what the song is about. Then a line starting with 'Themes:' " +
          "listing 2 to 4 short themes. Then a line starting with 'Scriptures:' listing Bible references " +
          "the lyrics clearly echo, or 'None'. Do not quote the lyrics back.",
      },
      { role: "user", content: `Song: ${name}\n\nLyrics:\n${text}` },
    ];
  }
  return [
    {
      role: "system",
      content:
        "You help a church media team. Read the sermon note and answer in plain English, no markdown. " +
        "First a summary of 2 to 3 sentences. Then a line 'Key points:' followed by 3 to 5 lines that each " +
        "start with '- '. Then a line starting with 'Scriptures:' listing the Bible references in the note, or 'None'.",
    },
    { role: "user", content: `Note: ${name}\n\n${text}` },
  ];
}
