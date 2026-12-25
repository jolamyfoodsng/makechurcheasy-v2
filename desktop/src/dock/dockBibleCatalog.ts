/**
 * dockBibleCatalog.ts — Curated catalog, translation directive autocomplete & in-dock Bible downloader
 *
 * Provides:
 * 1. Instant detection and autocomplete suggestions when operator types `@`, `~`, `/`, or `//`
 * 2. In-dock Bible download for Basic & Growth users directly from the version dropdown
 * 3. Curated popular translations + live catalog search
 */

import { fuzzyMatchTranslations } from "./dockBibleFuzzySearch";
import { searchCatalog } from "../bible/bibleApi";
import { getInstalledTranslationsFast } from "../bible/bibleDb";
import {
  deriveBibleAbbr,
  installBibleFromCatalog,
  isCatalogBibleInstalled,
  resolveInstallAbbr,
  type InstalledBibleIdentity,
} from "../bible/bibleInstallService";
import type { CatalogBible, InstalledBible } from "../bible/types";
import { parseBibleSearch, type BibleSearchContext, type BibleSearchResult } from "./bibleSearchParser";
import type { BibleTranslationOption } from "./bibleTranslationAvailability";
import { getDockPlan, showUpgradeModal } from "./dockEntitlement";
import { checkEntitlementSync } from "../services/entitlementClient";

export interface CatalogBibleItem {
  id: string;
  abbr: string;
  name: string;
  language: string;
  filesize?: number;
  isInstalled?: boolean;
  isLocked?: boolean;
}

/**
 * Top popular and widely referenced translations in church production.
 * Verified with the remote Bible catalog service.
 */
export const POPULAR_CATALOG_BIBLES: readonly CatalogBibleItem[] = [
  { id: "837ae1f9-fc5c-8398-88f9-6a14476aff0f", abbr: "KJV", name: "King James Version", language: "English" },
  { id: "6a3d46ba-f05a-8a56-ced9-f71e3abd6683", abbr: "NKJV", name: "New King James Version", language: "English" },
  { id: "9a8968c4-3702-7bfd-4149-3c9a7ba63d82", abbr: "NIV", name: "New International Version", language: "English" },
  { id: "0a66cb3e-69be-8f5f-5a96-641b7699006d", abbr: "NLT", name: "New Living Translation", language: "English" },
  { id: "6fd21321-4bd1-f655-ccc0-475936d8fc99", abbr: "AMP", name: "Amplified Bible", language: "English" },
  { id: "c5726424-1cad-61e7-30c6-6f5deff11790", abbr: "AMPC", name: "Amplified Bible, Classic Edition", language: "English" },
  { id: "0d8d948b-2570-3998-66ad-4cef885b9b3c", abbr: "ESV", name: "English Standard Version", language: "English" },
  { id: "c3883ca5-ce63-a6c2-185c-e9fddb6e6257", abbr: "MSG", name: "The Message", language: "English" },
  // EnglishPassionTranslationBible.xml — the English Passion Bible, which is TPT.
  { id: "ca3edf8a-07ad-99e0-0b07-e2eb9456ee9a", abbr: "TPT", name: "The Passion Translation", language: "English" },
  { id: "2824e81a-64f2-5cb7-d095-da69082bb75d", abbr: "ASV", name: "American Standard Version", language: "English" },
  { id: "db71260d-d438-0a7d-d546-f7b07d45a98e", abbr: "ERV", name: "Easy-to-Read Version", language: "English" },
  { id: "6ab5c615-b06d-f295-f6a0-44b9c9deb3d4", abbr: "CSB", name: "Christian Standard Bible", language: "English" },
  { id: "863a3dc5-f659-be2e-1deb-4a4f44d58b6f", abbr: "NASB", name: "New American Standard Bible", language: "English" },
  { id: "cc0cdd75-a50d-e401-0151-e7c09642425f", abbr: "CEV", name: "Contemporary English Version", language: "English" },
  { id: "bee98648-8440-fdf2-fd78-d5d69e3ef4a7", abbr: "YOR", name: "Bibeli Mimo (Yoruba)", language: "Yoruba" },
  { id: "76191654-2322-c0a1-5529-ddb6ef301cf4", abbr: "LSG", name: "Louis Segond 1910 (French)", language: "French" },
  { id: "6ee1b3e9-3aba-9367-f149-963766d77a39", abbr: "RVR", name: "Reina-Valera 1960 (Spanish)", language: "Spanish" },
  { id: "c483ba2f-8560-4e66-b553-d112b5bf6a03", abbr: "HAU", name: "Littafi Mai Tsarki (Hausa)", language: "Hausa" },
  { id: "6210cc2f-9f69-7cd2-a172-815334c75f07", abbr: "IBO", name: "Baibul Nsọ (Igbo)", language: "Igbo" },
  { id: "3a2a22a4-2c92-210c-80c7-9bcc8dec8128", abbr: "TWI", name: "Twerɛ Kronkron (Twi)", language: "Twi" },
];

