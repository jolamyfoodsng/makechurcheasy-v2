/**
 * Helpers for the theme background Upload tab: which dropped files fit the chosen
 * kind (picture or video), file sizes in words, and the rows of the Uploads list.
 */

import i18n from "../../../i18n";


export type UploadKind = "image" | "video";

export type UploadRowStatus = "adding" | "added" | "failed";

export interface UploadRow {
  key: string;
  name: string;
  size?: number;
  status: UploadRowStatus;
  /** Why it was not added (failed rows). */
  note?: string;
  /** The Media Library item it became (added rows). */
  mediaId?: string;
}

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "avif", "heic", "heif", "tif", "tiff"];
const VIDEO_EXTENSIONS = ["mp4", "mov", "m4v", "webm", "mkv", "avi", "wmv", "mpg", "mpeg", "ogv"];

export function fileMatchesKind(file: { name: string; type?: string }, kind: UploadKind): boolean {
  const mime = (file.type ?? "").toLowerCase();
  if (mime) return mime.startsWith(kind === "video" ? "video/" : "image/");
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return (kind === "video" ? VIDEO_EXTENSIONS : IMAGE_EXTENSIONS).includes(ext);
}

/** Splits dropped files into the ones that fit (pictures or videos) and the rest. */
export function splitFilesByKind<T extends { name: string; type?: string }>(files: readonly T[], kind: UploadKind): { accepted: T[]; rejected: T[] } {
  const accepted: T[] = [];
  const rejected: T[] = [];
  for (const file of files) (fileMatchesKind(file, kind) ? accepted : rejected).push(file);
  return { accepted, rejected };
}

export function formatFileSize(bytes: number | undefined): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

/** Plain words for a kind, for messages: "picture" / "pictures". */
export function kindNoun(kind: UploadKind, plural = false): string {
  if (kind === "video") return plural ? i18n.t("ui.nounVideos") : i18n.t("ui.nounVideo");
  return plural ? i18n.t("ui.nounPictures") : i18n.t("ui.nounPicture");
}

/**
 * Caps a batch at the plan's remaining room. Importing is free, but the plan's limits
 * still apply; `room` is Infinity for unlimited plans.
 */
export function capToPlanRoom<T>(items: readonly T[], room: number): { allowed: T[]; overLimit: T[] } {
  const safeRoom = Number.isFinite(room) ? Math.max(0, Math.floor(room)) : items.length;
  return { allowed: items.slice(0, safeRoom), overLimit: items.slice(safeRoom) };
}

export function planLimitReason(kind: UploadKind): string {
  return `Your plan's ${kindNoun(kind)} limit is reached`;
}
