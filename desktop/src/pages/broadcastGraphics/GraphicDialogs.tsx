/** The How it works, Create, and full-size preview windows of the Broadcast Graphics page. */
import { useTranslation } from "react-i18next";
import { useMemo, useRef, useState, type ReactNode } from "react";
import LargeDialog from "../../components/LargeDialog";
import LazyPreviewFrame from "../../components/LazyPreviewFrame";
import { Edit2, Play, RotateCcw } from "../../components/icons/NativeIcons";
import { buildThemePreviewHtml, isKineticObsTheme, obsPreviewSandbox, type BroadcastTheme } from "../../lowerthirds/broadcastPreviewHtml";
import { arrangeTemplates, CATEGORY_TABS, categoryLabel, getTemplateCategory, type CategoryFilter } from "./graphicLibrary";

/** How to put a graphic on screen, for OBS and vMix. */
export function ShowLiveSteps({ name }: { name?: string }) {
  const { t: tr } = useTranslation();
  return (
    <ol className="bg-steps">
      <li>{tr("ui.inObsOpenTheMakechurcheazyDockIn")}</li>
      <li>{tr("ui.goTo")} <strong>{tr("ui.ministry")}</strong>{tr("ui.then")} <strong>{tr("ui.lowerThirds")}</strong> {tr("ui.or")} <strong>{tr("ui.ticker")}</strong>).</li>
      <li>{tr("ui.choose")} {name ? <strong>{name}</strong> : tr("ui.yourGraphic")}{tr("ui.ifItIsnTListedYetReload")}</li>
      <li>{tr("ui.press")} <strong>{tr("ui.send")}</strong> {tr("ui.toShowItAnd")} <strong>{tr("ui.blank")}</strong> {tr("ui.toTakeItOff")}</li>
    </ol>
  );
}

export function HowItWorksDialog({ onClose }: { onClose: () => void }) {
  const { t: tr } = useTranslation();
  return (
    <LargeDialog
      title={tr("ui.howBroadcastGraphicsWorks")}
      width={560}
      onClose={onClose}
      footer={<button type="button" className="app-btn app-btn--primary" onClick={onClose}>{tr("ui.gotIt")}</button>}
    >
      <div className="bg-how">
        <h3>{tr("ui.1ChooseADesign")}</h3>
        <p>{tr("ui.pickOneFromTheTemplateLibraryTo")} <strong>{tr("ui.addToDock")}</strong>.</p>
        <h3>{tr("ui.2MakeItYours")}</h3>
        <p>{tr("ui.press")} <strong>{tr("ui.customize")}</strong> {tr("ui.toChangeTheWordsAndColorsThen")}</p>
        <h3>{tr("ui.3ShowItLive")}</h3>
        <ShowLiveSteps />
      </div>
    </LargeDialog>
  );
}

interface CreateDialogProps {
  templates: BroadcastTheme[];
  seed: number;
  badgeFor: (templateId: string) => { text: string; title: string } | null;
  closed: (templateId: string) => boolean;
  onPick: (template: BroadcastTheme) => void;
  onClose: () => void;
}

