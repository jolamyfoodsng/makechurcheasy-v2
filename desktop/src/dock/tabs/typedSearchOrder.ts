/**
 * typedSearchOrder.ts — the order of the Bible tab's typed-search results (word matches and
 * verses found by meaning). Kept apart from the component so it can be tested on its own.
 */

export interface TypedSearchVerse {
  book: string;
  chapter: number;
  verse: number;
  text: string;
}

const verseKey = (m: TypedSearchVerse) => `${m.book} ${m.chapter}:${m.verse}`;

const FILLER_WORDS = new Set((
  "a an and are as at be but by for from had has have he her him his i if in is it its me my not of on or our she so " +
  "than that the their them then there they this to us was we were what when which who will with ye you your unto thee thou thy " +
  "without about into just also very do does did can could would"
).split(" "));

const plainText = (value: string) => value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

/** Light stemming so "scatter" matches "scattered" and "toil" matches "toiled". */
const stem = (word: string) => {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  // King James endings: "addeth", "maketh", "doest".
  if (word.length > 5 && word.endsWith("eth")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  if (word.length > 4 && word.endsWith("e")) return word.slice(0, -1);
  return word;
};

/** A verse with at least this share of the typed content words counts as a strong word match. */
const STRONG_COVERAGE = 0.6;
/** The bar is higher when the meaning search is sure, but a near-complete word match still wins. */
const STRONG_COVERAGE_WHEN_CONFIDENT = 0.75;

/**
 * Order: verses that contain the typed words in a row, then (a higher bar when the meaning
 * search is very sure) verses that contain most of the typed words, then verses found by meaning, then the
 * other word matches. Each verse appears once.
 *
 * Among verses that hold the same share of the typed content words, the one that also shares more of the
 * typed word pairs ("the will", "will of", "of God") comes first, because that is the verse that reads like
 * what was typed. A verse with the same words scattered far apart ranks below it.
 */
export function orderTypedSearchMatches<K extends TypedSearchVerse, M extends TypedSearchVerse>(
  query: string,
  keywordMatches: readonly K[],
  meaningMatches: readonly M[],
  meaningConfident = false,
): Array<K | M> {
  const meaningKeys = new Set(meaningMatches.map(verseKey));
  const wordMatches = meaningKeys.size > 0
    ? keywordMatches.filter((m) => !meaningKeys.has(verseKey(m)))
    : keywordMatches;

  const typedPhrase = plainText(query);
  // Each verse is cleaned once; the checks below all read the same text.
  const plainByVerse = new Map<TypedSearchVerse, string>();
  const verseText = (m: TypedSearchVerse) => {
    let value = plainByVerse.get(m);
    if (value === undefined) {
      value = plainText(m.text);
      plainByVerse.set(m, value);
    }
    return value;
  };
  const hasTypedPhrase = (m: TypedSearchVerse) =>
    typedPhrase.length > 0 && ` ${verseText(m)} `.includes(` ${typedPhrase} `);

  // Neighbouring typed words, filler included: "served the will of god" -> "served the", "the will", "will of", "of god".
  const typedWords = typedPhrase.split(" ").filter(Boolean);
  const typedPairs = typedWords.slice(0, -1).map((word, i) => `${word} ${typedWords[i + 1]}`);
  const pairMatches = (m: TypedSearchVerse) => {
    if (typedPairs.length === 0) return 0;
    const padded = ` ${verseText(m)} `;
    return typedPairs.filter((pair) => padded.includes(` ${pair} `)).length;
  };

  const contentWords = [...new Set(
    typedPhrase.split(" ").filter((w) => w.length > 1 && !FILLER_WORDS.has(w)).map(stem),
  )];
  const coverage = (m: TypedSearchVerse) => {
    if (contentWords.length === 0) return 0;
    const verseWords = new Set(verseText(m).split(" ").map(stem));
    return contentWords.filter((w) => verseWords.has(w)).length / contentWords.length;
  };

  // When the meaning search is sure, a word match must share at least half of the typed content
  // words (not "and", "not", "the"...) to stay in the list.
  const isRelevantWordMatch = (m: TypedSearchVerse) => {
    if (!meaningConfident || meaningMatches.length === 0 || contentWords.length === 0) return true;
    return coverage(m) >= 0.5;
  };
  const relevantWordMatches = wordMatches.filter(isRelevantWordMatch);

  const taken = new Set<string>();
  const take = <T extends TypedSearchVerse>(list: readonly T[]): T[] =>
    list.filter((m) => {
      const key = verseKey(m);
      if (taken.has(key)) return false;
      taken.add(key);
      return true;
    });

  const all: Array<K | M> = [...relevantWordMatches, ...meaningMatches];
  const exact = take(all.filter(hasTypedPhrase));
  // Strong word matches: best coverage first, then the most shared word pairs. A stable sort keeps the
  // original order when both are equal.
  const strongBar = meaningConfident ? STRONG_COVERAGE_WHEN_CONFIDENT : STRONG_COVERAGE;
  const strong = take(
    all
      .map((m) => ({ m, c: coverage(m), pairs: pairMatches(m) }))
      .filter(({ m, c }) => c >= strongBar && !taken.has(verseKey(m)))
      .sort((a, b) => b.c - a.c || b.pairs - a.pairs)
      .map(({ m }) => m),
  );
  return [...exact, ...strong, ...take(meaningMatches), ...take(relevantWordMatches)];
}
