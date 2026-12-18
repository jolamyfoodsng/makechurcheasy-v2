"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Youtube } from "lucide-react";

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
    <label className="flex items-center gap-2 text-sm text-slate-200">
      <input
        type="checkbox"
        checked={settings[key]}
        disabled={busy}
        onChange={(event) => void save({ [key]: event.target.checked })}
        className="h-4 w-4 accent-violet-500"
      />
      {label}
    </label>
  );

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-xl">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Youtube className="h-4 w-4 text-red-400" /> Automatic YouTube updates
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Every few hours the app checks each playlist that has a YouTube link and adds new public videos. Unlisted, private and
            still-processing videos are never added. Videos added by hand are never overwritten.
          </p>
          {!publicCheckAvailable && (
            <p className="mt-2 text-sm text-amber-300">
              YOUTUBE_API_KEY is not set, so public videos cannot be confirmed. Unlisted videos in a playlist could be added until a key
              is added to the server settings.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          {toggle("Check YouTube automatically", "enabled")}
          {toggle("Tell users in the app about new tutorials", "notifyInApp")}
          {toggle("Email users about new tutorials", "notifyEmail")}
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={busy}
            className="mt-1 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 text-sm font-semibold text-slate-200 hover:border-slate-500 hover:bg-slate-800 transition disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Check now
          </button>
        </div>
      </div>
      {(message || settings.lastRunAt) && (
        <p className="mt-3 text-xs text-slate-400" role="status">
          {message || `Last check: ${new Date(settings.lastRunAt as string).toLocaleString()}`}
        </p>
      )}
    </section>
  );
}
