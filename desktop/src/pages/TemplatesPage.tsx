import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import WatchTutorialButton from "../components/WatchTutorialButton";
import {
  type EditableTemplate,
  type TemplateCategory,
  type TemplateTextLayer,
} from "../templates/editableTemplateCatalog";
import { loadEditableTemplates } from "../templates/editableTemplateStorage";
import { TemplateCanvas } from "../templates/TemplateCanvas";
import "./TemplatesPage.css";
import { fuzzyFilter } from "../services/fuzzySearch";

type CategoryFilter = "All" | TemplateCategory;

const CATEGORY_FILTERS: CategoryFilter[] = ["All", "Bible", "Worship", "Announcements", "Service"];

const CATEGORY_ICONS: Record<CategoryFilter, string> = {
  All: "apps",
  Bible: "menu_book",
  Worship: "music_note",
  Announcements: "campaign",
  Service: "church",
};

function categoryLabel(category: CategoryFilter): string {
  switch (category) {
    case "All": return i18n.t("ui.all");
    case "Bible": return i18n.t("ui.bible2");
    case "Worship": return i18n.t("ui.worship");
    case "Announcements": return i18n.t("ui.announcements");
    default: return i18n.t("ui.service");
  }
}

function formatCategory(category: TemplateCategory): string {
  return categoryLabel(category);
}

function formatCanvas(template: EditableTemplate): string {
  const ratio = template.canvas.width / template.canvas.height;
  const ratioLabel = Math.abs(ratio - 16 / 9) < 0.06
    ? "16:9"
    : Math.abs(ratio - 4 / 3) < 0.06
      ? "4:3"
      : ratio > 1
        ? i18n.t("ui.landscape")
        : i18n.t("ui.portrait");
  return `${ratioLabel} · ${template.canvas.width} × ${template.canvas.height}`;
}

function templateSearchText(template: EditableTemplate): string[] {
  return [
    template.name,
    template.description,
    template.category,
    ...template.tags,
    ...template.layers
      .filter((layer): layer is TemplateTextLayer => layer.kind === "text")
      .map((layer) => layer.text),
  ];
}

function TemplateCard({
  template,
  onPreview,
  onEdit,
}: {
  template: EditableTemplate;
  onPreview: (template: EditableTemplate) => void;
  onEdit: (template: EditableTemplate) => void;
}) {
  const { t: tr } = useTranslation();
  return (
    <article className="templates-card">
      <button
        type="button"
        className="templates-card__preview-button"
        onClick={() => onPreview(template)}
        aria-label={tr("ui.preview2", { name: template.name })}
      >
        <TemplateCanvas template={template} />
        <span className="templates-card__preview-overlay">
          <Icon name="visibility" size={16} />
          {tr("ui.viewTemplate")}
        </span>
      </button>

      <div className="templates-card__body">
        <div className="templates-card__meta">
          <span className="templates-card__category" style={{ color: template.accentColor }}>
            {formatCategory(template.category)}
          </span>
          <span className="templates-card__format">{formatCanvas(template)}</span>
        </div>
        <h2>{template.name}</h2>
        <p>{template.description}</p>
        <div className="templates-card__tags">
          {template.tags.slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}
        </div>
        <div className="templates-card__actions">
          <button type="button" className="templates-button templates-button--secondary" onClick={() => onPreview(template)}>
            <Icon name="visibility" size={15} />
            {tr("ui.preview")}
          </button>
          <button type="button" className="templates-button templates-button--primary" onClick={() => onEdit(template)}>
            <Icon name="edit" size={15} />
            {tr("ui.editTemplate")}
          </button>
        </div>
      </div>
    </article>
  );
}

function PreviewModal({
  template,
  onClose,
  onEdit,
}: {
  template: EditableTemplate;
  onClose: () => void;
  onEdit: () => void;
}) {
  const { t: tr } = useTranslation();
  return (
    <div className="templates-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="templates-preview-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="templates-preview-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="templates-preview-modal__header">
          <div>
            <p className="templates-preview-modal__eyebrow">{formatCategory(template.category)} {tr("ui.template3")}</p>
            <h2 id="templates-preview-title">{template.name}</h2>
          </div>
          <button type="button" className="templates-icon-button" onClick={onClose} aria-label={tr("ui.closePreview")} title={tr("ui.closePreview")}>
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="templates-preview-modal__body">
          <div className="templates-preview-modal__canvas">
            <TemplateCanvas template={template} />
          </div>
          <aside className="templates-preview-modal__details">
            <div>
              <p className="templates-section-label">{tr("ui.aboutThisTemplate")}</p>
              <p className="templates-preview-modal__description">{template.description}</p>
            </div>
            <div className="templates-preview-modal__specs">
              <div><span>{tr("ui.canvas")}</span><strong>{formatCanvas(template)}</strong></div>
              <div><span>{tr("ui.editable")}</span><strong>{tr("ui.textArtworkAndLayout")}</strong></div>
              <div><span>{tr("ui.bestFor")}</span><strong>{template.tags.join(" · ")}</strong></div>
            </div>
            <div className="templates-preview-modal__note">
              <Icon name="layers" size={17} />
              <span>{tr("ui.everyElementStaysSeparateClickAnObject")}</span>
            </div>
            <button type="button" className="templates-button templates-button--primary templates-button--large" onClick={onEdit}>
              <Icon name="edit" size={17} />
              {tr("ui.editThisTemplate")}
            </button>
          </aside>
        </div>
      </section>
    </div>
  );
}

