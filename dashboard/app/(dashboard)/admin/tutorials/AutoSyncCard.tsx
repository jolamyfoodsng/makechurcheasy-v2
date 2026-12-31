"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";

interface SyncResult {
  ranAt: string;
  playlistsChecked: number;
  videosAdded: number;
  videosSkippedNotPublic: number;
  alerted: number;
  publicCheck: "verified" | "unverified";
  errors: string[];
}

interface SyncSettings {
  enabled: boolean;
  notifyInApp: boolean;
  notifyEmail: boolean;
  lastRunAt: string | null;
  lastResult: SyncResult | null;
}

/** Turns on the automatic YouTube check and chooses how users hear about new tutorials. */
export default function AutoSyncCard({ onSynced }: { onSynced: () => void }) {
  const [settings, setSettings] = useState<SyncSettings | null>(null);
  const [publicCheckAvailable, setPublicCheckAvailable] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/tutorial-playlists/sync", { credentials: "include" });
    if (!res.ok) return;
    const body = await res.json();
    setSettings(body.settings);
    setPublicCheckAvailable(Boolean(body.publicCheckAvailable));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (patch: Partial<SyncSettings>) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/tutorial-playlists/sync", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = await res.json();
      if (res.ok) setSettings(body.settings);
    } finally {
      setBusy(false);
    }
  };

  const syncNow = async () => {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/tutorial-playlists/sync", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Sync failed");
      const r = body.result as SyncResult;
      setMessage(
        `Checked ${r.playlistsChecked} playlist${r.playlistsChecked === 1 ? "" : "s"}: ${r.videosAdded} new video${r.videosAdded === 1 ? "" : "s"} added` +
          (r.alerted ? `, users alerted about ${r.alerted}` : "") +
          (r.errors.length ? `. Problems: ${r.errors.join("; ")}` : "."),
      );
      await load();
      onSynced();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sync failed");
    } finally {
      setBusy(false);
    }
  };

  if (!settings) return null;

  const toggle = (label: string, key: "enabled" | "notifyInApp" | "notifyEmail") => (
    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[13px] sm:min-h-8">
      <input
        type="checkbox"
        checked={settings[key]}
        disabled={busy}
        onChange={(event) => void save({ [key]: event.target.checked })}
        className="h-[18px] w-[18px] shrink-0 accent-[var(--mce-admin-accent)]"
      />
      {label}
    </label>
  );

  const status = message || (settings.lastRunAt ? `Last check: ${new Date(settings.lastRunAt).toLocaleString()}` : "Not checked yet");

  return (
    <section className="adm-card">
      <div className="adm-card__head flex-wrap">
        <div className="min-w-0">
          <h2 className="adm-card__title">Automatic YouTube updates</h2>
          <p className="text-xs text-[var(--mce-admin-text-secondary)]" role="status">{status}</p>
        </div>
        <button type="button" onClick={() => void syncNow()} disabled={busy} className="adm-btn whitespace-nowrap max-sm:!h-10">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />} Check now
        </button>
      </div>
      <div className="px-4 py-3">
        <div className="flex flex-col gap-x-6 sm:flex-row sm:flex-wrap">
          {toggle("Check YouTube automatically", "enabled")}
          {toggle("Tell users in the app about new tutorials", "notifyInApp")}
          {toggle("Email users about new tutorials", "notifyEmail")}
        </div>
        <p className="mt-1 text-xs text-[var(--mce-admin-text-muted)]">
          Every few hours, new public videos from your linked playlists are added. Unlisted, private and still-processing videos are
          never added, and videos added by hand are never overwritten.
        </p>
        {!publicCheckAvailable && (
          <p className="mt-2 text-xs text-[var(--mce-admin-warning)]">
            YOUTUBE_API_KEY is not set, so public videos cannot be confirmed. Unlisted videos in a playlist could be added until a key is
            added to the server settings.
          </p>
        )}
      </div>
    </section>
  );
}
