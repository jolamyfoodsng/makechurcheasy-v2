/**
 * themeBundle.ts — export a theme to a zip and import it again, pictures and all.
 *
 *   theme.json     the theme exactly as designed (layers, variants, colours, fonts)
 *   media/<path>   every picture or video from the uploads folder that the theme points at
 *
 * Import puts the files into this computer's uploads folder, rewrites every address and path in the
 * theme to match, and returns it as a NEW custom theme (new id), so importing never overwrites a
 * theme you already have. A plain .json theme (older exports, or a theme with no media) still imports.
 * Saving the imported theme, and the plan's theme limit, are the caller's job.
 */
import i18n from "../i18n";
import { englishOf } from "../i18n/englishOf";
import JSZip from "jszip";
import type { BibleTheme } from "../bible/types";
import {
  BUNDLE_MEDIA_DIR,
  MAX_BUNDLE_BYTES,
  collectUploadRefsIn,
  encodeRel,
  overlayBase,
  restoreMediaFiles,
  rewriteUploadRefs,
  saveBytes,
} from "../dock/dockSessionBundle";

export const THEME_BUNDLE_FILE = "theme.json";
const BUNDLE_KIND = "makechurcheazy-theme";
const BUNDLE_VERSION = 1;

interface ThemeEnvelope {
  kind: typeof BUNDLE_KIND;
  version: number;
  exportedAt: string;
  theme: BibleTheme;
}

export interface ThemeExportResult {
  cancelled: boolean;
  usedBrowserDownload: boolean;
  savedPath: string | null;
  mediaCount: number;
  missingMedia: string[];
  format: "zip" | "json";
}

export interface ThemeImportResult {
  theme: BibleTheme;
  warnings: string[];
}

function fileStem(name: string): string {
  return name.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "theme";
}

function newThemeId(): string {
  return `theme-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function envelope(theme: BibleTheme): ThemeEnvelope {
  // The copy on disk is the church's own: no account tag, no hidden flag.
  const { hidden: _hidden, ...rest } = theme as BibleTheme & { userId?: string };
  delete (rest as { userId?: string }).userId;
  return { kind: BUNDLE_KIND, version: BUNDLE_VERSION, exportedAt: new Date().toISOString(), theme: rest as BibleTheme };
}

export async function exportThemeBundle(theme: BibleTheme): Promise<ThemeExportResult> {
  const data = envelope(theme);
  const refs = collectUploadRefsIn(data);
  const zip = new JSZip();
  const missing: string[] = [];
  let bytes = 0;
  const base = overlayBase();
  for (const rel of refs) {
    try {
      const response = await fetch(`${base}/uploads/${encodeRel(rel)}`, { cache: "no-store" });
      if (!response.ok) {
        missing.push(rel);
        continue;
      }
      const blob = await response.blob();
      bytes += blob.size;
      if (bytes > MAX_BUNDLE_BYTES) throw new Error(i18n.t("ui.thePicturesAndVideosInThisTheme"));
      zip.file(`${BUNDLE_MEDIA_DIR}${rel}`, new Uint8Array(await blob.arrayBuffer()), { binary: true });
    } catch (error) {
      if (error instanceof Error && /4 GB/.test(englishOf(error.message))) throw error;
      missing.push(rel);
    }
  }
  const mediaCount = refs.length - missing.length;
  const json = JSON.stringify(data, null, 2);
  const stem = fileStem(theme.name);

  if (mediaCount === 0) {
    const saved = await saveBytes(`${stem}.theme.json`, new Blob([json], { type: "application/json" }), "application/json", "Theme", "json");
    return {
      cancelled: saved.status === "cancelled",
      usedBrowserDownload: saved.status === "download",
      savedPath: saved.status === "saved" ? saved.path : null,
      mediaCount: 0,
      missingMedia: missing,
      format: "json",
    };
  }

  zip.file(THEME_BUNDLE_FILE, json);
  const blob = new Blob([await zip.generateAsync({ type: "uint8array", compression: "STORE" })], { type: "application/zip" });
  const saved = await saveBytes(`${stem}.theme.zip`, blob, "application/zip", "Theme", "zip");
  return {
    cancelled: saved.status === "cancelled",
    usedBrowserDownload: saved.status === "download",
    savedPath: saved.status === "saved" ? saved.path : null,
    mediaCount,
    missingMedia: missing,
    format: "zip",
  };
}

/** The theme inside a parsed JSON value: the new envelope, or a bare theme from an older export. */
export function themeFromJson(raw: unknown): BibleTheme {
  const value = raw as Partial<ThemeEnvelope> & Partial<BibleTheme>;
  const candidate = value && value.kind === BUNDLE_KIND && value.theme ? value.theme : (value as Partial<BibleTheme>);
  if (!candidate || typeof candidate !== "object" || !candidate.settings || typeof candidate.settings !== "object") {
    throw new Error(i18n.t("ui.thisFileIsNotAMakechurcheazyTheme"));
  }
  return candidate as BibleTheme;
}

/** Make the imported theme a new custom theme of this church. */
function asNewCustomTheme(theme: BibleTheme): BibleTheme {
  const now = new Date().toISOString();
  const copy = { ...theme } as BibleTheme & { userId?: string };
  delete copy.userId;
  return {
    ...copy,
    id: newThemeId(),
    name: (theme.name || i18n.t("ui.importedTheme")).trim() || i18n.t("ui.importedTheme"),
    source: "custom",
    hidden: false,
    createdAt: now,
    updatedAt: now,
  };
}

export async function importThemeFile(file: File): Promise<ThemeImportResult> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  const warnings: string[] = [];

  if (!isZip) {
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      throw new Error(i18n.t("ui.thisFileIsNotAMakechurcheazyTheme"));
    }
    return { theme: asNewCustomTheme(themeFromJson(raw)), warnings };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error(i18n.t("ui.thisZipFileCouldNotBeOpened"));
  }
  const entry = zip.file(THEME_BUNDLE_FILE);
  if (!entry) throw new Error("This zip is not a MakeChurchEazy theme (theme.json is missing).");

  let theme = themeFromJson(JSON.parse(await entry.async("string")));
  const media = await restoreMediaFiles(zip, warnings);
  if (media.uploadsDir) theme = rewriteUploadRefs(theme, media.renamed, media.uploadsDir);
  return { theme: asNewCustomTheme(theme), warnings };
}
