"use client";

import { mergeImportedVideos, pickImportTarget } from "./importTarget";
import AutoSyncCard from "./AutoSyncCard";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Video,
  Youtube,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminConfirm, AdminLoadError, AdminModal, AdminPage, describeAdminError, useAdminToast } from "@/components/admin/AdminUi";

type Release = "current" | "legacy";

type VideoItem = {
  videoId: string;
  title: string;
  description: string;
  youtubeUrl: string;
  thumbnailUrl: string;
  duration: string;
  tags: string[];
  release: Release;
  featured: boolean;
  enabled: boolean;
  sortOrder: number;
};

type TutorialPlaylist = {
  playlistId: string;
  youtubePlaylistUrl?: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  category: string;
  tags: string[];
  featured: boolean;
  enabled: boolean;
  sortOrder: number;
  videos: VideoItem[];
  updatedAt?: string;
};

type FormState = Omit<TutorialPlaylist, "tags" | "videos"> & {
  youtubePlaylistUrl?: string;
  tags: string;
  videos: Array<Omit<VideoItem, "tags"> & { tags: string }>;
};

/** 40px targets on phones; the desktop keeps the admin's usual button height. */
const btnSize = "whitespace-nowrap max-sm:!h-10";
const iconSize = "shrink-0 max-sm:!h-10 max-sm:!w-10";

function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[13px] sm:min-h-8">
      <input type="checkbox" className="h-[18px] w-[18px] shrink-0 accent-[var(--mce-admin-accent)]" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {children}
    </label>
  );
}

function blankVideo(sortOrder = 0): FormState["videos"][number] {
  return {
    videoId: "",
    title: "",
    description: "",
    youtubeUrl: "",
    thumbnailUrl: "",
    duration: "",
    tags: "",
    release: "current",
    featured: false,
    enabled: true,
    sortOrder,
  };
}

function blankForm(): FormState {
  return {
    playlistId: "",
    youtubePlaylistUrl: "",
    title: "",
    description: "",
    thumbnailUrl: "",
    category: "Getting started",
    tags: "",
    featured: false,
    enabled: true,
    sortOrder: 0,
    videos: [blankVideo()],
  };
}

function playlistToForm(playlist: TutorialPlaylist): FormState {
  return {
    ...playlist,
    youtubePlaylistUrl: playlist.youtubePlaylistUrl || "",
    tags: playlist.tags.join(", "),
    videos: playlist.videos.map((video) => ({
      ...video,
      thumbnailUrl: video.thumbnailUrl || "",
      duration: video.duration || "",
      tags: video.tags.join(", "),
    })),
  };
}

function makePayload(form: FormState) {
  return {
    ...form,
    playlistId: form.playlistId.trim(),
    youtubePlaylistUrl: form.youtubePlaylistUrl?.trim() || undefined,
    title: form.title.trim(),
    description: form.description.trim(),
    thumbnailUrl: form.thumbnailUrl.trim(),
    category: form.category.trim(),
    tags: form.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    videos: form.videos.map((video, index) => ({
      ...video,
      videoId: video.videoId.trim(),
      title: video.title.trim(),
      description: video.description.trim(),
      youtubeUrl: video.youtubeUrl.trim(),
      thumbnailUrl: video.thumbnailUrl.trim(),
      duration: video.duration.trim(),
      tags: video.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      sortOrder: Number.isFinite(Number(video.sortOrder)) ? Number(video.sortOrder) : index,
    })),
  };
}

