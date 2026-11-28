import type { CatalogBible, RawBibleData } from "./types";

/**
 * Catalog rows that are never offered for download.
 *
 * These are raw or retired source files, not a size gate: partial translations
 * (TPT has no Exodus–Deuteronomy, Samuel–Esther, Job or Ecclesiastes yet) install
 * and display like any other Bible.
 */
const KNOWN_INCOMPLETE_CATALOG_IDS = new Set([
  "ebf729fc-7bb8-a069-06cd-d37f77f7430a", // Igbo1988Bible.xml, shows as 1B and only contains a partial corpus.
  "0a5f01d6-4856-f192-44bd-3a665f8e3d39", // EnglishPassionBible.xml, raw source of the current TPT.
  "b6a75cb9-e04f-de09-da37-d47abc295f66", // EnglishTPTBible.xml, retired TPT (31 books, footnote markers).
]);

const KNOWN_INCOMPLETE_FILENAMES = new Set([
  "igbo1988bible.xml",
  "englishpassionbible.xml",
  "englishtptbible.xml",
]);

/**
 * Catalog ids of Bible copies that a newer catalog entry replaced. An installed copy
 * with one of these ids is dropped so the Dock offers the current one instead.
 */
export const SUPERSEDED_BIBLE_CATALOG_IDS: ReadonlyMap<string, string> = new Map([
  ["b6a75cb9-e04f-de09-da37-d47abc295f66", "TPT"],
]);

export function isSupersededInstalledBible(bible: { id?: string | null } | null | undefined): boolean {
  return Boolean(bible?.id && SUPERSEDED_BIBLE_CATALOG_IDS.has(bible.id));
}

export interface BibleDataStats {
  books: number;
  chapters: number;
  verses: number;
}

export function getBibleDataStats(data: RawBibleData | null | undefined): BibleDataStats {
  let books = 0;
  let chapters = 0;
  let verses = 0;

  if (!data || typeof data !== "object") return { books, chapters, verses };

  for (const chapterMap of Object.values(data)) {
    if (!chapterMap || typeof chapterMap !== "object") continue;
    let bookHasVerse = false;

    for (const verseMap of Object.values(chapterMap)) {
      if (!verseMap || typeof verseMap !== "object") continue;
      let chapterHasVerse = false;

      for (const text of Object.values(verseMap)) {
        if (typeof text === "string" && text.trim()) {
          verses++;
          chapterHasVerse = true;
          bookHasVerse = true;
        }
      }

      if (chapterHasVerse) chapters++;
    }

    if (bookHasVerse) books++;
  }

  return { books, chapters, verses };
}

/** A Bible is usable when it has any verse text; partial translations are allowed. */
export function isCompleteBibleData(data: RawBibleData | null | undefined): boolean {
  return getBibleDataStats(data).verses > 0;
}

export function formatBibleDataStats(stats: BibleDataStats): string {
  return `${stats.books} books, ${stats.verses.toLocaleString()} verses`;
}

export function assertCompleteBibleData(data: RawBibleData, label = "This Bible"): void {
  if (isCompleteBibleData(data)) return;
  throw new Error(`${label} has no verse text, so it was not installed.`);
}

export function isKnownIncompleteCatalogBible(bible: Pick<CatalogBible, "id" | "filename">): boolean {
  const filename = (bible.filename || "").trim().toLowerCase();
  return KNOWN_INCOMPLETE_CATALOG_IDS.has(bible.id) || KNOWN_INCOMPLETE_FILENAMES.has(filename);
}

export function filterDownloadableCatalogBibles(items: CatalogBible[]): CatalogBible[] {
  return items.filter((item) => !isKnownIncompleteCatalogBible(item));
}
