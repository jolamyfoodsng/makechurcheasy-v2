/** The How it works, Create, and full-size preview windows of the Broadcast Graphics page. */
import { useMemo, useRef, useState, type ReactNode } from "react";
import LargeDialog from "../../components/LargeDialog";
import LazyPreviewFrame from "../../components/LazyPreviewFrame";
import { Edit2, Play, RotateCcw } from "../../components/icons/NativeIcons";
import { buildThemePreviewHtml, isKineticObsTheme, obsPreviewSandbox, type BroadcastTheme } from "../../lowerthirds/broadcastPreviewHtml";
import { arrangeTemplates, CATEGORY_TABS, categoryLabel, getTemplateCategory, type CategoryFilter } from "./graphicLibrary";

/** How to put a graphic on screen, for OBS and vMix. */
export function ShowLiveSteps({ name }: { name?: string }) {
  return (
    <ol className="bg-steps">
      <li>In OBS, open the MakeChurchEazy Dock. In vMix, open the vMix Dock window.</li>
      <li>Go to <strong>Ministry</strong>, then <strong>Lower Thirds</strong> (or <strong>Ticker</strong>).</li>
      <li>Choose {name ? <strong>{name}</strong> : "your graphic"}. If it isn't listed yet, reload the Dock.</li>
      <li>Press <strong>Send</strong> to show it, and <strong>Blank</strong> to take it off.</li>
    </ol>
  );
}

export function HowItWorksDialog({ onClose }: { onClose: () => void }) {
  return (
    <LargeDialog
      title="How Broadcast Graphics works"
      width={560}
      onClose={onClose}
      footer={<button type="button" className="app-btn app-btn--primary" onClick={onClose}>Got it</button>}
    >
      <div className="bg-how">
        <h3>1. Choose a design</h3>
        <p>Pick one from the Template Library. To use it as it is, press <strong>Add to Dock</strong>.</p>
        <h3>2. Make it yours</h3>
        <p>Press <strong>Customize</strong> to change the words and colors, then save it to My Graphics.</p>
        <h3>3. Show it live</h3>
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
    <LargeDialog title="Create a graphic" subtitle="Choose a design to start from." width={960} tall onClose={onClose} bodyClassName="bg-create">
      <div className="bg-create__filters">
        <input
          type="text"
          className="bg-search__input"
          aria-label="Search designs"
          placeholder="Search designs"
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="bg-select" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as CategoryFilter)}>
          {categories.map((c) => <option key={c.key} value={c.key}>{c.key === "all" ? "All categories" : c.label}</option>)}
        </select>
      </div>
      {shown.length === 0 ? (
        <div className="bg-empty">
          <p>No designs match.</p>
          <button type="button" className="app-btn" onClick={() => { setQuery(""); setCategory("all"); }}>Clear filters</button>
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
        <iframe ref={frameRef} srcDoc={html} sandbox={obsPreviewSandbox(theme)} title={`Preview of ${name}`} tabIndex={-1} />
      </div>
      {isKineticObsTheme(theme) && <AnimateButtons post={post} />}
    </LargeDialog>
  );
}

export function AnimateButtons({ post }: { post: (type: string) => void }) {
  return (
    <div className="bg-animate">
      <button type="button" className="app-btn" onClick={() => post("mce-kx-in")}><Play size={14} />Animate in</button>
      <button type="button" className="app-btn" onClick={() => post("mce-kx-out")}><RotateCcw size={14} />Animate out</button>
    </div>
  );
}

export function TickerPreviewDialog({ name, html, dockButton, onClose }: { name: string; html: string; dockButton?: ReactNode; onClose: () => void }) {
  return (
    <LargeDialog title={name} width={880} onClose={onClose} footer={dockButton}>
      <div className="bg-stage bg-stage--ticker">
        <iframe srcDoc={html} sandbox="allow-same-origin allow-scripts" title={`Preview of ${name}`} tabIndex={-1} />
      </div>
    </LargeDialog>
  );
}
