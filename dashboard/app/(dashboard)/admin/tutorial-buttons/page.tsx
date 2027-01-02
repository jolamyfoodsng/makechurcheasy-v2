"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Save } from "lucide-react";
import { AdminLoadError, AdminPage, AdminTableSkeleton, describeAdminError, useAdminToast } from "@/components/admin/AdminUi";
import { isHttpsLink, type TutorialPageButton } from "./links";

const API = "/api/admin/tutorial-buttons";

async function request(init?: RequestInit): Promise<TutorialPageButton[]> {
  const res = await fetch(API, { credentials: "include", cache: "no-store", ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(body.pages)) throw new Error(describeAdminError(body.error, res.status));
  return body.pages;
}

/** The "Watch tutorial" button at the top right of each desktop app page: its link and on/off switch. */
export default function TutorialButtonsPage() {
  const { notify, toasts } = useAdminToast();
  const [saved, setSaved] = useState<TutorialPageButton[] | null>(null);
  const [pages, setPages] = useState<TutorialPageButton[]>([]);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  const show = (next: TutorialPageButton[]) => {
    setSaved(next);
    setPages(next);
  };

  const load = useCallback(async () => {
    setLoadError("");
    try {
      show(await request());
    } catch (error) {
      setLoadError(describeAdminError(error));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const changed = useMemo(
    () => pages.filter((page) => {
      const before = saved?.find((entry) => entry.key === page.key);
      return before && (before.enabled !== page.enabled || before.url !== page.url.trim());
    }),
    [pages, saved],
  );
  const hasBadLink = changed.some((page) => !isHttpsLink(page.url));

  useEffect(() => {
    if (!changed.length) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed.length]);

  const edit = (key: string, patch: Partial<TutorialPageButton>) =>
    setPages((current) => current.map((page) => (page.key === key ? { ...page, ...patch } : page)));

  const save = async () => {
    setSaving(true);
    try {
      show(await request({
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pages: Object.fromEntries(changed.map(({ key, enabled, url }) => [key, { enabled, url: url.trim() }])) }),
      }));
      notify("success", "Saved. Apps that are online pick this up within 30 minutes, or when they are next opened.");
    } catch (error) {
      notify("error", describeAdminError(error));
    } finally {
      setSaving(false);
    }
  };

  const groups = [...new Set(pages.map((page) => page.group))];

  return (
    <AdminPage
      title="Tutorial buttons"
      description="The “Watch tutorial” button at the top right of each page in the desktop app. A page with no link shows no button."
      actions={
        <button
          type="button"
          className="adm-btn adm-btn--primary whitespace-nowrap max-sm:!h-10"
          disabled={saving || !changed.length || hasBadLink}
          onClick={() => void save()}
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {saving ? "Saving…" : changed.length ? `Save ${changed.length} change${changed.length === 1 ? "" : "s"}` : "Save changes"}
        </button>
      }
    >
      {toasts}
      {loadError ? (
        <AdminLoadError what="tutorial buttons" message={loadError} onRetry={() => void load()} />
      ) : !saved ? (
        <section className="adm-card"><AdminTableSkeleton rows={8} columns={3} /></section>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <section key={group} className="adm-card" aria-label={group}>
              <div className="adm-card__head"><h2 className="adm-card__title">{group}</h2></div>
              <ul className="divide-y divide-[var(--mce-admin-border)]">
                {pages.filter((page) => page.group === group).map((page) => (
                  <PageRow key={page.key} page={page} disabled={saving} onChange={(patch) => edit(page.key, patch)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </AdminPage>
  );
}

function PageRow({ page, disabled, onChange }: { page: TutorialPageButton; disabled: boolean; onChange: (patch: Partial<TutorialPageButton>) => void }) {
  const id = `tutorial-link-${page.key}`;
  const link = page.url.trim();
  const bad = !isHttpsLink(link);
  const status = !page.enabled ? "Off" : link && !bad ? "Showing" : "No link yet";
  return (
    <li className="grid items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[180px_minmax(0,1fr)_150px]">
      <label htmlFor={id} className="text-[13px] font-semibold">{page.label}</label>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <input
            id={id}
            type="url"
            inputMode="url"
            className="adm-input max-sm:!h-10"
            value={page.url}
            disabled={disabled}
            placeholder="https://youtu.be/..."
            aria-invalid={bad}
            aria-describedby={bad ? `${id}-error` : undefined}
            onChange={(event) => onChange({ url: event.target.value })}
          />
          {link && !bad && (
            <a className="adm-icon-btn shrink-0" href={link} target="_blank" rel="noreferrer" title="Open link" aria-label={`Open the ${page.label} link`}>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
        </div>
        {bad && <p id={`${id}-error`} className="mt-1 text-xs text-[var(--mce-admin-danger)]">Enter a full link that starts with https://</p>}
      </div>
      <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[13px] sm:min-h-8">
        <input
          type="checkbox"
          role="switch"
          className="h-[18px] w-[18px] shrink-0 accent-[var(--mce-admin-accent)]"
          checked={page.enabled}
          disabled={disabled}
          aria-label={`Show the button on ${page.label}`}
          onChange={(event) => onChange({ enabled: event.target.checked })}
        />
        <span className={status === "Showing" ? "" : "text-[var(--mce-admin-text-muted)]"}>{status}</span>
      </label>
    </li>
  );
}
