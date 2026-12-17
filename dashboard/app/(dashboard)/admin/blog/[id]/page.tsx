"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AdminLoadError, AdminPage, AdminSkeleton, describeAdminError } from "@/components/admin/AdminUi";
import { BlogEditor, BlogPostData } from "../components/BlogEditor";

interface EditBlogPostPageProps {
  params: Promise<{ id: string }>;
}

export default function EditBlogPostPage({ params }: EditBlogPostPageProps) {
  const resolvedParams = use(params);
  const id = resolvedParams.id;

  const [post, setPost] = useState<BlogPostData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    async function fetchPost() {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/admin/blog/${id}`, {
          credentials: "include",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.post) {
          throw new Error(data.error || "Failed to load blog post");
        }
        setPost(data.post);
      } catch (err) {
        setError(describeAdminError(err, undefined, "The story failed to load"));
      } finally {
        setLoading(false);
      }
    }

    if (id) {
      fetchPost();
    }
  }, [id, reloadKey]);

  if (loading) {
    return (
      <AdminPage title="Edit story">
        <div role="status" className="space-y-3">
          <AdminSkeleton height={40} />
          <AdminSkeleton height={320} />
        </div>
      </AdminPage>
    );
  }

  if (error || !post) {
    return (
      <AdminPage title="Edit story">
        <Link href="/admin/blog" className="adm-btn adm-btn--ghost adm-btn--sm mb-4">
          <ArrowLeft size={14} aria-hidden="true" />
          Back to stories
        </Link>
        <AdminLoadError what="this story" message={error ?? "Story not found."} onRetry={() => setReloadKey((key) => key + 1)} />
      </AdminPage>
    );
  }

  return <BlogEditor initialData={post} isNew={false} />;
}