/** Extra names people type for a translation, matched without caring about case. */
export const TRANSLATION_SEARCH_ALIASES: Readonly<Record<string, readonly string[]>> = {
  TPT: ["Passion", "The Passion", "Passion Translation", "Passion Bible", "English Passion Bible", "English Passion Translation"],
};

function normalizeTranslationSearch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** True when the query matches the translation's abbreviation, name, language or an alias. */
export function matchesTranslationSearch(
  item: { abbr: string; name: string; language?: string | null },
  query: string,
): boolean {
  const needle = normalizeTranslationSearch(query);
  if (!needle) return true;
  const fields = [item.abbr, item.name, item.language ?? ""].map(normalizeTranslationSearch);
  if (fields.some((field) => field.includes(needle))) return true;
  const aliases = TRANSLATION_SEARCH_ALIASES[item.abbr.trim().toUpperCase()] ?? [];
  return aliases.some((alias) => {
    const normalized = normalizeTranslationSearch(alias);
    return normalized.includes(needle) || needle.includes(normalized);
  });
}

export interface ActiveTranslationDirectivePrompt {
  trigger: "@" | "~" | "/" | "//" | "||";
  partial: string;
  baseQuery: string;
  parsedBase: BibleSearchResult | null;
}

/**
 * Detects whether the query currently has an active translation directive trigger
 * (e.g. "jn 3:16 @", "jn3:16 ~m", "j3.16@amp", "ps23/kjv", "ps 23 // msg")
 */
export function detectActiveTranslationPrompt(
  rawQuery: string,
  options?: { context?: BibleSearchContext },
): ActiveTranslationDirectivePrompt | null {
  const trimmed = rawQuery.trimEnd();
  if (!trimmed) return null;

  // 1. Quick compare trigger: e.g. "jn 3:16 //" or "jn 3:16 // msg" or "ps 23 || "
  const compareMatch = trimmed.match(/^(.*?)(?:\/\/|\|\|)\s*([a-zA-Z0-9]*)$/);
  if (compareMatch) {
    const baseQuery = compareMatch[1].trim();
    const partial = (compareMatch[2] || "").trim().toUpperCase();
    const parsedBase = baseQuery ? (parseBibleSearch(baseQuery, options)[0] ?? null) : null;
    return {
      trigger: "//",
      partial,
      baseQuery,
      parsedBase,
    };
  }

  // 2. Hot-swap trigger (@, ~, /): e.g. "jn 3:16 @", "j3.16@amp", "ps23/kjv", "rom 8:28 ~nlt", "@amp"
  const directiveMatch = trimmed.match(/^(.*?)(?:(?<=[\s\d:.-])|^)([@~/])([a-zA-Z0-9]*)$/);
  if (directiveMatch) {
    const baseQuery = directiveMatch[1].trim();
    const trigger = directiveMatch[2] as "@" | "~" | "/";
    const partial = (directiveMatch[3] || "").trim().toUpperCase();
    const parsedBase = baseQuery ? (parseBibleSearch(baseQuery, options)[0] ?? null) : null;
    return {
      trigger,
      partial,
      baseQuery,
      parsedBase,
    };
  }

  return null;
}

export interface TranslationDirectiveSuggestion {
  kind: "translation-directive";
  label: string;
  fullTitle: string;
  abbr: string;
  name: string;
  language: string;
  isInstalled: boolean;
  isDownloadable: boolean;
  catalogId?: string;
  baseReference: BibleSearchResult | null;
  trigger: "@" | "~" | "/" | "//" | "||";
}