export default function AdminTutorialsPage() {
  const [playlists, setPlaylists] = useState<TutorialPlaylist[]>([]);
  const [form, setForm] = useState<FormState>(() => blankForm());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toasts, notify } = useAdminToast();
  const setToast = (item: { type: "success" | "error"; message: string }) => notify(item.type, item.message);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // YouTube Playlist Import State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importCategory, setImportCategory] = useState("Getting started");
  const [importing, setImporting] = useState(false);

  /** The form as last loaded or saved; anything different is an unsaved edit. */
  const [baseline, setBaseline] = useState(() => JSON.stringify(blankForm()));
  const dirty = JSON.stringify(form) !== baseline;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const opened = useRef(false);
  const [discard, setDiscard] = useState<{ run: () => void } | null>(null);
  const [openVideo, setOpenVideo] = useState<number | null>(null);

  const openForm = (next: FormState, id: string | null) => {
    setSelectedId(id);
    setForm(next);
    setBaseline(JSON.stringify(next));
    setOpenVideo(null);
  };

  const unlessDirty = (run: () => void) => {
    if (dirtyRef.current) setDiscard({ run });
    else run();
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/admin/tutorial-playlists", { credentials: "include" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Failed to load tutorials");
      const list: TutorialPlaylist[] = Array.isArray(body.playlists) ? body.playlists : [];
      setPlaylists(list);
      // Keep the open form current (so publishing can't undo a sync), unless it has unsaved edits.
      const current = list.find((p) => p.playlistId === selectedRef.current) ?? (opened.current ? undefined : list[0]);
      opened.current = true;
      if (current && !dirtyRef.current) openForm(playlistToForm(current), current.playlistId);
    } catch (error) {
      setLoadError(describeAdminError(error, undefined, "Tutorials failed to load"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const updateVideo = <K extends keyof FormState["videos"][number]>(
    index: number,
    key: K,
    value: FormState["videos"][number][K]
  ) => {
    setForm((current) => ({
      ...current,
      videos: current.videos.map((video, videoIndex) =>
        videoIndex === index ? { ...video, [key]: value } : video
      ),
    }));
  };

  const selectPlaylist = (playlist: TutorialPlaylist) => {
    if (playlist.playlistId === selectedId) return;
    unlessDirty(() => openForm(playlistToForm(playlist), playlist.playlistId));
  };

  const createPlaylist = () => unlessDirty(() => openForm(blankForm(), null));

  // Import directly from a YouTube Playlist Link
  const importFromYouTube = async (urlOverride?: string) => {
    const targetUrl = (urlOverride || importUrl).trim();
    if (!targetUrl) {
      setToast({ type: "error", message: "Please paste a YouTube playlist link" });
      return;
    }

    setImporting(true);
    try {
      const res = await fetch("/api/admin/tutorial-playlists/import-youtube", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to import YouTube playlist");

      const pl = data.playlist;
      if (!pl || !Array.isArray(pl.videos) || pl.videos.length === 0) {
        throw new Error("No videos found in this YouTube playlist");
      }

      // "Sync latest" refreshes the open playlist; an import never replaces a different one.
      const target = urlOverride
        ? ({ kind: "current" } as const)
        : pickImportTarget(pl, playlists, { selectedId, youtubePlaylistUrl: form.youtubePlaylistUrl });
      const incoming: FormState["videos"] = pl.videos.map((v: VideoItem, index: number) => ({
        ...blankVideo(index),
        videoId: v.videoId,
        title: v.title,
        description: v.description || "",
        youtubeUrl: v.youtubeUrl,
        thumbnailUrl: v.thumbnailUrl || "",
        duration: v.duration || "",
      }));
      const fill = (current: FormState): FormState => ({
        ...current,
        playlistId: current.playlistId || pl.playlistId,
        youtubePlaylistUrl: pl.youtubePlaylistUrl,
        title: current.title || pl.title,
        description: current.description || pl.description,
        thumbnailUrl: current.thumbnailUrl || pl.thumbnailUrl,
        category: current.category || importCategory || "Getting started",
        videos: mergeImportedVideos(current.videos, incoming),
      });

      if (target.kind === "current") {
        setForm(fill);
      } else {
        // Another playlist takes over the editor, so ask first if this one has unsaved edits.
        unlessDirty(() => {
          const base = target.kind === "existing" ? playlistToForm(target.playlist) : { ...blankForm(), category: importCategory };
          openForm(base, target.kind === "existing" ? target.playlist.playlistId : null);
          setForm(fill(base));
        });
      }

      setShowImportModal(false);
      setImportUrl("");
      setToast({
        type: "success",
        message:
          target.kind === "new"
            ? `Loaded ${pl.videos.length} videos as a new playlist. Click "Publish changes" to add it.`
            : `Loaded from YouTube. Your existing videos are unchanged and new ones are at the end. Click "Publish changes" to save.`,
      });
    } catch (error) {
      setToast({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to import YouTube playlist",
      });
    } finally {
      setImporting(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = makePayload(form);
      if (!payload.title) throw new Error("Playlist title is required");
      if (payload.videos.length === 0) {
        throw new Error("Please add at least one video or import from YouTube");
      }
      if (payload.videos.some((video) => !video.title || !video.youtubeUrl)) {
        throw new Error("Every video needs a title and YouTube URL");
      }

      const endpoint = selectedId
        ? `/api/admin/tutorial-playlists/${encodeURIComponent(selectedId)}`
        : "/api/admin/tutorial-playlists";

      const response = await fetch(endpoint, {
        method: selectedId ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playlist: payload }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Failed to save tutorial playlist");

      const saved = body.playlist as TutorialPlaylist;
      setPlaylists((current) =>
        [...current.filter((playlist) => playlist.playlistId !== saved.playlistId), saved].sort(
          (left, right) =>
            Number(right.featured) - Number(left.featured) ||
            left.sortOrder - right.sortOrder ||
            left.title.localeCompare(right.title)
        )
      );
      openForm(playlistToForm(saved), saved.playlistId);
      setToast({
        type: "success",
        message: "Tutorial playlist published to the desktop app and dashboard.",
      });
    } catch (error) {
      setToast({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to save tutorial playlist",
      });
    } finally {
      setSaving(false);
    }
  };

  const deletePlaylist = async (playlistIdToDelete?: string) => {
    const targetId = playlistIdToDelete || selectedId;
    if (!targetId) return;

    const targetPlaylist = playlists.find((p) => p.playlistId === targetId);
    const title = targetPlaylist?.title || "this playlist";

    setSaving(true);
    try {
      const response = await fetch(
        `/api/admin/tutorial-playlists/${encodeURIComponent(targetId)}?permanent=true`,
        { method: "DELETE", credentials: "include" }
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Failed to delete tutorial playlist");

      setPlaylists((current) => current.filter((p) => p.playlistId !== targetId));
      if (selectedId === targetId) {
        openForm(blankForm(), null);
      }
      setDeleteId(null);
      setToast({ type: "success", message: `Playlist "${title}" deleted.` });
    } catch (error) {
      setToast({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to delete tutorial playlist",
      });
    } finally {
      setSaving(false);
    }
  };

  const moveVideo = (index: number, to: number) => {
    setForm((current) => {
      const videos = [...current.videos];
      [videos[index], videos[to]] = [videos[to], videos[index]];
      return { ...current, videos: videos.map((item, order) => ({ ...item, sortOrder: order })) };
    });
    setOpenVideo((open) => (open === index ? to : open === to ? index : open));
  };

  const removeVideo = (index: number) => {
    setForm((current) => ({ ...current, videos: current.videos.filter((_item, i) => i !== index) }));
    setOpenVideo(null);
  };

  const addVideo = () => {
    setOpenVideo(form.videos.length);
    setForm((current) => ({ ...current, videos: [...current.videos, blankVideo(current.videos.length)] }));
  };

  const field = (label: React.ReactNode, key: "title" | "category" | "youtubePlaylistUrl" | "thumbnailUrl" | "tags", placeholder: string) => (
    <label className="block min-w-0">
      <span className="adm-label">{label}</span>
      <input className="adm-input" value={form[key] || ""} onChange={(event) => update(key, event.target.value)} placeholder={placeholder} />
    </label>
  );

  return (
    <AdminPage
      title="Tutorials"
      description="The video playlists churches see in the desktop app and dashboard."
      wide
      actions={
        <>
          <button type="button" className={cn("adm-btn adm-btn--ghost", btnSize)} onClick={() => void load()}>
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} aria-hidden="true" /> Refresh
          </button>
          <button type="button" className={cn("adm-btn", btnSize)} onClick={createPlaylist}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New playlist
          </button>
          <button type="button" className={cn("adm-btn", btnSize)} onClick={() => setShowImportModal(true)}>
            <Youtube className="h-4 w-4" aria-hidden="true" /> Import from YouTube
          </button>
        </>
      }
    >
      {toasts}
      <div className="space-y-4">
        <AutoSyncCard onSynced={() => void load()} />

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="adm-card min-w-0">
            <div className="adm-card__head">
              <h2 className="adm-card__title">Playlists</h2>
              <span className="adm-badge">{playlists.length}</span>
            </div>
            <div className="p-2">
              {loading && !playlists.length ? (
                <div role="status" className="flex min-h-24 items-center justify-center gap-2 text-[13px] text-[var(--mce-admin-text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading playlists
                </div>
              ) : loadError ? (
                <AdminLoadError what="playlists" message={loadError} onRetry={() => void load()} />
              ) : playlists.length ? (
                <ul className="space-y-1">
                  {playlists.map((playlist) => (
                    <li
                      key={playlist.playlistId}
                      className={cn(
                        "flex items-center gap-1 rounded-lg pr-1",
                        selectedId === playlist.playlistId ? "bg-[var(--mce-admin-accent-soft)]" : "hover:bg-[var(--mce-admin-surface-raised)]",
                      )}
                    >
                      <button type="button" className="min-w-0 flex-1 px-3 py-2.5 text-left" aria-pressed={selectedId === playlist.playlistId} onClick={() => selectPlaylist(playlist)}>
                        <span className="line-clamp-2 text-[13px] font-semibold">{playlist.title}</span>
                        <span className="mt-0.5 block text-xs text-[var(--mce-admin-text-secondary)]">
                          {playlist.videos.length} video{playlist.videos.length === 1 ? "" : "s"} · {playlist.category}
                          {playlist.enabled ? "" : " · Hidden"}
                        </span>
                      </button>
                      <button type="button" className={cn("adm-icon-btn", iconSize)} onClick={() => setDeleteId(playlist.playlistId)} title="Delete playlist" aria-label={`Delete playlist ${playlist.title}`}>
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-8 text-center text-[13px] text-[var(--mce-admin-text-secondary)]">
                  No playlists yet. Use <strong>Import from YouTube</strong> to add your first one.
                </p>
              )}
            </div>
          </aside>

          <section className="adm-card min-w-0">
            <div className="adm-card__head flex-wrap">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h2 className="adm-card__title">{selectedId ? "Edit playlist" : "New playlist"}</h2>
                {dirty && <span className="adm-badge adm-badge--warning">Unsaved changes</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedId && (
                  <button type="button" className={cn("adm-btn adm-btn--danger", btnSize)} disabled={saving} onClick={() => setDeleteId(selectedId)}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
                  </button>
                )}
                <button type="button" className={cn("adm-btn adm-btn--primary", btnSize)} disabled={saving || importing} onClick={() => void save()}>
                  <Save className="h-4 w-4" aria-hidden="true" /> {saving ? "Saving…" : "Publish changes"}
                </button>
              </div>
            </div>

            <div className="space-y-4 p-4">
              <div className="grid gap-4 md:grid-cols-2">
                {field("Playlist title", "title", "e.g. Start your first service")}
                {field("Category", "category", "e.g. Getting started, OBS & Streaming")}
              </div>
              <div>
                {field("YouTube playlist link", "youtubePlaylistUrl", "https://www.youtube.com/playlist?list=PL...")}
                {form.youtubePlaylistUrl && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" className={cn("adm-btn adm-btn--sm", btnSize)} disabled={importing} onClick={() => void importFromYouTube(form.youtubePlaylistUrl)}>
                      <RefreshCw className={cn("h-3.5 w-3.5", importing && "animate-spin")} aria-hidden="true" />
                      {importing ? "Syncing…" : "Sync latest"}
                    </button>
                    <a className={cn("adm-btn adm-btn--ghost adm-btn--sm", btnSize)} href={form.youtubePlaylistUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open on YouTube
                    </a>
                  </div>
                )}
              </div>
              <label className="block">
                <span className="adm-label">Description</span>
                <textarea className="adm-input min-h-20" value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="What will users learn in this playlist?" />
              </label>
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_120px]">
                {field("Tags (comma separated)", "tags", "OBS, Bible, setup, lyrics")}
                {field("Thumbnail link (optional)", "thumbnailUrl", "https://...")}
                <label className="block">
                  <span className="adm-label">Display order</span>
                  <input className="adm-input" type="number" value={form.sortOrder} onChange={(event) => update("sortOrder", Number(event.target.value))} />
                </label>
              </div>
              <div className="flex flex-wrap gap-x-6">
                <Check checked={form.enabled} onChange={(value) => update("enabled", value)}>Visible in Tutorials</Check>
                <Check checked={form.featured} onChange={(value) => update("featured", value)}>Featured playlist</Check>
              </div>
            </div>

            <div className="adm-card__head border-t border-[var(--mce-admin-border)]">
              <div className="flex items-center gap-2">
                <h3 className="adm-card__title">Videos</h3>
                <span className="adm-badge">{form.videos.length}</span>
              </div>
              <button type="button" className={cn("adm-btn adm-btn--sm", btnSize)} onClick={addVideo}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add video
              </button>
            </div>

            {form.videos.length === 0 ? (
              <p className="px-4 py-8 text-center text-[13px] text-[var(--mce-admin-text-secondary)]">
                No videos yet. Import a YouTube playlist, or add a video by hand.
              </p>
            ) : (
              <ol>
                {form.videos.map((video, index) => {
                  const shown = video.enabled && video.release === "current";
                  const isOpen = openVideo === index;
                  const name = video.title || "Untitled video";
                  return (
                    <li key={index} className="border-b border-[var(--mce-admin-border)] last:border-b-0">
                      <div className="flex flex-wrap items-center gap-x-2 px-3 py-2">
                        <button type="button" className="flex min-w-0 flex-[1_1_240px] items-center gap-3 rounded-lg p-1 text-left hover:bg-[var(--mce-admin-surface-raised)]" aria-expanded={isOpen} onClick={() => setOpenVideo(isOpen ? null : index)}>
                          <span className="w-5 shrink-0 text-right text-xs tabular-nums text-[var(--mce-admin-text-muted)]">{index + 1}</span>
                          {video.thumbnailUrl ? (
                            <img src={video.thumbnailUrl} alt="" className="aspect-video w-16 shrink-0 rounded-md object-cover" />
                          ) : (
                            <span className="grid aspect-video w-16 shrink-0 place-items-center rounded-md bg-[var(--mce-admin-surface-raised)]">
                              <Youtube className="h-4 w-4 text-[var(--mce-admin-text-muted)]" aria-hidden="true" />
                            </span>
                          )}
                          <span className="line-clamp-2 min-w-0 flex-1 text-[13px] font-medium">{name}</span>
                          <ChevronDown className={cn("h-4 w-4 shrink-0 text-[var(--mce-admin-text-muted)]", isOpen && "rotate-180")} aria-hidden="true" />
                        </button>
                        <div className="ml-auto flex items-center gap-1">
                          <span className={cn("adm-badge mr-1", shown && "adm-badge--success")}>{shown ? "Shown" : "Hidden"}</span>
                          <button type="button" className={cn("adm-icon-btn", iconSize)} disabled={index === 0} onClick={() => moveVideo(index, index - 1)} aria-label={`Move ${name} up`}>
                            <ChevronUp className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button type="button" className={cn("adm-icon-btn", iconSize)} disabled={index === form.videos.length - 1} onClick={() => moveVideo(index, index + 1)} aria-label={`Move ${name} down`}>
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      {isOpen && (
                        <div className="space-y-3 px-4 pb-4 pt-1">
                          <div className="grid gap-3 md:grid-cols-2">
                            <label className="block min-w-0">
                              <span className="adm-label">Video title</span>
                              <input className="adm-input" value={video.title} onChange={(event) => updateVideo(index, "title", event.target.value)} placeholder="e.g. Connect MakeChurchEazy to OBS" />
                            </label>
                            <label className="block min-w-0">
                              <span className="adm-label">YouTube link</span>
                              <input className="adm-input" type="url" value={video.youtubeUrl} onChange={(event) => updateVideo(index, "youtubeUrl", event.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
                            </label>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                            <label className="flex items-center gap-2 text-[13px]">
                              Version
                              <select className="adm-input !w-auto max-sm:!h-10" value={video.release} onChange={(event) => updateVideo(index, "release", event.target.value as Release)}>
                                <option value="current">Current (shown in app)</option>
                                <option value="legacy">Legacy (hidden)</option>
                              </select>
                            </label>
                            <Check checked={video.enabled} onChange={(value) => updateVideo(index, "enabled", value)}>Enabled</Check>
                            <div className="ml-auto flex gap-2">
                              {video.youtubeUrl && (
                                <a className={cn("adm-btn adm-btn--ghost adm-btn--sm", btnSize)} href={video.youtubeUrl} target="_blank" rel="noreferrer">
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Watch
                                </a>
                              )}
                              <button type="button" className={cn("adm-btn adm-btn--danger adm-btn--sm", btnSize)} onClick={() => removeVideo(index)}>
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>

      <AdminModal
        open={showImportModal}
        title="Import from YouTube playlist"
        description="Extracts all videos, titles, descriptions and thumbnails automatically."
        onClose={() => {
          if (!importing) setShowImportModal(false);
        }}
        dirty={Boolean(importUrl.trim())}
        footer={
          <>
            <button type="button" className="adm-btn" disabled={importing} onClick={() => setShowImportModal(false)}>
              Cancel
            </button>
            <button type="button" className="adm-btn adm-btn--primary" disabled={importing || !importUrl.trim()} onClick={() => void importFromYouTube()}>
              {importing ? "Fetching videos…" : "Fetch and load videos"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block">
            <span className="adm-label">YouTube playlist link or ID</span>
            <input
              className="adm-input"
              data-autofocus
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="https://www.youtube.com/playlist?list=PL..."
            />
            <span className="adm-hint">
              Example: <code>https://www.youtube.com/playlist?list=PLVJjwjFozP1w</code>
            </span>
          </label>
          <label className="block">
            <span className="adm-label">Category</span>
            <input
              className="adm-input"
              value={importCategory}
              onChange={(e) => setImportCategory(e.target.value)}
              placeholder="e.g. OBS & Presentation, Getting started"
            />
          </label>
        </div>
      </AdminModal>

      <AdminConfirm
        open={deleteId !== null}
        title="Delete playlist"
        consequences={[
          "Deleting the playlist also removes it from the desktop app, so users no longer see it in Tutorials.",
          "This is permanent. The videos on YouTube are not touched.",
        ]}
        target={playlists.find((p) => p.playlistId === deleteId)?.title}
        confirmLabel="Delete playlist"
        tone="danger"
        busy={saving}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => void deletePlaylist(deleteId || undefined)}
      />

      <AdminConfirm
        open={discard !== null}
        title="Discard unsaved changes?"
        consequences="Your edits to this playlist have not been published and will be lost."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        tone="danger"
        onCancel={() => setDiscard(null)}
        onConfirm={() => {
          const next = discard;
          setDiscard(null);
          next?.run();
        }}
      />
    </AdminPage>
  );
}
