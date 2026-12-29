/**
 * savedGraphicSlots.ts — brings an edit made in Broadcast Graphics into Dock slots already in use.
 *
 * The Dock keeps its own copy of a graphic's text per slot. For each graphic we remember the version
 * those slots were last matched with. When a newer version arrives, every box the Dock left alone
 * takes the new text; a box changed in the Dock keeps its own, and the Dock offers the new version.
 */
import { loadSlots, resolveSlotState, writeSlots, type ContentSlot, type SlotState } from "./contentSlots";
import type { LowerThirdTheme, LTPosition } from "./types";

type VersionedTheme = LowerThirdTheme & {
  defaultPosition?: LTPosition;
  defaultTextStyles?: Record<string, string>;
  savedUpdatedAt?: number;
};

interface SlotBase {
  version: number;
  values: Record<string, string>;
  position: LTPosition;
  /** Slots that kept their own text and were not brought up to date yet. */
  outdated?: number[];
}

const PREFIX = "mce-lt-page-version";
const baseKey = (themeId: string, editorId: string) => `${PREFIX}-${themeId}-${editorId}`;

/** The text, colours and text styles a new slot starts with. */
export function slotDefaults(theme: LowerThirdTheme): Record<string, string> {
  const values: Record<string, string> = {};
  for (const v of theme.variables) values[v.key] = v.defaultValue ?? "";
  return { ...values, ...((theme as VersionedTheme).defaultTextStyles ?? {}) };
}

export function slotDefaultPosition(theme: LowerThirdTheme): LTPosition {
  return (theme as VersionedTheme).defaultPosition || "bottom-left";
}

/** Changes whenever the graphic is edited in Broadcast Graphics; undefined for library graphics. */
export function slotThemeVersion(theme: LowerThirdTheme): number | undefined {
  return (theme as VersionedTheme).savedUpdatedAt;
}

function readBase(themeId: string, editorId: string): SlotBase | null {
  try {
    const raw = JSON.parse(localStorage.getItem(baseKey(themeId, editorId)) ?? "null") as SlotBase | null;
    return raw && typeof raw.version === "number" && raw.values ? raw : null;
  } catch {
    return null;
  }
}

/** Move one slot from the old version to the new one. `kept` is true when the Dock's own text won. */
export function mergeSlotState(
  state: SlotState,
  before: { values: Record<string, string>; position: LTPosition },
  after: { values: Record<string, string>; position: LTPosition },
): { state: SlotState; kept: boolean } {
  const values = { ...state.variableValues };
  let kept = false;
  for (const key of new Set([...Object.keys(before.values), ...Object.keys(after.values)])) {
    const from = before.values[key] ?? "";
    const to = after.values[key] ?? "";
    if (from === to) continue;
    const mine = values[key] ?? "";
    if (mine === from) values[key] = to;
    else if (mine !== to) kept = true;
  }
  return {
    state: { ...state, variableValues: values, position: state.position === before.position ? after.position : state.position },
    kept,
  };
}

/**
 * Match a graphic's slots with its latest version. Returns the slots (by index) that kept text of
 * their own, so the Dock can offer the new version for them.
 */
export function syncSlotsWithSavedGraphic(theme: LowerThirdTheme, editorId: string): number[] {
  const version = slotThemeVersion(theme);
  if (version === undefined) return [];
  const base = readBase(theme.id, editorId);
  if (base?.version === version) return base.outdated ?? [];
  const after = { values: slotDefaults(theme), position: slotDefaultPosition(theme) };
  const slots = loadSlots(theme.id, editorId);
  // A slot still waiting from an earlier version stays offered.
  const outdated: number[] = (base?.outdated ?? []).filter((index) => Boolean(slots[index]));
  const offer = (index: number) => { if (!outdated.includes(index)) outdated.push(index); };
  try {
    const next = slots.map((slot): ContentSlot | null => {
      if (!slot) return null;
      if (!base) {
        // Used before versions were kept: we can't tell what was changed here, so only offer.
        if ((slot.updatedAt ?? 0) < version) offer(slot.index);
        return slot;
      }
      const merged = mergeSlotState(resolveSlotState(slot), base, after);
      if (merged.kept) offer(slot.index);
      return { ...slot, state: merged.state, values: { ...merged.state.variableValues } };
    });
    if (base && slots.some(Boolean)) writeSlots(theme.id, editorId, next);
    localStorage.setItem(baseKey(theme.id, editorId), JSON.stringify({ version, ...after, outdated }));
  } catch {
    // Storage full: the Dock keeps showing its own copy.
  }
  return outdated;
}

/** The slot now matches the latest version, or the person chose to keep the Dock's own text. */
export function clearOutdatedSlot(theme: LowerThirdTheme, editorId: string, index: number): number[] {
  const base = readBase(theme.id, editorId);
  if (!base) return [];
  const outdated = (base.outdated ?? []).filter((i) => i !== index);
  try {
    localStorage.setItem(baseKey(theme.id, editorId), JSON.stringify({ ...base, outdated }));
  } catch { /* ignore */ }
  return outdated;
}
