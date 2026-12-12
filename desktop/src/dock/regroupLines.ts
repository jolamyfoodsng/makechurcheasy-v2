/**
 * regroupLines.ts
 *
 * Re-spaces lyrics so every `linesPerSlide` lines form one block, with a blank line between blocks.
 * It is what the "Lines per slide" choice does to the text in the slide editor, so the box shows
 * where each slide will start. Words are never changed, only the blank lines between them.
 */

/** A line that is only a section tag: [Verse 1], <Chorus>, "Verse 1:" or "[heading: Name]". */
export function isSectionTagLine(line: string): boolean {
  const trimmed = line.trim();
  return /^[[<][^\]>]+[\]>]$/.test(trimmed)
    || /^(?:verse|chorus|bridge|pre-?chorus|tag|intro|outro|refrain|stanza)\s*\d*\s*:$/i.test(trimmed);
}

export function regroupLines(text: string, linesPerSlide: number): string {
  const size = Math.max(1, Math.floor(linesPerSlide) || 1);
  const blocks: string[][] = [];
  let current: string[] = [];
  let count = 0;
  let pendingTags: string[] = [];

  const flush = () => {
    if (current.length > 0) blocks.push(current);
    current = [];
    count = 0;
  };

  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) continue;
    if (isSectionTagLine(line)) {
      // A tag starts a new block and stays with the lyrics that follow it.
      flush();
      pendingTags.push(line);
      continue;
    }
    if (pendingTags.length > 0) {
      current.push(...pendingTags);
      pendingTags = [];
    }
    current.push(line);
    count += 1;
    if (count >= size) flush();
  }
  if (pendingTags.length > 0) current.push(...pendingTags);
  flush();

  return blocks.map((block) => block.join("\n")).join("\n\n");
}
