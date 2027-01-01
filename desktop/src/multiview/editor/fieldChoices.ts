import type { TFunction } from "i18next";
import { customFieldId, type CustomField } from "../screens/screenFields";
import { FIELD_IDS, FIELDS, isCustomField, type FieldId, type FieldSource } from "../screens/screenModel";

export const SOURCE_LABELS: Record<FieldSource, string> = { bible: "Bible", worship: "Worship", notes: "Notes & Prayer" };
export const sourceName = (t: TFunction, source: FieldSource) => t(`multiviewBuilder.source.${source}`, SOURCE_LABELS[source]);
export const fieldName = (t: TFunction, field: FieldId, custom: CustomField[] = []) =>
  isCustomField(field) ? custom.find((entry) => customFieldId(entry) === field)?.name ?? t("multiviewBuilder.ownField", "Custom field") : t(`multiviewBuilder.field.${field}`, FIELDS[field].label);

/** Every field, as "Bible / Verse text". */
export function fieldChoices(t: TFunction, custom: CustomField[]): Array<{ id: FieldId; label: string }> {
  return [
    ...(["bible", "worship", "notes"] as FieldSource[]).flatMap((source) => FIELD_IDS.filter((field) => FIELDS[field].source === source)
      .map((field) => ({ id: field as FieldId, label: `${sourceName(t, source)} / ${fieldName(t, field)}` }))),
    ...custom.map((field) => ({ id: customFieldId(field) as FieldId, label: `${t("multiviewBuilder.custom", "Custom")} / ${field.name}` })),
  ];
}
