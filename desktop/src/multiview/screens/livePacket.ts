/** livePacket.ts — turns what the Dock sends to OBS pages into the words of a Multi-View screen's fields. */

import type { FieldId, FieldSource } from "./screenModel";

export type LiveWords = Partial<Record<FieldId, string>>;

interface Slide { text?: unknown; reference?: unknown; songTitle?: unknown; sectionLabel?: unknown }

const clean = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const SCRIPTURE_LINE = /^[\s(\[—–-]*((?:[1-3]\s?|I{1,3}\s)?\p{L}[\p{L} .]{1,30}\s\d{1,3}:\d{1,3}(?:\s?[-–,]\s?\d{1,3})*)[\s)\].]*$/u;

/** A note or prayer that ends with a Scripture reference on its own line has a footer. */
export function noteFooter(text: string): string {
  const lines = text.trim().split("\n");
  return lines.length > 1 ? SCRIPTURE_LINE.exec(lines[lines.length - 1])?.[1] ?? "" : "";
}
/** The note without that line, for a screen that shows the footer in its own place. */
export const withoutFooter = (text: string) => (noteFooter(text) ? text.trim().split("\n").slice(0, -1).join("\n").trim() : text);

/** The words for one channel, {} when it was cleared, or null when the message is not about words. */
export function packetWords(source: FieldSource, data: Record<string, unknown>): LiveWords | null {
  if (data.blanked === true) return {};
  const slide = data.slide as Slide | null | undefined;
  if (data.live !== true || !slide || typeof slide !== "object") return null;
  const text = clean(slide.text);
  const reference = clean(slide.reference);

  if (source === "bible") {
    const match = /^(.*?)\s*\(([^()]+)\)$/.exec(reference);
    return {
      "bible-text": text,
      "bible-reference": match ? match[1] : reference,
      "bible-reference-version": reference,
      "bible-version": match ? match[2] : "",
    };
  }

  // Messages from before titles were sent on their own only have "Title · Section".
  const [first = "", second = ""] = reference.split(" · ");
  const title = slide.songTitle === undefined ? first : clean(slide.songTitle);
  const section = slide.sectionLabel === undefined ? second : clean(slide.sectionLabel);
  if (source === "worship") return { "worship-lyrics": text, "worship-title": title, "worship-section": section };
  // "Slide 2" says nothing to a congregation; a real heading does.
  const numbered = /^(slide|note|section|point|page)?\s*\d*$/i.test(section);
  return { "notes-text": text, "notes-heading": numbered ? title : section, "notes-footer": noteFooter(text) };
}
