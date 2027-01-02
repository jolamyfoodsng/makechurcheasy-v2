"use client";

/**
 * Admin → Multi-View and countdowns: upload a zip with an HTML page, see it with its fields, and
 * send it to every church's Dock. The zip is opened here (src/lib/designPackage.ts).
 */
import { AlertTriangle, BookOpen, Download, Eye, FileUp, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminConfirm, AdminLoadError, AdminModal, AdminPage, AdminTableSkeleton, describeAdminError, formatAdminDate, useAdminToast } from "@/components/admin/AdminUi";
import { DesignPreview } from "@/components/admin/designs/DesignPreview";
import { readDesignFile, type Design, type DesignKind, type DesignPlan, type PackedDesign } from "@/lib/designPackage";

type Status = "active" | "hidden";
interface SavedDesign extends Omit<Design, "html" | "id"> { designId: string; status: Status; version: number; size: number; updatedAt: string }
interface Draft extends PackedDesign { file: File; status: Status; replaces?: SavedDesign }

const KINDS: Record<DesignKind, string> = { multiview: "Multi-View", countdown: "Countdown" };
const PLANS: Record<DesignPlan, string> = { basic: "Basic and Growth", growth: "Growth only" };
const planOptions = (Object.keys(PLANS) as DesignPlan[]).map((plan) => <option key={plan} value={plan}>{PLANS[plan]}</option>);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/admin/designs${path}`, { credentials: "include", headers: init?.body ? { "Content-Type": "application/json" } : undefined, ...init });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "The request failed. Please try again.");
  return body as T;
}

export default function AdminDesignsPage() {
  const { toasts, notify } = useAdminToast();
  const [designs, setDesigns] = useState<SavedDesign[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [words, setWords] = useState<Record<string, string>>({});
  const [publishError, setPublishError] = useState("");
  const [preview, setPreview] = useState<Design | null>(null);
  const [deleting, setDeleting] = useState<SavedDesign | null>(null);
  const [busy, setBusy] = useState("");
  const [showGuide, setShowGuide] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const replaces = useRef<SavedDesign | undefined>(undefined);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      setDesigns((await request<{ designs: SavedDesign[] }>("")).designs);
    } catch (error) {
      setLoadError(describeAdminError(error, undefined, "The designs failed to load"));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (name: string, work: () => Promise<void>) => {
    setBusy(name);
    try { await work(); } catch (error) { notify("error", error instanceof Error ? error.message : "That did not work. Please try again."); } finally { setBusy(""); }
  };

  const open = (file: File | undefined, kind?: DesignKind, old = replaces.current) => run("open", async () => {
    if (!file) return;
    replaces.current = undefined;
    const packed = await readDesignFile(file, old?.kind ?? kind);
    if (old) packed.design.name = old.name;
    if (packed.design.kind === "multiview") packed.design.plan = old?.plan ?? "growth";
    setDraft({ ...packed, file, status: old?.status ?? "active", replaces: old });
    setWords({});
    setPublishError("");
  });
  const choose = (old?: SavedDesign) => { replaces.current = old; fileRef.current?.click(); };

  const publish = async () => {
    if (!draft) return;
    setBusy("publish");
    setPublishError("");
    try {
      const { design } = await request<{ design: SavedDesign }>("", { method: "POST", body: JSON.stringify({ design: draft.design, status: draft.status, replaceId: draft.replaces?.designId }) });
      notify("success", design.status === "active" ? `"${design.name}" is published. Each app gets it the next time it is online.` : `"${design.name}" is saved, and hidden from churches.`);
      setDraft(null);
      await load();
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "The design was not published. Please try again.");
    } finally {
      setBusy("");
    }
  };

  const save = (design: SavedDesign, patch: { status?: Status; plan?: DesignPlan }) => run(design.designId, async () => {
    await request(`/${design.designId}`, { method: "PATCH", body: JSON.stringify(patch) });
    setDesigns((all) => all?.map((entry) => (entry.designId === design.designId ? { ...entry, ...patch } : entry)) ?? null);
  });

  const change = (patch: Partial<Design>) => draft && setDraft({ ...draft, design: { ...draft.design, ...patch } });

  return (
    <AdminPage
      title="Multi-View and countdowns"
      description="Upload your own HTML designs. They show in every church's Dock, with the fields you marked."
      actions={
        <>
          <button type="button" className="adm-btn" aria-expanded={showGuide} onClick={() => setShowGuide(!showGuide)}><BookOpen className="h-4 w-4" aria-hidden="true" /> How to make one</button>
          <button type="button" className="adm-btn adm-btn--primary" disabled={busy === "open"} onClick={() => choose()}><Upload className="h-4 w-4" aria-hidden="true" /> {busy === "open" ? "Opening…" : "Upload design"}</button>
        </>
      }
    >
      {toasts}
      <input ref={fileRef} type="file" accept=".zip,.html,.htm" className="hidden" aria-label="Choose a design to upload" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void open(file); }} />
      {showGuide && <Guide />}

      <div
        className={`adm-card ${dragging ? "outline-2 outline-dashed outline-[var(--mce-admin-accent)]" : ""}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
        onDrop={(event) => { event.preventDefault(); setDragging(false); replaces.current = undefined; void open(event.dataTransfer.files[0]); }}
      >
        {loadError ? <div className="p-4"><AdminLoadError what="designs" message={loadError} onRetry={() => void load()} /></div>
          : !designs ? <AdminTableSkeleton rows={4} columns={3} />
            : designs.length === 0 ? <div className="adm-empty">No designs yet. Drop a zip file here, or press Upload design.</div>
              : designs.map((design) => (
                <div key={design.designId} className={`flex flex-wrap items-center gap-3 border-b border-[var(--mce-admin-border)] px-4 py-3 last:border-b-0 ${busy === design.designId ? "opacity-60" : ""}`}>
                  <div className="min-w-0 flex-1 basis-60">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-[var(--mce-admin-text)]">{design.name}</strong>
                      <span className="adm-badge adm-badge--info">{KINDS[design.kind]}</span>
                    </div>
                    <p className="adm-hint !mt-0.5">
                      {[plural(design.fields.length, "field"), design.kind === "multiview" ? plural(design.cameras.length, "camera") : "", `version ${design.version}`, `${(design.size / 1e6).toFixed(1)} MB`, formatAdminDate(design.updatedAt)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {design.kind === "multiview" && (
                    <select className="adm-input !w-44" aria-label={`Plans that can use ${design.name}`} value={design.plan} disabled={Boolean(busy)} onChange={(event) => void save(design, { plan: event.target.value as DesignPlan })}>{planOptions}</select>
                  )}
                  <select className="adm-input !w-32" aria-label={`Who sees ${design.name}`} value={design.status} disabled={Boolean(busy)} onChange={(event) => void save(design, { status: event.target.value as Status })}>
                    <option value="active">Shown</option>
                    <option value="hidden">Hidden</option>
                  </select>
                  <div className="flex items-center gap-1">
                    <button type="button" className="adm-icon-btn" title="Preview" aria-label={`Preview ${design.name}`} disabled={Boolean(busy)} onClick={() => void run(design.designId, async () => setPreview((await request<{ design: Design }>(`/${design.designId}`)).design))}><Eye className="h-4 w-4" aria-hidden="true" /></button>
                    <button type="button" className="adm-icon-btn" title="Upload a new version" aria-label={`Upload a new version of ${design.name}`} disabled={Boolean(busy)} onClick={() => choose(design)}><FileUp className="h-4 w-4" aria-hidden="true" /></button>
                    <button type="button" className="adm-icon-btn !text-[var(--mce-admin-danger)]" title="Delete" aria-label={`Delete ${design.name}`} disabled={Boolean(busy)} onClick={() => setDeleting(design)}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                  </div>
                </div>
              ))}
      </div>

      <AdminModal
        open={draft !== null}
        size="xl"
        title={draft?.replaces ? `New version of ${draft.replaces.name}` : "Check your design"}
        description="This is how it looks. Type in the fields to try them; what you type here is not saved."
        onClose={() => setDraft(null)}
        dirty
        footer={
          <>
            {publishError && <p className="mr-auto text-sm text-[var(--mce-admin-danger)]" role="alert">{publishError}</p>}
            <button type="button" className="adm-btn" disabled={busy === "publish"} onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className="adm-btn adm-btn--primary" disabled={Boolean(busy) || !draft?.design.name.trim()} onClick={() => void publish()}>
              {busy === "publish" ? "Saving…" : draft?.status === "hidden" ? "Save hidden" : "Publish to all churches"}
            </button>
          </>
        }
      >
        {draft && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="min-w-0 space-y-3">
              <DesignPreview design={draft.design} words={words} />
              {draft.warnings.map((warning) => (
                <p key={warning} className="adm-banner adm-banner--warning !mb-0 break-words"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0">{warning}</span></p>
              ))}
            </div>
            <div className="min-w-0 space-y-4">
              <label className="block">
                <span className="adm-label">Name</span>
                <input className="adm-input" value={draft.design.name} maxLength={80} onChange={(event) => change({ name: event.target.value })} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="adm-label">Used for</span>
                  <select className="adm-input" value={draft.design.kind} disabled={Boolean(draft.replaces) || Boolean(busy)} onChange={(event) => void open(draft.file, event.target.value as DesignKind)}>
                    {(Object.keys(KINDS) as DesignKind[]).map((kind) => <option key={kind} value={kind}>{KINDS[kind]}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="adm-label">Churches</span>
                  <select className="adm-input" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as Status })}>
                    <option value="active">Shown</option>
                    <option value="hidden">Hidden</option>
                  </select>
                </label>
              </div>
              {draft.design.kind === "multiview" && (
                <label className="block">
                  <span className="adm-label">Plans that can use it</span>
                  <select className="adm-input" value={draft.design.plan} onChange={(event) => change({ plan: event.target.value as DesignPlan })}>{planOptions}</select>
                </label>
              )}
              {draft.design.fields.length > 0 && (
                <fieldset className="space-y-3 border-t border-[var(--mce-admin-border)] pt-4">
                  <legend className="sr-only">Fields</legend>
                  <p className="adm-label !mb-0">Fields churches can type in</p>
                  {draft.design.fields.map((field) => {
                    const input = { className: "adm-input", value: words[field.key] ?? field.sample, onChange: (event: { target: { value: string } }) => setWords({ ...words, [field.key]: event.target.value }) };
                    return (
                      <label key={field.key} className="block">
                        <span className="adm-hint !mt-0">{field.label}{field.required && " *"}</span>
                        {field.long ? <textarea rows={3} {...input} className="adm-input !h-auto" /> : <input {...input} />}
                      </label>
                    );
                  })}
                </fieldset>
              )}
              {draft.design.live.length > 0 && <p className="adm-hint">Filled by the app: {draft.design.live.join(", ")}</p>}
              {draft.design.cameras.length > 0 && <p className="adm-hint">Cameras: {draft.design.cameras.map((camera) => camera.label).join(", ")}</p>}
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal open={preview !== null} size="xl" title={preview?.name ?? "Preview"} onClose={() => setPreview(null)}>
        {preview && <DesignPreview design={preview} />}
      </AdminModal>

      <AdminConfirm
        open={deleting !== null}
        title="Delete design"
        consequences={["Churches no longer see it in the Dock.", "A church that already uses it keeps its copy until it chooses another design.", "This cannot be undone. Upload the zip again to bring it back."]}
        target={deleting?.name}
        confirmLabel="Delete design"
        tone="danger"
        busy={busy === deleting?.designId}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && void run(deleting.designId, async () => { await request(`/${deleting.designId}`, { method: "DELETE" }); setDeleting(null); await load(); })}
      />
    </AdminPage>
  );
}