export function CreateGraphicDialog({ templates, seed, badgeFor, closed, onPick, onClose }: CreateDialogProps) {
  const { t: tr } = useTranslation();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const categories = useMemo(() => {
    const used = new Set<string>(templates.map(getTemplateCategory));
    return CATEGORY_TABS.filter((c) => c.key === "all" || used.has(c.key));
  }, [templates]);
  const shown = useMemo(
    () => arrangeTemplates(templates, { category, query, sort: "mixed", seed, closed }),
    [templates, category, query, seed, closed],
  );
  return (
    <LargeDialog title={tr("ui.createAGraphic")} subtitle={tr("ui.chooseADesignToStartFrom")} width={960} tall onClose={onClose} bodyClassName="bg-create">
      <div className="bg-create__filters">
        <input
          type="text"
          className="bg-search__input"
          aria-label={tr("ui.searchDesigns")}
          placeholder={tr("ui.searchDesigns")}
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="bg-select" aria-label={tr("ui.category")} value={category} onChange={(e) => setCategory(e.target.value as CategoryFilter)}>
          {categories.map((c) => <option key={c.key} value={c.key}>{c.key === "all" ? tr("ui.allCategories") : c.label}</option>)}
        </select>
      </div>
      {shown.length === 0 ? (
        <div className="bg-empty">
          <p>{tr("ui.noDesignsMatch")}</p>
          <button type="button" className="app-btn" onClick={() => { setQuery(""); setCategory("all"); }}>{tr("ui.clearFilters")}</button>
        </div>
      ) : (
        <div className="bg-create__grid">
          {shown.map((template) => {
            const badge = badgeFor(template.id);
            return (
              <button key={template.id} type="button" className="bg-pick" onClick={() => onPick(template)}>
                <span className="bg-card__stage">
                  <LazyPreviewFrame
                    className="bg-frame"
                    cacheKey={template.id}
                    buildHtml={() => buildThemePreviewHtml(template, { hover: true, crop: true })}
                    sandbox={obsPreviewSandbox(template)}
                    title={template.name}
                  />
                  {badge && <span className="bg-card__badge" title={badge.title}>{badge.text}</span>}
                </span>
                <span className="bg-pick__name">{template.name}</span>
                <span className="bg-pick__category">{categoryLabel(getTemplateCategory(template))}</span>
              </button>
            );
          })}
        </div>
      )}
    </LargeDialog>
  );
}

interface GraphicPreviewProps {
  name: string;
  theme: BroadcastTheme;
  values?: Record<string, string>;
  /** "Customize" for a library design, "Edit" for a saved graphic. */
  editLabel: string;
  onEdit?: () => void;
  dockButton?: ReactNode;
  onClose: () => void;
}

export function GraphicPreviewDialog({ name, theme, values, editLabel, onEdit, dockButton, onClose }: GraphicPreviewProps) {
  const { t: tr } = useTranslation();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const html = useMemo(() => buildThemePreviewHtml(theme, { customVariables: values }), [theme, values]);
  const post = (type: string) => frameRef.current?.contentWindow?.postMessage({ type }, "*");
  return (
    <LargeDialog
      title={name}
      width={880}
      onClose={onClose}
      footer={
        <>
          {onEdit && <button type="button" className="app-btn" onClick={onEdit}><Edit2 size={14} />{editLabel}</button>}
          {dockButton}
        </>
      }
    >
      <div className="bg-stage">
        <iframe ref={frameRef} srcDoc={html} sandbox={obsPreviewSandbox(theme)} title={tr("ui.previewOf", { name })} tabIndex={-1} />
      </div>
      {isKineticObsTheme(theme) && <AnimateButtons post={post} />}
    </LargeDialog>
  );
}

export function AnimateButtons({ post }: { post: (type: string) => void }) {
  const { t: tr } = useTranslation();
  return (
    <div className="bg-animate">
      <button type="button" className="app-btn" onClick={() => post("mce-kx-in")}><Play size={14} />{tr("ui.animateIn")}</button>
      <button type="button" className="app-btn" onClick={() => post("mce-kx-out")}><RotateCcw size={14} />{tr("ui.animateOut")}</button>
    </div>
  );
}

export function TickerPreviewDialog({ name, html, dockButton, onClose }: { name: string; html: string; dockButton?: ReactNode; onClose: () => void }) {
  const { t: tr } = useTranslation();
  return (
    <LargeDialog title={name} width={880} onClose={onClose} footer={dockButton}>
      <div className="bg-stage bg-stage--ticker">
        <iframe srcDoc={html} sandbox="allow-same-origin allow-scripts" title={tr("ui.previewOf", { name })} tabIndex={-1} />
      </div>
    </LargeDialog>
  );
}
