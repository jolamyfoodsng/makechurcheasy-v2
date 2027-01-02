/** SidePanel.tsx — everything that can be added: media, cameras, text, shapes, fields and templates. */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, Camera, CheckCircle, Clock, ChevronDown, ChevronUp, FileText, Image as ImageIcon, LayoutGrid, Music, Pencil, Plus, Square, Type, Upload, Video, Zap } from "./icons";
import type { MediaItem } from "../../library/libraryTypes";
import { mediaBoxUrl } from "../screens/mediaUrl";
import ScreenStage from "../screens/ScreenStage";
import { customFieldId, type CustomField } from "../screens/screenFields";
import { FIELD_IDS, FIELDS, type FieldId, type FieldSource, type PanelShape, type ScreenItem } from "../screens/screenModel";
import { fieldName, sourceName } from "./fieldChoices";
import { shapeOptions } from "./PropertiesPanel";

const SOURCES: Array<{ id: FieldSource; Icon: typeof Music }> = [{ id: "bible", Icon: BookOpen }, { id: "worship", Icon: Music }, { id: "notes", Icon: FileText }];
export type AddPanel = "media" | "text" | "shape";

interface SidePanelProps {
  open: AddPanel | null;
  onOpen: (panel: AddPanel | null) => void;
  disabled: boolean;
  importing: boolean;
  library: MediaItem[];
  used: Set<string>;
  custom: CustomField[];
  editingField?: string;
  templates: Array<{ id: string; label: string; items: ScreenItem[] }>;
  onImport: () => void;
  onMedia: (media: MediaItem) => void;
  onCamera: () => void;
  onText: (kind: "heading" | "body" | "countdown") => void;
  onShape: (shape: PanelShape) => void;
  onField: (field: FieldId) => void;
  onNewField: () => void;
  onEditField: (field: CustomField) => void;
  onTemplate: (id: string) => void;
}

