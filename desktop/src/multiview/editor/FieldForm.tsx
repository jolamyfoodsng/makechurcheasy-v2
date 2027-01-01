/** FieldForm.tsx — makes or changes one of the church's own fields, with a picture of how the Dock asks for it. */

import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { MonitorPlay, Plus, Trash2, Type, Zap } from "./icons";
import { newId } from "../screens/screenModel";
import type { CustomField, CustomFieldType } from "../screens/screenFields";
import { Choice, Toggle } from "./controls";

export default function FieldForm({ field, names, onSave, onDelete, onClose }: {
  field?: CustomField; names: string[]; onSave: (field: CustomField) => void; onDelete?: () => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<CustomField>(field ?? { id: newId(), name: "", type: "short", sample: "", helper: "", required: false });
  const [error, setError] = useState("");
  const set = (values: Partial<CustomField>) => { setDraft({ ...draft, ...values }); setError(""); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) { setError(t("multiviewBuilder.nameField", "Give the field a name.")); return; }
    if (names.some((other) => other.toLowerCase() === name.toLowerCase())) { setError(t("multiviewBuilder.fieldExists", "There is already a field with this name.")); return; }
    onSave({ ...draft, name, sample: draft.sample.trim(), helper: draft.helper.trim() });
  };
  const box = (label: string, key: "name" | "sample" | "helper", placeholder: string, max: number) => (
    <label className="mve-text"><span>{label}</span><input type="text" value={draft[key]} maxLength={max} placeholder={placeholder} autoFocus={key === "name"} onChange={(event) => set({ [key]: event.target.value })} /></label>
  );
  return (
    <form className="mve-form" onSubmit={submit}>
      <h2 className="mve-head">{field ? <Zap size={22} /> : <Plus size={22} />}<span>{field ? t("multiviewBuilder.editField", "Edit field") : t("multiviewBuilder.createField", "Create field")}</span></h2>
      {box(t("multiviewBuilder.fieldName", "Field name"), "name", t("multiviewBuilder.fieldNameEg", "Speaker Name"), 40)}
      <Choice<CustomFieldType> label={t("multiviewBuilder.type", "Type")} icon={<Type size={16} />} value={draft.type} onChange={(type) => set({ type })} options={[
        { id: "short", label: t("multiviewBuilder.shortText", "Short text") }, { id: "long", label: t("multiviewBuilder.longText", "Long text") }, { id: "number", label: t("multiviewBuilder.number", "Number") },
      ]} />
      {box(t("multiviewBuilder.sampleValue", "Sample value"), "sample", t("multiviewBuilder.sampleEg", "Pastor John"), 200)}
      {box(t("multiviewBuilder.helper", "Helper text"), "helper", t("multiviewBuilder.helperEg", "A short tip shown in the Dock"), 120)}
      <Toggle label={t("multiviewBuilder.required", "Required")} checked={draft.required} onChange={(required) => set({ required })} />
      <div className="mve-dock">
        <h3><MonitorPlay size={18} />{t("multiviewBuilder.dockPreview", "Dock preview")}</h3>
        <span>{draft.name || t("multiviewBuilder.fieldName", "Field name")}{draft.required && " *"}</span>
        <p data-long={draft.type === "long" || undefined}>{draft.sample || " "}</p>
        {draft.helper && <small>{draft.helper}</small>}
      </div>
      {error && <p className="mve-error" role="alert">{error}</p>}
      <button type="submit" className="app-btn app-btn--primary mve-big">{field ? t("multiviewBuilder.saveField", "Save field") : t("multiviewBuilder.createField", "Create field")}</button>
      <button type="button" className="app-btn mve-big" onClick={onClose}>{t("common.cancel", "Cancel")}</button>
      {field && onDelete && <button type="button" className="mve-link" onClick={onDelete}><Trash2 size={14} />{t("multiviewBuilder.deleteField", "Delete field")}</button>}
    </form>
  );
}
