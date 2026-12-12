/**
 * followSpeechContext.ts
 *
 * The text sent to the speech service as context while a song is sung (Follow singing), so what it
 * hears is spelled the way the song is written. It is a description plus the song's lyrics with
 * repeats taken out, kept under the service's limit. It only helps the transcript; the slide is
 * still chosen by the matching on this computer (songFollow.ts), which looks at every slide.
 */

import type { FollowSection } from "./songFollow";

/** The speech service accepts up to 1750 characters of context; stay a little under. */
export const SPEECH_CONTEXT_MAX_CHARS = 1700;

/** Said when no song is on: a plain description of the room, never lyrics. */
export const GENERIC_WORSHIP_CONTEXT = "Church worship service with Christian songs and sermons.";

function cleanLine(line: string): string {
  return line
    .replace(/[“”"‘’`()[\]{}<>*_~|\\/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function lineKey(line: string): string {
  return line.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, "").replace(/\s+/g, " ").trim();
}

/**
 * Context for the song being sung. Lyrics start at the slide on screen and run forward (then
 * from the top), each distinct line once, until the limit is reached. A short song is sent whole.
 */
export function buildSongSpeechContext(
  sections: FollowSection[],
  currentIdx: number,
  title = "",
  maxChars = SPEECH_CONTEXT_MAX_CHARS,
): string {
  const count = sections.length;
  if (count === 0) return "";

  const name = cleanLine(title).slice(0, 80);
  const intro = `${name ? `Christian worship song "${name}"` : "Christian worship song"} sung by a church congregation. Lyrics: `;
  let budget = maxChars - intro.length;
  if (budget < 100) return "";

  const start = currentIdx >= 0 && currentIdx < count ? Math.max(0, currentIdx - 1) : 0;
  const seen = new Set<string>();
  const kept: string[] = [];
  let used = 0;

  outer: for (let step = 0; step < count; step++) {
    const section = sections[(start + step) % count];
    for (const raw of section.text.split(/\r?\n/)) {
      const line = cleanLine(raw);
      const key = lineKey(line);
      if (!key || seen.has(key)) continue;
      const cost = line.length + 2;
      if (used + cost > budget) break outer;
      seen.add(key);
      kept.push(line);
      used += cost;
    }
  }

  if (kept.length === 0) return "";
  return intro + kept.join(". ") + ".";
}
