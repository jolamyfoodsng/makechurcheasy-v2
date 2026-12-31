/**
 * themeFileDrop.ts — which of the dropped or chosen files is the theme to import.
 *
 * The app window hands drops over as paths (Tauri); a plain browser hands over File objects.
 */

export type ThemeFilePick<T> =
  | { status: "ok"; item: T }
  | { status: "not-a-theme" }
  | { status: "too-many" };

export const THEME_FILE_ACCEPT = ".zip,.json,application/zip,application/json";

export function fileNameFromPath(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

/** Themes are exported as .zip (with their pictures) or .json. Other files dropped alongside are ignored. */
export function pickThemeFile<T>(items: readonly T[], nameOf: (item: T) => string): ThemeFilePick<T> {
  const themes = items.filter((item) => /\.(zip|json)$/i.test(nameOf(item)));
  if (themes.length === 0) return { status: "not-a-theme" };
  if (themes.length > 1) return { status: "too-many" };
  return { status: "ok", item: themes[0] };
}

export async function themeFileFromPath(path: string): Promise<File> {
  const { readFile } = await import("@tauri-apps/plugin-fs");
  return new File([await readFile(path)], fileNameFromPath(path));
}