export default function TemplatesPage() {
  const { t: tr } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [templates] = useState<EditableTemplate[]>(() => loadEditableTemplates());
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);

  const editingTemplateId = searchParams.get("edit");
  const editingTemplate = templates.find((template) => template.id === editingTemplateId) ?? null;
  const previewTemplate = templates.find((template) => template.id === previewTemplateId) ?? null;

  const filteredTemplates = useMemo(() => {
    const inCategory = templates.filter((template) => category === "All" || template.category === category);
    return fuzzyFilter(inCategory, query, templateSearchText);
  }, [category, query, templates]);

  useEffect(() => {
    if (!previewTemplate && previewTemplateId) setPreviewTemplateId(null);
  }, [previewTemplate, previewTemplateId]);

  useEffect(() => {
    if (!previewTemplate) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewTemplateId(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewTemplate]);

  const openEditor = useCallback((template: EditableTemplate) => {
    setPreviewTemplateId(null);
    navigate(`/design-studio?template=${encodeURIComponent(template.id)}`);
  }, [navigate]);

  // Preserve bookmarked legacy editor links while routing them through Fabric Design Studio.
  if (editingTemplate) {
    return <Navigate to={`/design-studio?template=${encodeURIComponent(editingTemplate.id)}`} replace />;
  }

  return (
    <div className="app-page templates-page">
      <div className="app-page__inner templates-page__inner">
        <header className="app-page__header templates-page__header">
          <div className="app-page__header-copy">
            <p className="app-page__eyebrow">{tr("ui.makechurcheazyTemplates")}</p>
            <h1 className="app-page__title">{tr("ui.startWithAServiceReadyDesign")}</h1>
            <p className="app-page__subtitle">
              {tr("ui.chooseAStructuredGraphicPreviewItAnd")}
            </p>
          </div>
          <div className="app-page__actions">
            <WatchTutorialButton page="templates" />
            <div className="templates-page__header-mark" aria-hidden="true">
              <Icon name="layers" size={18} />
              <span>{templates.length} {tr("ui.editableTemplates")}</span>
            </div>
          </div>
        </header>

        <section className="templates-toolbar" aria-label={tr("ui.findTemplates")}>
          <label className="templates-search">
            <Icon name="search" size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={tr("ui.searchTemplatesVersesEvents")}
              aria-label={tr("ui.searchTemplates")}
            />
            {query && (
              <button type="button" className="templates-search__clear" onClick={() => setQuery("")} aria-label={tr("ui.clearTemplateSearch")}>
                <Icon name="close" size={14} />
              </button>
            )}
          </label>
          <div className="templates-category-tabs" role="tablist" aria-label={tr("ui.templateCategories")}>
            {CATEGORY_FILTERS.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={category === item}
                className={category === item ? "is-active" : ""}
                onClick={() => setCategory(item)}
              >
                <Icon name={CATEGORY_ICONS[item]} size={15} />
                {categoryLabel(item)}
              </button>
            ))}
          </div>
        </section>

        <div className="templates-results-bar">
          <div>
            <strong>{tr("ui.nTemplates", { count: filteredTemplates.length })}</strong>
            {category !== "All" && <span> · {categoryLabel(category)}</span>}
          </div>
          <span className="templates-results-bar__hint">{tr("ui.everyTemplateKeepsItsTextEditable")}</span>
        </div>

        {filteredTemplates.length > 0 ? (
          <section className="templates-grid" aria-label={tr("ui.editableChurchTemplates")}>
            {filteredTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                onPreview={(selectedTemplate) => setPreviewTemplateId(selectedTemplate.id)}
                onEdit={openEditor}
              />
            ))}
          </section>
        ) : (
          <section className="templates-empty">
            <Icon name="search_off" size={28} />
            <h2>{tr("ui.noMatchingTemplates")}</h2>
            <p>{tr("ui.tryAnotherSearchOrChooseADifferent")}</p>
            <button type="button" className="templates-button templates-button--secondary" onClick={() => { setQuery(""); setCategory("All"); }}>
              {tr("ui.clearFilters")}
            </button>
          </section>
        )}
      </div>

      {previewTemplate && (
        <PreviewModal
          template={previewTemplate}
          onClose={() => setPreviewTemplateId(null)}
          onEdit={() => openEditor(previewTemplate)}
        />
      )}
    </div>
  );
}
