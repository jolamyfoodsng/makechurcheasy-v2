import { downloadAndParseBible } from "./bibleApi";
import type { CatalogBible, InstalledBible } from "./types";
import {
  getInstalledTranslations,
  saveInstalledTranslation,
} from "./bibleDb";
import { assertCompleteBibleData } from "./bibleValidation";

export interface BibleDownloadProgress {
  catalogId: string;
  abbr: string;
  progress: number;
  status: "downloading" | "parsing" | "done";
}

export function normalizeBibleAbbr(abbr: string): string {
  return abbr.trim().toUpperCase();
}

export function deriveBibleAbbr(bible: Pick<CatalogBible, "name" | "version">): string {
  const version = normalizeBibleAbbr(bible.version ?? "");
  if (version && version.length <= 8 && /^[A-Z]/.test(version)) return version;
  return normalizeBibleAbbr((bible.name ?? "Unknown")
    .split(/\s+/)
    .map((word) => word?.[0] ?? "")
    .join("")
    .slice(0, 6));
}

export type InstalledBibleIdentity = Pick<InstalledBible, "id" | "abbr"> &
  Partial<Pick<InstalledBible, "name" | "language">>;

type BibleIdentity = { name?: string | null; language?: string | null };

/**
 * Many catalog rows have no version code, so their short name is only initials:
 * "Akuapem Bible" and "Asante Bible" are both "AB". Same short name is not the same
 * Bible when the languages differ, or when both are plain "<Edition> Bible" rows with
 * different names.
 */
function isDifferentBible(entry: BibleIdentity, bible?: BibleIdentity): boolean {
  const clean = (value?: string | null) => (value ?? "").trim().toLowerCase();
  const [entryName, name] = [clean(entry.name), clean(bible?.name)];
  const [entryLanguage, language] = [clean(entry.language), clean(bible?.language)];
  if (entryLanguage && language && entryLanguage !== language) return true;
  const isPlain = (value: string) => /\bbible$/.test(value);
  return isPlain(entryName) && isPlain(name) && entryName !== name;
}

export function isCatalogBibleInstalled(
  installed: readonly InstalledBibleIdentity[],
  catalogId: string,
  abbr: string,
  bible?: BibleIdentity,
): boolean {
  const normalizedAbbr = normalizeBibleAbbr(abbr);
  return installed.some(
    (entry) =>
      entry.id === catalogId ||
      (normalizeBibleAbbr(entry.abbr) === normalizedAbbr && !isDifferentBible(entry, bible)),
  );
}

/**
 * Short name to save a Bible under. Installed Bibles are stored by short name, so a
 * second Bible with a taken one gets its own ("AB" → "ASANTE") instead of replacing it.
 */
export function resolveInstallAbbr(
  bible: Pick<CatalogBible, "name" | "language" | "version">,
  installed: readonly InstalledBibleIdentity[],
): string {
  const taken = new Set(installed.map((entry) => normalizeBibleAbbr(entry.abbr)));
  const base = deriveBibleAbbr(bible);
  if (!taken.has(base)) return base;

  const letters = (value: string) => value.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const edition = letters((bible.name ?? "").replace(/\bbible\b/gi, "")).slice(0, 8);
  const language = letters(bible.language ?? "").slice(0, 3);
  for (const candidate of [edition, `${language}${base}`]) {
    if (/^[A-Z]/.test(candidate) && !taken.has(candidate)) return candidate;
  }
  let suffix = 2;
  while (taken.has(`${base}${suffix}`)) suffix++;
  return `${base}${suffix}`;
}

export function formatBibleFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function installBibleFromCatalog(
  bible: CatalogBible,
  onProgress?: (state: BibleDownloadProgress) => void,
): Promise<InstalledBible> {
  const installed = await getInstalledTranslations();
  const catalogAbbr = deriveBibleAbbr(bible);
  if (isCatalogBibleInstalled(installed, bible.id, catalogAbbr, bible)) {
    throw new Error(`${catalogAbbr} is already installed.`);
  }
  const normalizedAbbr = resolveInstallAbbr(bible, installed);

  onProgress?.({
    catalogId: bible.id,
    abbr: normalizedAbbr,
    progress: 0,
    status: "downloading",
  });

  const data = await downloadAndParseBible(bible.id, (progress) => {
    onProgress?.({
      catalogId: bible.id,
      abbr: normalizedAbbr,
      progress,
      status: "downloading",
    });
  });

  assertCompleteBibleData(data, normalizedAbbr);

  onProgress?.({
    catalogId: bible.id,
    abbr: normalizedAbbr,
    progress: 1,
    status: "parsing",
  });

  const record: InstalledBible = {
    id: bible.id,
    abbr: normalizedAbbr,
    name: bible.name,
    language: bible.language,
    data,
    downloadedAt: new Date().toISOString(),
    filesize: bible.filesize,
  };

  await saveInstalledTranslation(record);

  onProgress?.({
    catalogId: bible.id,
    abbr: normalizedAbbr,
    progress: 1,
    status: "done",
  });

  return record;
}
