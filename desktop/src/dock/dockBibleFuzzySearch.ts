/**
 * Typo-tolerant search for Bible versions. "nkjvv", "nkjcc" or "nkvj" still find NKJV.
 * Exact matches stay first (see matchesTranslationSearch); this only fills in when the
 * words were mistyped, ordered from the closest match.
 */
import Fuse from "fuse.js";

interface Searchable {
  abbr: string;
  name: string;
  language?: string | null;
}

/** Shorter than this and almost anything is "close", so fuzzy search waits. */
export const FUZZY_MIN_QUERY_LENGTH = 3;
const FUZZY_THRESHOLD = 0.45;

/** A typo in a short abbreviation such as "nkvj" differs by letters in place, so also try it sorted. */
function lettersKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "").split("").sort().join("");
}

/** Items closest to the query first; nothing when the query is too short or nothing is close. */
export function fuzzyMatchTranslations<T extends Searchable>(
  items: readonly T[],
  query: string,
  aliasesByAbbr: Readonly<Record<string, readonly string[]>> = {},
): T[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < FUZZY_MIN_QUERY_LENGTH || items.length === 0) return [];

  const rows = items.map((item) => ({
    item,
    abbr: item.abbr.toLowerCase(),
    name: item.name.toLowerCase(),
    language: (item.language ?? "").toLowerCase(),
    aliases: (aliasesByAbbr[item.abbr.trim().toUpperCase()] ?? []).map((alias) => alias.toLowerCase()),
  }));
  const fuse = new Fuse(rows, {
    includeScore: true,
    ignoreLocation: true,
    threshold: FUZZY_THRESHOLD,
    minMatchCharLength: 2,
    keys: [
      { name: "abbr", weight: 3 },
      { name: "name", weight: 1 },
      { name: "aliases", weight: 1 },
      { name: "language", weight: 0.5 },
    ],
  });
  const found = new Map<T, number>();
  for (const hit of fuse.search(needle)) found.set(hit.item.item, hit.score ?? 1);

  // Two letters swapped ("nkvj" for "nkjv") are the same letters in another order.
  const key = lettersKey(needle);
  for (const row of rows) {
    if (row.abbr.length >= 3 && lettersKey(row.abbr) === key && !found.has(row.item)) found.set(row.item, 0.05);
  }
  return [...found.entries()].sort((a, b) => a[1] - b[1]).map(([item]) => item);
}
