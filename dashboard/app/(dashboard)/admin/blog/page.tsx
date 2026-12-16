"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { PenTool, Search, Plus, ExternalLink, Edit, Trash2, Sparkles, BookOpen, RefreshCw, Loader2 } from "lucide-react";
import {
  AdminConfirm,
  AdminLoadError,
  AdminPage,
  AdminSkeleton,
  describeAdminError,
  formatAdminDate,
  useAdminToast,
} from "@/components/admin/AdminUi";

interface BlogPostItem {
  _id: string;
  slug: string;
  title: string;
  subtitle?: string;
  excerpt: string;
  coverImage?: string;
  category: string;
  tags: string[];
  author: {
    name: string;
    avatar?: string;
    role?: string;
  };
  status: "draft" | "published" | "archived";
  featured?: boolean;
  readingTimeMinutes: number;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export default function AdminBlogPage() {
  const [posts, setPosts] = useState<BlogPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "published" | "draft" | "archived">("all");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const { toasts, notify } = useAdminToast();
  const [loadError, setLoadError] = useState<string | null>(null);

  const [serverCounts, setServerCounts] = useState<{ all: number; published: number; draft: number; archived: number } | null>(null);
  const [truncated, setTruncated] = useState(false);

  const loadPosts = async (isManual = false, silent = false) => {
    if (silent) {
      // keep the current list on screen while counts and posts refresh
    } else if (isManual) setRefreshing(true);
    else setLoading(true);

    setLoadError(null);
    try {
      const res = await fetch("/api/admin/blog", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch blog posts");
      }
      setPosts(data.posts || []);
      setServerCounts(data.counts || null);
      setTruncated(Boolean(data.truncated));
    } catch (err) {
      setLoadError(describeAdminError(err, undefined, "Stories failed to load"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPosts();
  }, []);

  const counts = useMemo(() => {
    if (serverCounts) return serverCounts;
    return {
      all: posts.length,
      published: posts.filter((p) => p.status === "published").length,
      draft: posts.filter((p) => p.status === "draft").length,
      archived: posts.filter((p) => p.status === "archived").length,
    };
  }, [posts, serverCounts]);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (activeTab !== "all" && post.status !== activeTab) return false;
      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase();
      const inTitle = post.title.toLowerCase().includes(q);
      const inSubtitle = (post.subtitle || "").toLowerCase().includes(q);
      const inCategory = post.category.toLowerCase().includes(q);
      const inTags = post.tags.some((t) => t.toLowerCase().includes(q));
      const inAuthor = post.author.name.toLowerCase().includes(q);

      return inTitle || inSubtitle || inCategory || inTags || inAuthor;
    });
  }, [posts, activeTab, searchQuery]);

  const handleToggleStatus = async (post: BlogPostItem) => {
    // Published -> draft (unpublish); draft or archived -> published.
    const nextStatus = post.status === "published" ? "draft" : "published";
    setActionLoadingId(post._id);

    try {
      const res = await fetch(`/api/admin/blog/${post._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to update status");
      }

      setPosts((prev) =>
        prev.map((p) => (p._id === post._id ? { ...p, status: nextStatus } : p))
      );
      notify(
        "success",
        nextStatus === "published" ? `Published "${post.title}". It is now live on the public blog.` : `Moved "${post.title}" to drafts. It is no longer on the public blog.`,
        {
          label: "Undo",
          onClick: () => void handleToggleStatus({ ...post, status: nextStatus }),
        },
      );
      void loadPosts(false, true);
    } catch (err) {
      notify("error", describeAdminError(err, undefined, "The status could not be changed"));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setActionLoadingId(id);
    try {
      const res = await fetch(`/api/admin/blog/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete story");
      }

      setPosts((prev) => prev.filter((p) => p._id !== id));
      setDeleteConfirmId(null);
      notify("success", "Story deleted.");
      void loadPosts(false, true);
    } catch (err) {
      notify("error", describeAdminError(err, undefined, "The story could not be deleted"));
    } finally {
      setActionLoadingId(null);
    }
  };

  const deletingPost = posts.find((post) => post._id === deleteConfirmId);
  const tabs: Array<{ key: typeof activeTab; label: string; count: number }> = [
    { key: "all", label: "All", count: counts.all },
    { key: "published", label: "Published", count: counts.published },
    { key: "draft", label: "Drafts", count: counts.draft },
    { key: "archived", label: "Archived", count: counts.archived },
  ];

  return (
    <AdminPage
      title="Stories and Blog"
      description="Write, publish and manage articles for MakeChurchEazy."
      actions={
        <>
          <button type="button" onClick={() => loadPosts(true)} disabled={refreshing} className="adm-btn adm-btn--sm">
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} aria-hidden="true" />
            Refresh
          </button>
          <Link href="/blog" target="_blank" rel="noreferrer" className="adm-btn adm-btn--sm">
            <ExternalLink size={14} aria-hidden="true" />
            View public blog
            <span className="sr-only"> (opens in a new tab)</span>
          </Link>
          <a
            href={`${process.env.NEXT_PUBLIC_API_URL || "https://api.makechurcheazy.com"}/cms`}
            target="_blank"
            rel="noreferrer"
            className="adm-btn adm-btn--sm"
          >
            <ExternalLink size={14} aria-hidden="true" />
            Payload CMS
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <Link href="/admin/blog/new" className="adm-btn adm-btn--primary adm-btn--sm">
            <Plus size={15} aria-hidden="true" />
            Write story
          </Link>
        </>
      }
    >
      {toasts}

      <div className="mb-4 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <div className="adm-seg" role="group" aria-label="Filter stories by status">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              aria-pressed={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`adm-seg__item ${activeTab === tab.key ? "adm-seg__item--active" : ""}`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="relative min-w-[260px]">
          <Search size={14} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--mce-admin-text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search stories, tags, authors"
            aria-label="Search stories"
            className="adm-input !pl-9"
          />
        </div>
      </div>

      {loading ? (
        <div role="status" aria-label="Loading stories" className="space-y-3">
          {[0, 1, 2, 3].map((row) => (
            <AdminSkeleton key={row} height={104} />
          ))}
        </div>
      ) : loadError ? (
        <AdminLoadError what="stories" message={loadError} onRetry={() => void loadPosts()} />
      ) : filteredPosts.length === 0 ? (
        <div className="adm-card adm-empty">
          <PenTool size={28} className="mx-auto mb-3" aria-hidden="true" />
          <div className="text-[var(--mce-admin-text)]">No stories found</div>
          <p className="mx-auto mb-4 mt-1 max-w-sm">
            {searchQuery
              ? `No stories matched "${searchQuery}". Try clearing your search.`
              : activeTab !== "all"
              ? "No stories have this status yet."
              : "Start sharing insights and guides with church media teams worldwide."}
          </p>
          <Link href="/admin/blog/new" className="adm-btn adm-btn--primary">
            <Plus size={14} aria-hidden="true" />
            Write new story
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {truncated && (
            <p className="text-xs text-[var(--mce-admin-text-muted)]">
              Showing the latest {posts.length} of {counts.all} stories. Tab counts are totals.
            </p>
          )}
          {filteredPosts.map((post) => (
            <div key={post._id} className="adm-card flex flex-col justify-between gap-4 p-4 md:flex-row md:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-4">
                {post.coverImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={post.coverImage}
                    alt=""
                    className="h-20 w-28 shrink-0 rounded-lg border border-[var(--mce-admin-border)] object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-28 shrink-0 items-center justify-center rounded-lg border border-[var(--mce-admin-border)] bg-[var(--mce-admin-bg)] text-[var(--mce-admin-text-muted)]">
                    <BookOpen size={20} aria-hidden="true" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`adm-badge ${
                        post.status === "published" ? "adm-badge--success" : post.status === "draft" ? "adm-badge--warning" : ""
                      }`}
                    >
                      <span className="adm-badge__dot" />
                      {post.status === "published" ? "Published" : post.status === "draft" ? "Draft" : "Archived"}
                    </span>

                    {post.featured && (
                      <span className="adm-badge adm-badge--info">
                        <Sparkles size={12} aria-hidden="true" />
                        Featured
                      </span>
                    )}

                    <span className="text-xs font-medium text-[var(--mce-admin-text-secondary)]">{post.category}</span>
                    <span className="text-xs text-[var(--mce-admin-text-muted)]" aria-hidden="true">·</span>
                    <span className="text-xs text-[var(--mce-admin-text-muted)]">{post.readingTimeMinutes} min read</span>
                  </div>

                  <Link
                    href={`/admin/blog/${post._id}`}
                    className="block truncate text-base font-semibold text-[var(--mce-admin-text)] hover:underline"
                  >
                    {post.title}
                  </Link>

                  {post.subtitle && <p className="line-clamp-1 truncate text-xs text-[var(--mce-admin-text-secondary)]">{post.subtitle}</p>}

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[var(--mce-admin-text-muted)]">
                    <span>By {post.author.name}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {post.status === "published" && post.publishedAt
                        ? `Published ${formatAdminDate(post.publishedAt)}`
                        : `Updated ${formatAdminDate(post.updatedAt || post.createdAt)}`}
                    </span>
                    {post.tags.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <div className="flex items-center gap-1">
                          {post.tags.slice(0, 3).map((tag, idx) => (
                            <span key={idx} className="adm-badge">
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex w-full shrink-0 items-center justify-end gap-2 self-end border-t border-[var(--mce-admin-border)] pt-3 md:w-auto md:self-center md:border-t-0 md:pt-0">
                {post.status === "published" && (
                  <a
                    href={`/blog/${post.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="adm-btn adm-btn--sm"
                    aria-label={`View live article: ${post.title} (opens in a new tab)`}
                  >
                    <ExternalLink size={13} aria-hidden="true" />
                    Live
                  </a>
                )}

                <button
                  type="button"
                  disabled={actionLoadingId === post._id}
                  onClick={() => handleToggleStatus(post)}
                  className="adm-btn adm-btn--sm"
                >
                  {actionLoadingId === post._id ? (
                    <Loader2 size={13} className="animate-spin" aria-label="Working" />
                  ) : post.status === "published" ? (
                    "Unpublish"
                  ) : post.status === "archived" ? (
                    "Restore and publish"
                  ) : (
                    "Publish"
                  )}
                </button>

                <Link href={`/admin/blog/${post._id}`} className="adm-btn adm-btn--sm">
                  <Edit size={13} aria-hidden="true" />
                  Edit
                </Link>

                <button
                  type="button"
                  onClick={() => setDeleteConfirmId(post._id)}
                  className="adm-icon-btn"
                  aria-label={`Delete story ${post.title}`}
                  title="Delete story"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AdminConfirm
        open={deleteConfirmId !== null}
        title="Delete story"
        consequences={["The story is removed from the admin and, if it was published, from the public blog.", "This cannot be undone."]}
        target={deletingPost?.title}
        confirmLabel="Delete story"
        tone="danger"
        busy={actionLoadingId !== null && actionLoadingId === deleteConfirmId}
        onCancel={() => setDeleteConfirmId(null)}
        onConfirm={() => deleteConfirmId && void handleDelete(deleteConfirmId)}
      />
    </AdminPage>
  );
}
