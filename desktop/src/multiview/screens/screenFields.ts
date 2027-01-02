/**
 * screenFields.ts — the church's own fields, such as Speaker Name, and the words typed into them.
 * The fields are made in the app; their words are typed in the Dock and sent to every screen.
 */

import { loadDockPreference, loadDockPreferenceList, saveDockPreference, saveDockPreferenceList } from "../../services/dockPreferenceStorage";
import { overlayBridge } from "../../dock/dockOverlayBridge";
import type { LiveWords } from "./livePacket";
import { FIELDS, isCustomField, itemLabel, type CustomFieldId, type FieldItem, type FieldSource, type ScreenItem } from "./screenModel";

export const CUSTOM_FIELDS_KEY = "mce-multiview-fields-v1";
/** Also read by liveEntry.ts. */
export const FIELD_VALUES_KEY = "mce-multiview-field-values-v1";

export type CustomFieldType = "short" | "long" | "number";
export interface CustomField { id: string; name: string; type: CustomFieldType; sample: string; helper: string; required: boolean }
export const customFieldId = (field: Pick<CustomField, "id">): CustomFieldId => `custom:${field.id}`;

const isField = (value: unknown): value is CustomField => {
  const field = value as Partial<CustomField> | null;
  return Boolean(field && typeof field.id === "string" && typeof field.name === "string");
};

export async function loadCustomFields(): Promise<CustomField[]> {
  return ((await loadDockPreferenceList<unknown>(CUSTOM_FIELDS_KEY)) ?? []).filter(isField);
}
export const saveCustomFields = (fields: CustomField[]) => saveDockPreferenceList(CUSTOM_FIELDS_KEY, fields);

export async function loadFieldWords(): Promise<LiveWords> {
  return (await loadDockPreference<{ values?: LiveWords }>(FIELD_VALUES_KEY))?.values ?? {};
}

/** Puts the typed words on every screen that shows them. */
export function publishFieldWords(values: LiveWords): void {
  overlayBridge.publish({ channel: "multiview-fields", type: "overlay-update", data: { values, revision: Date.now() } });
}

export async function saveFieldWords(values: LiveWords): Promise<void> {
  await saveDockPreference(FIELD_VALUES_KEY, { values, updatedAt: new Date().toISOString() });
  publishFieldWords(values);
}

/** Starts a countdown on a live screen so it reaches zero at `end`, or puts it back with no `end`. */
export function publishCountdown(id: string, minutes: number, end?: number): void {
  overlayBridge.publish({ channel: "multiview-countdown", type: "overlay-update", data: { id, minutes, end, revision: Date.now() } });
}

/** The fields a template brings that the church does not have yet. They keep their ids, so the next screen finds the same words. */
export function templateFields(items: ScreenItem[], fields: CustomField[]): CustomField[] {
  return fieldsOnScreen(items, fields)
    .filter((field) => field.id.startsWith("mce-") && !fields.some((entry) => entry.id === field.id))
    .map((field) => ({ ...field, type: field.id === "mce-question" ? "long" : "short" }));
}

/** Words a screen shows for its own fields before any were typed. */
export const startingWords = (items: ScreenItem[]): LiveWords =>
  Object.fromEntries(items.flatMap((item) => (item.kind === "field" && item.starts && isCustomField(item.field) ? [[item.field, item.sample ?? ""]] : [])));

/** Shows the next or previous part of lyrics that are longer than the screen's space for them. */
export function publishLyricPart(text: string, index: number): void {
  overlayBridge.publish({ channel: "multiview-part", type: "overlay-update", data: { text, index, revision: Date.now() } });
}

/** The church's own fields on a screen, once each. A field deleted since keeps the name it had here. */
export function fieldsOnScreen(items: ScreenItem[], fields: CustomField[]): CustomField[] {
  const used = new Map<string, FieldItem>();
  for (const item of items) if (item.kind === "field" && isCustomField(item.field) && !used.has(item.field)) used.set(item.field, item);
  return [...used].map(([id, item]) => fields.find((field) => customFieldId(field) === id)
    ?? { id: id.slice("custom:".length), name: itemLabel(item), type: item.long ? "long" : "short", sample: item.sample ?? "", helper: "", required: Boolean(item.required) });
}

/** Where a screen's live words come from, once each, in the order they are on the screen. */
export function liveSources(items: ScreenItem[]): FieldSource[] {
  return [...new Set(items.flatMap((item) => (item.kind === "field" && !isCustomField(item.field) ? [FIELDS[item.field].source as FieldSource] : [])))];
}

export type FieldBlock =
  | { kind: "field"; field: CustomField }
  | { kind: "table"; columns: string[]; rows: CustomField[][] };

/** Numbered fields that repeat, such as Day 1, Time 1, Day 2, Time 2, become one table. The others stay on their own. */
export function fieldBlocks(fields: CustomField[]): FieldBlock[] {
  const rows = new Map<string, { column: string; field: CustomField }[]>();
  for (const field of fields) {
    const [, column, number] = /^(.*\S)\s+(\d+)$/.exec(field.name.trim()) ?? [];
    if (column && field.type !== "long" && !field.helper) rows.set(number, [...(rows.get(number) ?? []), { column, field }]);
  }
  const all = [...rows.values()];
  const columns = all[0]?.map((cell) => cell.column) ?? [];
  const same = all.every((row) => row.length === columns.length && row.every((cell, index) => cell.column === columns[index]));
  const isTable = same && all.length > 1 && columns.length > 1 && columns.length < 4 && new Set(columns).size === columns.length;
  if (!isTable) return fields.map((field) => ({ kind: "field", field }));
  const cells = all.map((row) => row.map((cell) => cell.field));
  const inTable = new Set(cells.flat());
  return fields.flatMap((field): FieldBlock[] => {
    if (!inTable.has(field)) return [{ kind: "field", field }];
    return field === cells[0][0] ? [{ kind: "table", columns, rows: cells }] : [];
  });
}

export function missingFields(items: ScreenItem[], fields: CustomField[], words: LiveWords): string[] {
  const shown = { ...startingWords(items), ...words };
  return fieldsOnScreen(items, fields).filter((field) => field.required && !shown[customFieldId(field)]?.trim()).map((field) => field.name);
}
