/**
 * screenFields.ts — the church's own fields, such as Speaker Name, and the words typed into them.
 * The fields are made in the app; their words are typed in the Dock and sent to every screen.
 */

import { loadDockPreference, loadDockPreferenceList, saveDockPreference, saveDockPreferenceList } from "../../services/dockPreferenceStorage";
import { overlayBridge } from "../../dock/dockOverlayBridge";
import type { LiveWords } from "./livePacket";
import { isCustomField, itemLabel, type CustomFieldId, type FieldItem, type ScreenItem } from "./screenModel";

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

/** Shows the next or previous part of lyrics that are longer than the screen's space for them. */
export function publishLyricPart(text: string, index: number): void {
  overlayBridge.publish({ channel: "multiview-part", type: "overlay-update", data: { text, index, revision: Date.now() } });
}

/** The church's own fields on a screen, once each. A field deleted since keeps the name it had here. */
export function fieldsOnScreen(items: ScreenItem[], fields: CustomField[]): CustomField[] {
  const used = new Map<string, FieldItem>();
  for (const item of items) if (item.kind === "field" && isCustomField(item.field) && !used.has(item.field)) used.set(item.field, item);
  return [...used].map(([id, item]) => fields.find((field) => customFieldId(field) === id)
    ?? { id: id.slice("custom:".length), name: itemLabel(item), type: "short", sample: item.sample ?? "", helper: "", required: false });
}

export function missingFields(items: ScreenItem[], fields: CustomField[], words: LiveWords): string[] {
  return fieldsOnScreen(items, fields).filter((field) => field.required && !words[customFieldId(field)]?.trim()).map((field) => field.name);
}
