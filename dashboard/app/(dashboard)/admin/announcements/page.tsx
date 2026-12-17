"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Megaphone, Plus, RefreshCw, Search } from "lucide-react";
import {
  AdminConfirm,
  AdminLoadError,
  AdminPage,
  AdminTableSkeleton,
  AdminTabs,
  describeAdminError,
  useAdminToast,
} from "@/components/admin/AdminUi";
import type {
  Announcement,
  AnnouncementAudience,
  AnnouncementForm,
  AnnouncementInsights,
  FilterStatus,
  RangeKey,
} from "./types";
import {
  AUDIENCES,
  audienceLabel,
  RANGE_API_MAP,
  announcementToForm,
  clickRate,
  createDefaultForm,
  effectiveStatus,
  formToPayload,
} from "./types";
import { AnnouncementCard } from "./components/AnnouncementCard";
import { AnnouncementStudioModal } from "./components/AnnouncementStudioModal";
import { AnnouncementPreviewModal } from "./components/AnnouncementPreviewModal";
import { AnnouncementAnalytics } from "./components/AnnouncementAnalytics";

const STATUS_TABS: Array<{ key: FilterStatus; label: string }> = [
  { key: "all", label: "All" },
  { key: "active", label: "Live" },
  { key: "scheduled", label: "Scheduled" },
  { key: "paused", label: "Paused" },
  { key: "draft", label: "Drafts" },
  { key: "ended", label: "Ended" },
];