const Code = ({ children }: { children: string }) => <code className="adm-code">{children}</code>;

function Guide() {
  return (
    <section className="adm-card mb-5 space-y-4 p-5 text-sm text-[var(--mce-admin-text-secondary)]" aria-label="How to make a design">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto">Start from a working example: download it, change it, zip it and upload it.</p>
        <a className="adm-btn adm-btn--sm" href="/design-samples/multiview-sample.zip" download><Download className="h-4 w-4" aria-hidden="true" /> Multi-View example</a>
        <a className="adm-btn adm-btn--sm" href="/design-samples/countdown-sample.zip" download><Download className="h-4 w-4" aria-hidden="true" /> Countdown example</a>
      </div>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Make a page called <Code>index.html</Code> that is 1920 by 1080 pixels. Put its pictures, fonts and styles in the same zip.</li>
        <li>Mark words people can change: <Code>{'<h1 data-field="speaker-name">John Adeyemi</h1>'}</Code>. Give the element a width, and long words become smaller to fit. Add <Code>data-long</Code> for several lines.</li>
        <li>Multi-View: mark each camera: <Code>{'<div data-camera="Main camera"></div>'}</Code>. Round corners and circles are kept. To draw over a camera, add <Code>{'data-layer="behind"'}</Code> and leave that part of the page see-through.</li>
        <li>Multi-View: for live words, use <Code>bible-text</Code>, <Code>bible-reference</Code>, <Code>worship-lyrics</Code>, <Code>worship-title</Code>, <Code>notes-heading</Code> or <Code>notes-text</Code> as the field name.</li>
        <li>Countdown: use <Code>{'data-field="time"'}</Code>, or <Code>hours</Code>, <Code>minutes</Code> and <Code>seconds</Code> apart. <Code>status</Code> shows the overtime words. In CSS, <Code>{"html[data-state]"}</Code> is running, warning, danger, over or paused, and <Code>var(--progress)</Code> goes from 0 to 1.</li>
      </ol>
      <p>To set the order and names of the fields, add a <Code>fields.json</Code> to the zip: <Code>{'[{ "key": "speaker-name", "label": "Speaker", "required": true }]'}</Code></p>
    </section>
  );
}
