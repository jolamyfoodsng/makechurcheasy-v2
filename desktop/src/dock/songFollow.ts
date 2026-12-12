/**
 * Follow singing: matches the line the speech engine just heard against the lyric lines of the
 * song on screen and says which slide the singers are on. Pure functions, so it can be tested
 * without a mic.
 *
 * Every heard line stands on its own: it is never joined with earlier lines. Two ways to match:
 *  1. Line match: the heard words fit one lyric line in order, allowing small spelling slips.
 *  2. Keyword match (like the Bible search): most of the heard words are found in one slide, in any
 *     order, and rarer words count for more. This puts the right lyrics up even when the engine
 *     mishears a line or the singers repeat words.
 * When two slides fit equally well (a repeated chorus) it stays put. The operator's own Prev / Next
 * always work. `currentIdx` is -1 when nothing is on screen yet: a clear match then puts a slide up.
 */

export interface FollowSection {
  label?: string;
  text: string;
}

export interface FollowOptions {
  /** A slide not to move to (the one just left), so its last words can't pull us back. */
  avoidIdx?: number;
}

export interface FollowDecision {
  /** The slide to be on. Equal to `currentIdx` when the answer is "stay". */
  idx: number;
  /** 0..1 how well the heard words fit the matched lyric line. */
  score: number;
  move: boolean;
  /** True when one lyric line clearly matched what was heard. */
  confident: boolean;
  /** True when we moved early, as the singers reached the last line, not after the next slide began. */
  ahead?: boolean;
}

/** Only the newest words of the heard line are used. */
export const FOLLOW_WINDOW_WORDS = 8;
/** Fewer heard words than this is too little to decide anything. */
export const FOLLOW_MIN_WORDS = 3;
/** Share of the heard words that must fit the lyric line, in order. */
export const FOLLOW_MIN_FIT = 0.8;
/** Share of the last line that must be sung before the next slide shows (slide of several lines). */
export const FOLLOW_AHEAD_LAST_LINE = 0.3;
/** Same, for a slide of one line. */
export const FOLLOW_AHEAD_SINGLE_LINE = 0.6;

export function followWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9'\s]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^'+|'+$/g, ""))
    .filter((word) => word.length > 0);
}

function editDistanceWithin(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      row.push(value);
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return false;
    prev = row;
  }
  return prev[b.length] <= max;
}

/** The same word, allowing a slip: words under 4 letters must be exact, longer ones may differ a little. */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  if (Math.min(a.length, b.length) < 4) return false;
  return editDistanceWithin(a, b, longest >= 8 ? 2 : 1);
}

/** How many words of `heard` appear in `line`, in the same order (longest common subsequence). */
function orderedFit(heard: ReadonlyArray<string>, line: ReadonlyArray<string>): number {
  const rows = heard.length;
  const cols = line.length;
  let prev = new Array<number>(cols + 1).fill(0);
  for (let i = 1; i <= rows; i++) {
    const row = new Array<number>(cols + 1).fill(0);
    for (let j = 1; j <= cols; j++) {
      row[j] = sameWord(heard[i - 1], line[j - 1])
        ? prev[j - 1] + 1
        : Math.max(prev[j], row[j - 1]);
    }
    prev = row;
  }
  return prev[cols];
}

interface LyricLine {
  section: number;
  last: boolean;
  words: string[];
}

function lyricLines(sections: ReadonlyArray<FollowSection>): LyricLine[] {
  const out: LyricLine[] = [];
  sections.forEach((section, index) => {
    const lines = section.text.split("\n").map((line) => followWords(line)).filter((words) => words.length > 0);
    lines.forEach((words, i) => out.push({ section: index, last: i === lines.length - 1, words }));
  });
  return out;
}

/** Keyword match: at least this many heard words must be found in the slide... */
export const FOLLOW_KEYWORD_MIN_MATCH = 3;
/** ...and at least this share of all the heard words. */
export const FOLLOW_KEYWORD_MIN_SHARE = 0.75;
/** With only 3 words found they must be rare enough (each word counts 1 / slides that have it). */
export const FOLLOW_KEYWORD_MIN_RARITY = 0.6;
/** From this many words found, rarity no longer matters. */
export const FOLLOW_KEYWORD_STRONG_MATCH = 4;
/** When slides tie, only one within this many slides ahead of the current one is picked. */
export const FOLLOW_KEYWORD_NEAR_SLIDES = 3;