export default function AdminAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [insights, setInsights] = useState<AnnouncementInsights | null>(null);
  const [view, setView] = useState<"list" | "overview">("list");
  const [range, setRange] = useState<RangeKey>("30d");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { toasts, notify } = useAdminToast();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [launchTarget, setLaunchTarget] = useState<{ announcement: Announcement; mode: "launch" | "again" } | null>(null);

  const [showEditor, setShowEditor] = useState(false);
  const [previewItem, setPreviewItem] = useState<Announcement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AnnouncementForm>(createDefaultForm);
  const [submitting, setSubmitting] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
  const [filterAudience, setFilterAudience] = useState<"all" | AnnouncementAudience>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function load(manual = false) {
    if (manual) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/admin/announcements?range=${RANGE_API_MAP[range]}`, { credentials: "include" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(describeAdminError(body.error, res.status, "Announcements failed to load"));
      setAnnouncements(body.announcements || []);
      setInsights(body.insights || null);
    } catch (error) {
      const message = describeAdminError(error, undefined, "Announcements failed to load");
      setLoadError(message);
      if (manual) notify("error", message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  // The detail page links here with ?edit=<id> to open the editor.
  const editHandled = useRef(false);
  useEffect(() => {
    if (editHandled.current || loading) return;
    const id = new URLSearchParams(window.location.search).get("edit");
    if (!id) {
      editHandled.current = true;
      return;
    }
    const target = announcements.find((announcement) => announcement._id === id);
    if (!target) return;
    editHandled.current = true;
    setEditingId(target._id);
    setForm(announcementToForm(target));
    setShowEditor(true);
    window.history.replaceState(null, "", "/admin/announcements");
  }, [loading, announcements]);

  function updateForm(patch: Partial<AnnouncementForm>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  async function uploadImage(file: File) {
    const supported =
      ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) ||
      /\.(png|jpe?g|webp|gif)$/i.test(file.name);
    if (!supported) {
      notify("error", "Choose a PNG, JPG, WebP or GIF image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify("error", "That image is over 5 MB.");
      return;
    }
    setImageUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("type", "announcements");
      const res = await fetch("/api/upload", { method: "POST", credentials: "include", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
      updateForm({ imageUrl: data.url });
    } catch (error) {
      notify("error", describeAdminError(error, undefined, "Upload failed"));
    } finally {
      setImageUploading(false);
    }
  }

  function openCreate() {
    setEditingId(null);
    setForm(createDefaultForm());
    setShowEditor(true);
  }

  function openEdit(announcement: Announcement) {
    setEditingId(announcement._id);
    setForm(announcementToForm(announcement));
    setShowEditor(true);
  }

  async function save(status: "draft" | "active" | "scheduled") {
    const payload: Record<string, unknown> = formToPayload(form, status);
    if (status === "active") payload.publishAt = new Date().toISOString();

    setSubmitting(true);
    try {
      const url = editingId ? `/api/admin/announcements/${editingId}` : "/api/admin/announcements";
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Failed to save announcement");
      notify("success", status === "active" ? "Announcement published." : status === "scheduled" ? "Announcement scheduled." : "Draft saved.");
      setShowEditor(false);
      setEditingId(null);
      await load();
    } catch (error) {
      // Re-thrown to the editor, which shows it next to the Publish button.
      notify("error", describeAdminError(error, undefined, "Failed to save announcement"));
    } finally {
      setSubmitting(false);
    }
  }

  async function withBusy(id: string, task: () => Promise<void>) {
    setBusyIds((prev) => new Set(prev).add(id));
    try {
      await task();
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function patchAnnouncement(
    id: string,
    patch: Record<string, unknown>,
    success: string,
    undoPatch?: Record<string, unknown>,
  ) {
    await withBusy(id, async () => {
      try {
        const res = await fetch(`/api/admin/announcements/${id}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Failed to update announcement");
        notify("success", success, undoPatch ? { label: "Undo", onClick: () => void patchAnnouncement(id, undoPatch, "Change undone.") } : undefined);
        await load();
      } catch (error) {
        notify("error", describeAdminError(error, undefined, "Failed to update announcement"));
      }
    });
  }

  async function createCopy(announcement: Announcement, status: "draft" | "active") {
    const form = announcementToForm(announcement);
    const payload = formToPayload(
      { ...form, title: status === "draft" ? `${announcement.title} (copy)` : announcement.title },
      status,
    );
    const res = await fetch("/api/admin/announcements", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        publishAt: new Date().toISOString(),
        expiresAt: status === "active" ? null : payload.expiresAt,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Failed to copy announcement");
  }

  async function duplicate(announcement: Announcement) {
    await withBusy(announcement._id, async () => {
      try {
        await createCopy(announcement, "draft");
        notify("success", "Copied as a draft.");
        await load();
      } catch (error) {
        notify("error", describeAdminError(error, undefined, "Failed to copy"));
      }
    });
  }

  async function runAgain(announcement: Announcement) {
    await withBusy(announcement._id, async () => {
      try {
        await createCopy(announcement, "active");
        notify("success", "Announcement is live again.");
        await load();
      } catch (error) {
        notify("error", describeAdminError(error, undefined, "Failed to run again"));
      }
    });
  }

  const counts = useMemo(() => {
    const result: Record<FilterStatus, number> = { all: announcements.length, active: 0, scheduled: 0, paused: 0, draft: 0, ended: 0 };
    for (const announcement of announcements) {
      const status = effectiveStatus(announcement);
      if (status in result) result[status] += 1;
    }
    return result;
  }, [announcements]);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return announcements.filter((announcement) => {
      if (filterStatus !== "all" && effectiveStatus(announcement) !== filterStatus) return false;
      if (filterAudience !== "all" && announcement.audience !== filterAudience) return false;
      if (!query) return true;
      return (
        announcement.title.toLowerCase().includes(query) ||
        announcement.message.toLowerCase().includes(query) ||
        Boolean(announcement.offerCode && announcement.offerCode.toLowerCase().includes(query))
      );
    });
  }, [announcements, filterStatus, filterAudience, searchQuery]);

  const totalViews = announcements.reduce((sum, a) => sum + (a.metrics?.shown ?? 0), 0);
  const totalClicks = announcements.reduce((sum, a) => sum + (a.metrics?.clicked ?? 0), 0);
  const filtersActive = filterStatus !== "all" || filterAudience !== "all" || searchQuery.trim() !== "";

  const launchAudience = launchTarget ? audienceLabel(launchTarget.announcement.audience) : "";
  const launchEmails = launchTarget?.announcement.targetEmails?.length ?? 0;

  return (
    <AdminPage
      title="Announcements"
      description="Messages shown to users inside the desktop app and the web dashboard."
      actions={
        <>
          <button
            type="button"
            className="adm-icon-btn"
            onClick={() => void load(true)}
            disabled={refreshing || loading}
            aria-label="Refresh announcements"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New announcement
          </button>
        </>
      }
    >
      {toasts}

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Live now", value: counts.active.toLocaleString() },
          { label: "Scheduled", value: counts.scheduled.toLocaleString() },
          { label: "Total views", value: totalViews.toLocaleString() },
          { label: "Click rate", value: clickRate(totalClicks, totalViews), sub: `${totalClicks.toLocaleString()} clicks` },
        ].map((stat) => (
          <div key={stat.label} className="adm-card px-4 py-3.5">
            <div className="adm-stat__label">{stat.label}</div>
            <div className="adm-stat__value">
              {stat.value}
              {stat.sub ? <span className="ml-2 text-[12px] font-normal text-[var(--mce-admin-text-muted)]">{stat.sub}</span> : null}
            </div>
          </div>
        ))}
      </section>

      <div className="mb-5">
        <AdminTabs
          label="Announcements view"
          idPrefix="ann-view"
          value={view}
          onChange={setView}
          tabs={[
            { id: "list", label: "Announcements" },
            { id: "overview", label: "Overview" },
          ]}
        />
      </div>

      {view === "overview" ? (
        <AnnouncementAnalytics insights={insights} range={range} onRangeChange={setRange} />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="adm-seg flex-wrap" role="group" aria-label="Filter by status">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={filterStatus === tab.key}
                  className={`adm-seg__item ${filterStatus === tab.key ? "adm-seg__item--active" : ""}`}
                  onClick={() => setFilterStatus(tab.key)}
                >
                  {tab.label}
                  <span className="ml-1.5 text-[var(--mce-admin-text-muted)]">{counts[tab.key]}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by audience"
                value={filterAudience}
                onChange={(event) => setFilterAudience(event.target.value as "all" | AnnouncementAudience)}
                className="adm-input !h-9 !w-auto"
              >
                <option value="all">All audiences</option>
                {AUDIENCES.map((audience) => (
                  <option key={audience.value} value={audience.value}>
                    {audience.label}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mce-admin-text-muted)]" />
                <input
                  ref={searchRef}
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search"
                  aria-label="Search announcements"
                  className="adm-input !h-9 !w-56 !pl-9"
                />
              </div>
            </div>
          </div>

          <div className="adm-card overflow-hidden">
            {loading ? (
              <AdminTableSkeleton rows={6} columns={6} />
            ) : loadError ? (
              <div className="p-4">
                <AdminLoadError what="announcements" message={loadError} onRetry={() => void load()} />
              </div>
            ) : filtered.length === 0 ? (
              <div className="adm-empty">
                <Megaphone className="mx-auto mb-3 h-6 w-6" aria-hidden="true" />
                <div className="text-[var(--mce-admin-text)]">{filtersActive ? "Nothing matches these filters" : "No announcements yet"}</div>
                <div className="mt-1">
                  {filtersActive ? "Try a different status, audience or search." : "Create one to show a message to your users."}
                </div>
                {!filtersActive && (
                  <button type="button" className="adm-btn adm-btn--primary mt-4" onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    New announcement
                  </button>
                )}
              </div>
            ) : (
              <div className="adm-tablewrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">Announcement</th>
                      <th scope="col">Status</th>
                      <th scope="col">Where</th>
                      <th scope="col" className="adm-num">Views</th>
                      <th scope="col" className="adm-num">Clicks</th>
                      <th scope="col">Date</th>
                      <th scope="col"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((announcement) => (
                      <AnnouncementCard
                        key={announcement._id}
                        announcement={announcement}
                        onEdit={openEdit}
                        onDuplicate={duplicate}
                        onArchive={(a) =>
                          patchAnnouncement(a._id, { status: "archived" }, `Archived "${a.title}". It no longer shows to users.`, { status: a.status })
                        }
                        onStop={(id) => patchAnnouncement(id, { status: "paused" }, "Announcement paused.")}
                        onRestart={(id) =>
                          patchAnnouncement(id, { status: "active", publishAt: new Date().toISOString() }, "Announcement resumed.")
                        }
                        onStartNow={(id) => {
                          const target = announcements.find((item) => item._id === id);
                          if (target) setLaunchTarget({ announcement: target, mode: "launch" });
                        }}
                        onRunAgain={(a) => setLaunchTarget({ announcement: a, mode: "again" })}
                        onPreview={setPreviewItem}
                        isBusy={busyIds.has(announcement._id)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {!loading && filtered.length > 0 && (
            <p className="mt-3 text-[12px] text-[var(--mce-admin-text-muted)]">
              Click an announcement to see who viewed and clicked it.
            </p>
          )}
        </>
      )}

      <AnnouncementPreviewModal announcement={previewItem} onClose={() => setPreviewItem(null)} />

      {showEditor && (
        <AnnouncementStudioModal
          editingId={editingId}
          form={form}
          submitting={submitting}
          imageUploading={imageUploading}
          onClose={() => {
            setShowEditor(false);
            setEditingId(null);
          }}
          onError={(message) => notify("error", message)}
          onUpdateForm={updateForm}
          onSave={save}
          onUploadImage={uploadImage}
        />
      )}

      <AdminConfirm
        open={Boolean(launchTarget)}
        title={launchTarget?.mode === "again" ? "Run this announcement again" : "Launch this announcement now"}
        consequences={[
          "It goes live immediately, without waiting for the schedule.",
          `Audience: ${launchAudience}${launchEmails ? ` (limited to ${launchEmails.toLocaleString()} listed email${launchEmails === 1 ? "" : "s"})` : ""}. The number of people reached is not known in advance.`,
          "You can pause it afterwards, but anyone who has already seen it keeps having seen it.",
        ]}
        target={launchTarget?.announcement.title}
        confirmLabel={launchTarget?.mode === "again" ? "Run again" : "Launch now"}
        busy={launchTarget ? busyIds.has(launchTarget.announcement._id) : false}
        onCancel={() => setLaunchTarget(null)}
        onConfirm={() => {
          const current = launchTarget;
          if (!current) return;
          setLaunchTarget(null);
          if (current.mode === "again") void runAgain(current.announcement);
          else void patchAnnouncement(current.announcement._id, { status: "active", publishAt: new Date().toISOString() }, "Announcement launched.");
        }}
      />
    </AdminPage>
  );
}