/**
 * Builds suggestions for the active translation prompt.
 * Installed translations appear first (ready to project instantly),
 * followed by downloadable catalog translations.
 */
export function getTranslationDirectiveSuggestions(
  prompt: ActiveTranslationDirectivePrompt,
  installed: readonly BibleTranslationOption[],
  limit = 8,
): TranslationDirectiveSuggestion[] {
  const partial = prompt.partial.trim().toUpperCase();
  const installedMap = new Map<string, BibleTranslationOption>();
  for (const opt of installed) {
    installedMap.set(opt.value.toUpperCase(), opt);
  }

  const results: TranslationDirectiveSuggestion[] = [];
  const seenAbbrs = new Set<string>();

  const baseLabel = prompt.parsedBase
    ? prompt.parsedBase.label
    : prompt.baseQuery
      ? prompt.baseQuery
      : "";

  const matchesPartial = (abbr: string, name: string) => {
    if (!partial) return true;
    if (abbr.startsWith(partial)) return true;
    if (partial.length >= 3 && name.toUpperCase().includes(partial)) return true;
    const words = name.toUpperCase().split(/[\s,.-]+/);
    if (words.some((w) => w.startsWith(partial))) return true;
    const aliases = TRANSLATION_SEARCH_ALIASES[abbr] ?? [];
    return aliases.some((alias) => alias.toUpperCase().split(/\s+/).some((w) => w.startsWith(partial)));
  };

  // 1. Installed translations matching partial
  for (const opt of installed) {
    const abbr = opt.value.toUpperCase();
    if (!matchesPartial(abbr, opt.label)) {
      continue;
    }
    seenAbbrs.add(abbr);

    const fullLabel = baseLabel
      ? `${baseLabel} ${prompt.trigger}${abbr.toLowerCase()}`
      : `${prompt.trigger}${abbr.toLowerCase()}`;

    results.push({
      kind: "translation-directive",
      label: fullLabel,
      fullTitle: `${abbr} — ${opt.label}`,
      abbr,
      name: opt.label,
      language: opt.language || "English",
      isInstalled: true,
      isDownloadable: false,
      baseReference: prompt.parsedBase,
      trigger: prompt.trigger,
    });
    if (results.length >= limit) return results;
  }

  // 2. Popular catalog translations matching partial (downloadable)
  for (const cat of POPULAR_CATALOG_BIBLES) {
    const abbr = cat.abbr.toUpperCase();
    if (seenAbbrs.has(abbr)) continue;
    if (!matchesPartial(abbr, cat.name)) {
      continue;
    }
    seenAbbrs.add(abbr);

    const fullLabel = baseLabel
      ? `${baseLabel} ${prompt.trigger}${abbr.toLowerCase()}`
      : `${prompt.trigger}${abbr.toLowerCase()}`;

    results.push({
      kind: "translation-directive",
      label: fullLabel,
      fullTitle: `${abbr} — ${cat.name}`,
      abbr,
      name: cat.name,
      language: cat.language,
      isInstalled: false,
      isDownloadable: true,
      catalogId: cat.id,
      baseReference: prompt.parsedBase,
      trigger: prompt.trigger,
    });
    if (results.length >= limit) return results;
  }

  return results;
}

/**
 * Searches and merges installed + catalog translations for the dock dropdown.
 */
