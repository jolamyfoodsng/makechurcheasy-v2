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
  "than that the their them then there they this to us was we were what when which who will with ye you your unto thee thou thy"
).split(" "));

const plainText = (value: string) => value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

/** Light stemming so "scatter" matches "scattered" and "toil" matches "toiled". */
const stem = (word: string) => {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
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
  const hasTypedPhrase = (m: TypedSearchVerse) =>
    typedPhrase.length > 0 && ` ${plainText(m.text)} `.includes(` ${typedPhrase} `);

  const contentWords = [...new Set(
    typedPhrase.split(" ").filter((w) => w.length > 1 && !FILLER_WORDS.has(w)).map(stem),
  )];
  const coverage = (m: TypedSearchVerse) => {
    if (contentWords.length === 0) return 0;
    const verseWords = new Set(plainText(m.text).split(" ").map(stem));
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
  // Strong word matches, best coverage first (a stable sort keeps the original order on ties).
  const strongBar = meaningConfident ? STRONG_COVERAGE_WHEN_CONFIDENT : STRONG_COVERAGE;
  const strong = take(
    all
      .map((m) => ({ m, c: coverage(m) }))
      .filter(({ m, c }) => c >= strongBar && !taken.has(verseKey(m)))
      .sort((a, b) => b.c - a.c)
      .map(({ m }) => m),
  );
  return [...exact, ...strong, ...take(meaningMatches), ...take(relevantWordMatches)];
}
