/**
 * Picks one copy of each custom theme from the places it is kept (account cloud copy,
 * IndexedDB, the Dock file, localStorage).
 *
 * The account's cloud copy used to keep only the theme's main look (`templateType` +
 * `settings`): the Full screen / Lower third looks (`variants`), which looks are on
 * (`enabledVariants`) and raw templates were dropped. That copy replaced the local one
 * on every load and was written back everywhere, including the Dock's theme file, so a
 * theme set up as a lower third in the editor reached the Dock as full screen only.
 *
 * Rules, per theme id:
 * - the newer copy (by `updatedAt`) wins; on a tie, or when a date is missing, the later
 *   source wins, as before;
 * - when the winner lacks the looks and the other copy is the same save (same main look and
 *   settings), the looks are taken from the other copy instead of being lost.
 */
import type { BibleTheme } from "./types";

/** Fields only the full local copy has; the account's cloud copy may leave them out. */
const LOOK_FIELDS = ["variants", "enabledVariants", "rawTemplate"] as const;

/** Asset fields whose URL form differs between stores (data URL, /uploads path, overlay URL). */
const ASSET_FIELDS = new Set(["backgroundImage", "backgroundVideo", "boxBackgroundImage", "logoUrl"]);

function themeTime(theme: BibleTheme): number {
  const time = new Date(theme.updatedAt || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function settingsKey(theme: BibleTheme): string {
  const settings = Object.fromEntries(
    Object.entries(theme.settings ?? {}).filter(([key]) => !ASSET_FIELDS.has(key)),
  );
  return stableStringify(settings);
}

function hasLooks(theme: BibleTheme): boolean {
  return LOOK_FIELDS.some((field) => theme[field] !== undefined && theme[field] !== null);
}

/** True when both copies come from the same save of the theme's main look. */
function sameMainLook(a: BibleTheme, b: BibleTheme): boolean {
  return (a.templateType ?? "fullscreen") === (b.templateType ?? "fullscreen") && settingsKey(a) === settingsKey(b);
}

/** One copy of the same theme from two sources; `later` is the source that used to win. */
export function pickCustomThemeCopy(earlier: BibleTheme, later: BibleTheme): BibleTheme {
  const winner = themeTime(earlier) > themeTime(later) ? earlier : later;
  const other = winner === earlier ? later : earlier;
  if (hasLooks(winner) || !hasLooks(other) || !sameMainLook(winner, other)) return winner;
  const filled: BibleTheme = { ...winner };
  for (const field of LOOK_FIELDS) {
    if (filled[field] === undefined && other[field] !== undefined) {
      (filled as unknown as Record<string, unknown>)[field] = other[field];
    }
  }
  return filled;
}

/** Merges two lists of custom themes by id; `later` wins ties, as before. Not sorted. */
export function mergeCustomThemeLists(earlier: ReadonlyArray<BibleTheme>, later: ReadonlyArray<BibleTheme>): BibleTheme[] {
  const merged = new Map<string, BibleTheme>();
  for (const theme of earlier) merged.set(theme.id, theme);
  for (const theme of later) {
    const existing = merged.get(theme.id);
    merged.set(theme.id, existing ? pickCustomThemeCopy(existing, theme) : theme);
  }
  return Array.from(merged.values());
}
