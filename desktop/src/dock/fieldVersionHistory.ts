/**
 * Version history for a Dock text box (prayer text, quote, notes…). Every pause in
 * typing saves one version; the dropdown next to the box puts an older one back.
 * Versions live on this computer, per graphic and box, newest first.
 */
import { uiLocale } from "../i18n/uiLocale";

export interface FieldVersion {
  text: string;
  at: number;
}

export const MAX_FIELD_VERSIONS = 30;
const PREFIX = "mce-dock-field-versions:";

/** Adds `text` as the newest version; blank text and repeats of the newest version are ignored. */
export function recordFieldVersion(
  versions: readonly FieldVersion[],
  text: string,
  at: number,
  max: number = MAX_FIELD_VERSIONS,
): FieldVersion[] {
  if (!text.trim()) return [...versions];
  if (versions[0]?.text === text) return [...versions];
  // An older copy of the same words moves to the top instead of listing twice.
  const rest = versions.filter((version) => version.text !== text);
  return [{ text, at }, ...rest].slice(0, max);
}

export function loadFieldVersions(key: string): FieldVersion[] {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is FieldVersion => !!item && typeof item.text === "string" && typeof item.at === "number")
      .slice(0, MAX_FIELD_VERSIONS);
  } catch {
    return [];
  }
}

export function saveFieldVersions(key: string, versions: readonly FieldVersion[]): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(versions));
  } catch {
    // Storage full or blocked: history just stops saving.
  }
}

/** One line for the dropdown: time, then the first words. */
export function describeFieldVersion(version: FieldVersion, now: number): string {
  const seconds = Math.max(0, Math.round((now - version.at) / 1000));
  const age = seconds < 60 ? "just now"
    : seconds < 3600 ? `${Math.floor(seconds / 60)} min ago`
    : seconds < 86400 ? `${Math.floor(seconds / 3600)} h ago`
    : new Date(version.at).toLocaleDateString(uiLocale());
  const oneLine = version.text.replace(/\s+/g, " ").trim();
  const preview = oneLine.length > 36 ? `${oneLine.slice(0, 36)}…` : oneLine;
  return `${age} · ${preview}`;
}