export async function searchDockBibleCatalog(
  query: string,
  installed: readonly BibleTranslationOption[],
  plan = "free",
): Promise<{ installed: CatalogBibleItem[]; downloadable: CatalogBibleItem[] }> {
  const needle = query.trim().toLowerCase();
  const known: InstalledBibleIdentity[] = [];
  // A Bible can be saved under a different short name than the catalog uses (AMP saved as "AB").
  // The installer refuses it by catalog ID, so the list must hide it by ID too.
  try {
    known.push(...(await getInstalledTranslationsFast()));
  } catch {
    // The short-name check below still applies.
  }
  const knownAbbrs = new Set(known.map((entry) => entry.abbr.trim().toUpperCase()));
  for (const option of installed) {
    if (knownAbbrs.has(option.value.trim().toUpperCase())) continue;
    known.push({ id: "", abbr: option.value, name: option.label, language: option.language });
  }

  const { limit: bibleVersionLimit } = checkEntitlementSync("bibleVersions", plan);
  const isUnlimited = bibleVersionLimit === -1;
  const installedCount = installed.length;
  const hasExceededLimit = !isUnlimited && installedCount >= bibleVersionLimit;

  // 1. Filter installed
  const installedItems: CatalogBibleItem[] = installed
    .map((tr, index) => ({
      id: `installed-${tr.value}`,
      abbr: tr.value.toUpperCase(),
      name: tr.label,
      language: tr.language || "English",
      isInstalled: true,
      isLocked: hasExceededLimit && !isUnlimited && index >= bibleVersionLimit,
    }))
    ;
  const installedMatches = installedItems.filter((item) => matchesTranslationSearch(item, needle));
  const installedResult = installedMatches.length || !needle
    ? installedMatches
    : fuzzyMatchTranslations(installedItems, needle, TRANSLATION_SEARCH_ALIASES);

  // 2. Downloadable items from POPULAR_CATALOG_BIBLES
  const downloadableMap = new Map<string, CatalogBibleItem>();
  for (const cat of POPULAR_CATALOG_BIBLES) {
    if (isCatalogBibleInstalled(known, cat.id, cat.abbr, cat)) continue;
    if (matchesTranslationSearch(cat, needle)) {
      downloadableMap.set(cat.id, {
        ...cat,
        isInstalled: false,
        isLocked: false,
      });
    }
  }

  // 3. If operator searched with 2+ characters, also fetch live remote catalog
  if (needle.length >= 2) {
    try {
      const res = await searchCatalog({ query: needle, limit: 15 });
      for (const item of res.items) {
        const abbr = deriveBibleAbbr(item);
        if (downloadableMap.has(item.id) || isCatalogBibleInstalled(known, item.id, abbr, item)) continue;
        downloadableMap.set(item.id, {
          id: item.id,
          abbr: resolveInstallAbbr(item, known),
          name: item.name,
          language: item.language || "Unknown",
          filesize: item.filesize,
          isInstalled: false,
          isLocked: false,
        });
      }
    } catch {
      // Remote search error gracefully falls back to local catalog
    }
  }

  // Nothing matched as typed: offer the closest versions ("nkjvv", "nkvj" → NKJV).
  if (downloadableMap.size === 0 && installedResult.length === 0 && needle) {
    const notInstalled = POPULAR_CATALOG_BIBLES.filter((cat) => !isCatalogBibleInstalled(known, cat.id, cat.abbr, cat));
    for (const cat of fuzzyMatchTranslations(notInstalled, needle, TRANSLATION_SEARCH_ALIASES)) {
      downloadableMap.set(cat.id, { ...cat, isInstalled: false, isLocked: false });
    }
  }

  return {
    installed: installedResult,
    downloadable: Array.from(downloadableMap.values()),
  };
}

/**
 * Downloads and installs a Bible directly from the dock.
 * Enforces plan limits for free users while permitting Basic & Growth users.
 */
export async function downloadBibleInDock(
  bible: { id: string; abbr: string; name: string; language?: string; filesize?: number },
  currentInstalledCount: number,
  onProgress?: (progress: number, status: "downloading" | "parsing" | "done") => void,
): Promise<InstalledBible> {
  const plan = getDockPlan();
  const { limit: bibleVersionLimit } = checkEntitlementSync("bibleVersions", plan);
  const isUnlimited = bibleVersionLimit === -1;
  const isAllowed = isUnlimited || currentInstalledCount < bibleVersionLimit;

  if (!isAllowed) {
    showUpgradeModal(
      `You've reached your Bible version limit (${bibleVersionLimit}). Upgrade to Basic or Growth to download more versions.`,
    );
    throw new Error("Plan limit reached. Upgrade required.");
  }

  const catalogEntry: CatalogBible = {
    id: bible.id,
    name: bible.name,
    language: bible.language || "English",
    version: bible.abbr,
    filesize: bible.filesize || 0,
    country: "",
    filename: "",
    sha256: "",
  };

  const installed = await installBibleFromCatalog(catalogEntry, (state) => {
    onProgress?.(state.progress, state.status);
  });

  return installed;
}