export default function SidePanel(props: SidePanelProps) {
  const { t } = useTranslation();
  const { open, onOpen, disabled, library, used, custom } = props;
  const [source, setSource] = useState<FieldSource | "custom" | null>("bible");
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const toggle = (panel: AddPanel) => onOpen(open === panel ? null : panel);
  const tiles = [
    { id: "media", label: t("multiviewBuilder.media", "Media"), Icon: ImageIcon, go: () => toggle("media") },
    { id: "camera", label: t("multiviewBuilder.camera", "Camera"), Icon: Camera, go: props.onCamera },
    { id: "text", label: t("multiviewBuilder.textLabel", "Text"), Icon: Type, go: () => toggle("text") },
    { id: "shape", label: t("multiviewBuilder.shapeLabel", "Shape"), Icon: Square, go: () => toggle("shape") },
  ];
  const fieldButton = (id: FieldId, name: string, edit?: () => void, active = false) => (
    <div key={id} className="mve-field" data-active={active || undefined}>
      <button type="button" disabled={disabled} onClick={() => props.onField(id)} title={t("multiviewBuilder.addField", "Add to screen")}>
        <span>{name}</span>{used.has(id) ? <CheckCircle size={16} aria-label={t("multiviewBuilder.onScreen", "On this screen")} /> : <Plus size={16} />}
      </button>
      {edit && <button type="button" className="mve-field__edit" disabled={disabled} onClick={edit} aria-label={`${t("multiviewBuilder.editField", "Edit field")}: ${name}`} title={t("multiviewBuilder.editField", "Edit field")}><Pencil size={14} /></button>}
    </div>
  );

  return (
    <aside className="mve-side" aria-label={t("multiviewBuilder.add", "Add elements")}>
      <h2 className="mve-side__title">{t("multiviewBuilder.add", "Add elements")}</h2>
      <div className="mve-add">
        {tiles.map(({ id, label, Icon, go }) => (
          <button key={id} type="button" disabled={disabled} aria-pressed={id === "camera" ? undefined : open === id} onClick={go}><Icon size={26} /><span>{label}</span></button>
        ))}
      </div>

      {open === "media" && (
        <div className="mve-drawer">
          <button type="button" className="mve-wide mve-wide--accent" disabled={disabled || props.importing} onClick={props.onImport}><Upload size={16} />{props.importing ? t("multiviewBuilder.importing", "Importing…") : t("multiviewBuilder.import", "Import image or video")}</button>
          <h3>{t("multiviewBuilder.mediaLibrary", "Media library")}</h3>
          {library.length ? (
            <div className="mve-media">
              {library.map((media) => (
                <button key={media.id} type="button" disabled={disabled} title={media.name} aria-label={media.name} onClick={() => props.onMedia(media)}>
                  {media.thumbnailUrl ? <img src={media.thumbnailUrl} alt="" loading="lazy" /> : media.type === "video" ? <Video size={22} /> : <img src={mediaBoxUrl(media)} alt="" loading="lazy" />}
                  {media.type === "video" && Boolean(media.durationSec) && <em>{`${Math.floor(media.durationSec! / 60)}:${String(Math.round(media.durationSec! % 60)).padStart(2, "0")}`}</em>}
                </button>
              ))}
            </div>
          ) : <p className="mve-note">{t("multiviewBuilder.noMedia", "Media is empty. Import a picture or video first.")}</p>}
        </div>
      )}
      {open === "text" && (
        <div className="mve-drawer">
          <button type="button" className="mve-wide mve-wide--heading" disabled={disabled} onClick={() => props.onText("heading")}><Type size={18} />{t("multiviewBuilder.addHeading", "Add heading")}</button>
          <button type="button" className="mve-wide" disabled={disabled} onClick={() => props.onText("body")}><Type size={14} />{t("multiviewBuilder.addBody", "Add body text")}</button>
          <button type="button" className="mve-wide" disabled={disabled} onClick={() => props.onText("countdown")}><Clock size={16} />{t("multiviewBuilder.addCountdown", "Add countdown")}</button>
        </div>
      )}
      {open === "shape" && (
        <div className="mve-drawer mve-tiles mve-tiles--two">
          {shapeOptions(t).map((shape) => <button key={shape.id} type="button" disabled={disabled} onClick={() => props.onShape(shape.id)}>{shape.icon}<span>{shape.label}</span></button>)}
        </div>
      )}

      <div className="mve-rule" />
      <h2 className="mve-side__title mve-side__title--icon"><Zap size={20} />{t("multiviewBuilder.fields", "Dynamic fields")}</h2>
      <p className="mve-note">{t("multiviewBuilder.fieldsHelp", "Update these from the Dock.")}</p>
      {SOURCES.map(({ id, Icon }) => (
        <section key={id} className="mve-fold">
          <button type="button" className="mve-fold__head" aria-expanded={source === id} onClick={() => setSource(source === id ? null : id)}><Icon size={18} /><span>{sourceName(t, id)}</span>{source === id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button>
          {source === id && <div className="mve-fold__body">{FIELD_IDS.filter((field) => FIELDS[field].source === id).map((field) => fieldButton(field, fieldName(t, field)))}</div>}
        </section>
      ))}
      <section className="mve-fold">
        <button type="button" className="mve-fold__head" aria-expanded={source === "custom"} onClick={() => setSource(source === "custom" ? null : "custom")}><Pencil size={18} /><span>{t("multiviewBuilder.customFields", "Custom fields")}</span>{source === "custom" ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button>
        {source === "custom" && (
          <div className="mve-fold__body">
            {custom.map((field) => fieldButton(customFieldId(field), field.name, () => props.onEditField(field), props.editingField === field.id))}
            {!custom.length && <p className="mve-note">{t("multiviewBuilder.customHelp", "Make a field once, such as Speaker Name, then type its words in the Dock.")}</p>}
            <button type="button" className="mve-wide mve-wide--accent" disabled={disabled} onClick={props.onNewField}><Plus size={16} />{t("multiviewBuilder.newField", "New field")}</button>
          </div>
        )}
      </section>

      <div className="mve-rule" />
      <section className="mve-fold mve-fold--plain">
        <button type="button" className="mve-fold__head" aria-expanded={templatesOpen} onClick={() => setTemplatesOpen(!templatesOpen)}><LayoutGrid size={18} /><span>{t("multiviewHome.templates", "Templates")}</span>{templatesOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button>
        {templatesOpen && (
          <div className="mve-templates">
            {props.templates.map((template) => (
              <button key={template.id} type="button" disabled={disabled} onClick={() => props.onTemplate(template.id)}>
                <span aria-hidden="true"><ScreenStage items={template.items} /></span>{template.label}
              </button>
            ))}
          </div>
        )}
      </section>
    </aside>
  );
}