function decideByKeywords(
  sections: ReadonlyArray<FollowSection>,
  currentIdx: number,
  heardWords: ReadonlyArray<string>,
  options: FollowOptions,
): FollowDecision | null {
  const heard = [...new Set(heardWords)];
  if (heard.length < FOLLOW_KEYWORD_MIN_MATCH) return null;
  const slideWords = sections.map((section) => followWords(section.text));
  const has = (words: string[], word: string) => words.some((other) => sameWord(word, other));
  const slidesWith = new Map<string, number>();
  for (const word of heard) slidesWith.set(word, slideWords.filter((words) => has(words, word)).length);

  const scored = slideWords.map((words, index) => {
    const found = heard.filter((word) => has(words, word));
    const rarity = found.reduce((sum, word) => sum + 1 / Math.max(1, slidesWith.get(word) ?? 1), 0);
    return { index, count: found.length, rarity };
  }).filter((slide) => (
    slide.count >= FOLLOW_KEYWORD_MIN_MATCH
    && slide.count / heard.length >= FOLLOW_KEYWORD_MIN_SHARE
    && (slide.count >= FOLLOW_KEYWORD_STRONG_MATCH || slide.rarity >= FOLLOW_KEYWORD_MIN_RARITY)
  ));
  if (scored.length === 0) return null;

  scored.sort((a, b) => b.count - a.count || b.rarity - a.rarity);
  const top = scored.filter((slide) => slide.count === scored[0].count && Math.abs(slide.rarity - scored[0].rarity) < 1e-6);
  const share = scored[0].count / heard.length;
  const stay = (confident: boolean): FollowDecision => ({ idx: currentIdx, score: share, move: false, confident });
  const move = (idx: number): FollowDecision => (
    idx === currentIdx || idx === options.avoidIdx ? stay(idx === currentIdx) : { idx, score: share, move: true, confident: true }
  );

  if (top.length === 1) return move(top[0].index);
  // Tied: the slide on screen wins; otherwise only an early, different slide just ahead is picked.
  if (top.some((slide) => slide.index === currentIdx)) return stay(true);
  const texts = new Set(top.map((slide) => slideWords[slide.index].join(" ")));
  if (texts.size === 1 || currentIdx < 0) return stay(false);
  const ahead = top
    .filter((slide) => slide.index > currentIdx && slide.index - currentIdx <= FOLLOW_KEYWORD_NEAR_SLIDES)
    .sort((a, b) => a.index - b.index)[0];
  return ahead ? move(ahead.index) : stay(false);
}

/**
 * Decides which slide the singers are on, from the newest heard line only: first by lyric line,
 * then by keywords. Stays put when there is too little heard, when the words could be in two
 * different slides, or when they only fit the slide already on screen.
 */
export function decideFollow(
  sections: ReadonlyArray<FollowSection>,
  currentIdx: number,
  heard: ReadonlyArray<string>,
  options: FollowOptions = {},
): FollowDecision {
  const byLine = decideByLine(sections, currentIdx, heard, options);
  if (byLine.move || byLine.confident) return byLine;
  const words = heard.slice(-FOLLOW_WINDOW_WORDS);
  const byKeywords = decideByKeywords(sections, currentIdx, words, options);
  return byKeywords ?? byLine;
}

function decideByLine(
  sections: ReadonlyArray<FollowSection>,
  currentIdx: number,
  heard: ReadonlyArray<string>,
  options: FollowOptions = {},
): FollowDecision {
  const stay = (score = 0, confident = false): FollowDecision => ({ idx: currentIdx, score, move: false, confident });
  if (sections.length === 0 || currentIdx < -1 || currentIdx >= sections.length) return stay();
  const words = heard.slice(-FOLLOW_WINDOW_WORDS);
  if (words.length < FOLLOW_MIN_WORDS) return stay();

  const lines = lyricLines(sections);
  const matches: Array<{ line: LyricLine; fit: number; progress: number }> = [];
  for (const line of lines) {
    const need = Math.min(FOLLOW_MIN_WORDS, line.words.length);
    // Only the tail of what was heard counts, so a long sung phrase still matches its last line.
    const tail = words.slice(-(line.words.length + 2));
    const common = orderedFit(tail, line.words);
    if (common < need) continue;
    const fit = common / tail.length;
    if (fit < FOLLOW_MIN_FIT) continue;
    matches.push({ line, fit, progress: common / line.words.length });
  }
  if (matches.length === 0) return stay();

  const bestFit = Math.max(...matches.map((m) => m.fit));
  const best = matches.filter((m) => bestFit - m.fit < 0.05);
  const sectionsHit = new Set(best.map((m) => m.line.section));
  const confident = true;

  // The line is in the slide already on screen: the only question is whether to show the next one early.
  if (sectionsHit.has(currentIdx)) {
    const inCurrent = best.filter((m) => m.line.section === currentIdx);
    const lastLine = inCurrent.find((m) => m.line.last);
    if (!lastLine) return stay(bestFit, confident);
    const lineCount = lines.filter((l) => l.section === currentIdx).length;
    const needed = lineCount > 1 ? FOLLOW_AHEAD_LAST_LINE : FOLLOW_AHEAD_SINGLE_LINE;
    if (lastLine.progress < needed) return stay(bestFit, confident);
    const currentText = followWords(sections[currentIdx].text).join(" ");
    for (let i = currentIdx + 1; i < sections.length; i++) {
      const text = followWords(sections[i].text).join(" ");
      if (text.length === 0) continue; // hidden slide
      if (text === currentText || i === options.avoidIdx) return stay(bestFit, confident);
      return { idx: i, score: bestFit, move: true, confident, ahead: true };
    }
    return stay(bestFit, confident);
  }

  // The line is in a different slide. Never guess between two slides that both have it.
  if (sectionsHit.size !== 1) return stay(bestFit);
  const target = [...sectionsHit][0];
  if (target === options.avoidIdx) return stay(bestFit);
  return { idx: target, score: bestFit, move: true, confident };
}
