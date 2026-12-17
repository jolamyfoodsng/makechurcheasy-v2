"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  Github,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminBanner, AdminConfirm, AdminPage } from "@/components/admin/AdminUi";

type MirrorAssetResult = {
  name: string;
  size: number;
  action: "uploaded" | "replaced" | "skipped" | "would-upload" | "would-replace" | "would-skip";
  message?: string;
};

type MirrorResponse = {
  ok: boolean;
  dryRun: boolean;
  sourceRepo: string;
  targetRepo: string;
  tag: string;
  sourceReleaseUrl: string;
  targetReleaseUrl: string;
  latestManifestUrl: string;
  assets: MirrorAssetResult[];
  logs: string[];
};

const DEFAULT_SOURCE_REPO = "jolamyfoodsng/makechurcheasy";
const DEFAULT_TARGET_REPO = "jolamyfoodsng/makechurcheasy-releases";

function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(size) / Math.log(1024)), units.length - 1);
  return `${(size / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function actionLabel(action: MirrorAssetResult["action"]): string {
  switch (action) {
    case "uploaded":
      return "Uploaded";
    case "replaced":
      return "Replaced";
    case "skipped":
      return "Skipped";
    case "would-upload":
      return "Would upload";
    case "would-replace":
      return "Would replace";
    case "would-skip":
      return "Would skip";
  }
}

function actionClass(action: MirrorAssetResult["action"]): string {
  if (action === "uploaded" || action === "replaced") return "bg-[color-mix(in_srgb,var(--mce-admin-success)_16%,transparent)] text-[var(--mce-admin-success)] border-[var(--mce-admin-success)]";
  if (action.startsWith("would")) return "bg-[var(--mce-admin-accent-soft)] text-[var(--mce-admin-accent-bright)] border-[var(--mce-admin-accent)]";
  return "bg-[var(--mce-admin-surface-raised)] text-[var(--mce-admin-text-secondary)] border-[var(--mce-admin-border)]";
}

export default function AdminReleaseMirrorPage() {
  const [sourceRepo, setSourceRepo] = useState(DEFAULT_SOURCE_REPO);
  const [targetRepo, setTargetRepo] = useState(DEFAULT_TARGET_REPO);
  const [tag, setTag] = useState("latest");
  const [token, setToken] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [busyMode, setBusyMode] = useState<"mirror" | "check" | null>(null);
  const [result, setResult] = useState<MirrorResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const totalSize = useMemo(
    () => result?.assets.reduce((sum, asset) => sum + asset.size, 0) ?? 0,
    [result],
  );

  const runMirror = async (dryRun: boolean) => {
    setBusyMode(dryRun ? "check" : "mirror");
    setError(null);
    setCopied(false);

    try {
      const res = await fetch("/admin/release-mirror/action", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceRepo,
          targetRepo,
          tag,
          token,
          replaceExisting,
          dryRun,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Release mirror failed");
      setResult(body as MirrorResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Release mirror failed");
    } finally {
      setBusyMode(null);
    }
  };

  const copyManifestUrl = async () => {
    if (!result?.latestManifestUrl) return;
    try {
      await navigator.clipboard.writeText(result.latestManifestUrl);
    } catch {
      setError("The browser blocked copying. Select the manifest URL from the run log and copy it by hand.");
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <AdminPage
      title="Release Mirror"
      description="Copy a release from the app repo into the updater release repo without rebuilding or redeploying."
      actions={
        <a
          href={`https://github.com/${targetRepo}/releases`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--mce-admin-border-strong)] bg-[var(--mce-admin-surface)] px-4 text-sm font-semibold text-[var(--mce-admin-text-secondary)] hover:bg-[var(--mce-admin-surface-hover)]"
        >
          <Github className="h-4 w-4" />
          Target releases
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      }
    >
      {error && (
        <div className="mb-5">
          <AdminBanner tone="danger">{error}</AdminBanner>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="rounded-lg border border-[var(--mce-admin-border)] bg-[var(--mce-admin-surface)]">
          <div className="border-b border-[var(--mce-admin-border)] p-5">
            <h2 className="text-lg font-semibold text-[var(--mce-admin-text)]">Mirror setup</h2>
            <p className="mt-1 text-sm text-[var(--mce-admin-text-secondary)]">
              Use <span className="font-semibold text-[var(--mce-admin-text)]">latest</span> to mirror the newest published release, or enter a tag like <span className="font-semibold text-[var(--mce-admin-text)]">v3.0.0</span>.
            </p>
          </div>

          <div className="grid gap-5 p-5">
            <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-end">
              <label className="grid gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--mce-admin-text-muted)]">From</span>
                <input
                  value={sourceRepo}
                  onChange={(event) => setSourceRepo(event.target.value)}
                  className="h-11 rounded-lg border border-[var(--mce-admin-border-strong)] bg-[var(--mce-admin-surface)] px-3 text-sm font-medium text-[var(--mce-admin-text)] outline-none focus:border-[var(--mce-admin-accent)] focus:ring-2 focus:ring-[var(--mce-admin-accent-soft)]"
                />
              </label>
              <div className="hidden h-11 items-center justify-center text-[var(--mce-admin-text-muted)] md:flex">
                <ArrowRight className="h-5 w-5" />
              </div>
              <label className="grid gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--mce-admin-text-muted)]">To</span>
                <input
                  value={targetRepo}
                  onChange={(event) => setTargetRepo(event.target.value)}
                  className="h-11 rounded-lg border border-[var(--mce-admin-border-strong)] bg-[var(--mce-admin-surface)] px-3 text-sm font-medium text-[var(--mce-admin-text)] outline-none focus:border-[var(--mce-admin-accent)] focus:ring-2 focus:ring-[var(--mce-admin-accent-soft)]"
                />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-[220px_1fr]">
              <label className="grid gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--mce-admin-text-muted)]">Release tag</span>
                <input
                  value={tag}
                  onChange={(event) => setTag(event.target.value)}
                  placeholder="latest or v3.0.0"
                  className="h-11 rounded-lg border border-[var(--mce-admin-border-strong)] bg-[var(--mce-admin-surface)] px-3 text-sm font-medium text-[var(--mce-admin-text)] outline-none focus:border-[var(--mce-admin-accent)] focus:ring-2 focus:ring-[var(--mce-admin-accent-soft)]"
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--mce-admin-text-muted)]">GitHub token override</span>
                <input
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  type="password"
                  autoComplete="off"
                  placeholder="Optional. Leave empty to use gh login or RELEASE_MIRROR_GITHUB_TOKEN."
                  className="h-11 rounded-lg border border-[var(--mce-admin-border-strong)] bg-[var(--mce-admin-surface)] px-3 text-sm font-medium text-[var(--mce-admin-text)] outline-none focus:border-[var(--mce-admin-accent)] focus:ring-2 focus:ring-[var(--mce-admin-accent-soft)]"
                />
              </label>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-[var(--mce-admin-border)] bg-[var(--mce-admin-surface-raised)] p-4">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(event) => setReplaceExisting(event.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[var(--mce-admin-border-strong)] text-[var(--mce-admin-accent-bright)]"
              />
              <span>
                <span className="block text-sm font-semibold text-[var(--mce-admin-text)]">Replace existing assets with the same filename</span>
                <span className="mt-0.5 block text-xs leading-5 text-[var(--mce-admin-text-secondary)]">
                  Keep this on for updater releases, especially <span className="font-semibold">latest.json</span>, so the target repo points to the newest downloads.
                </span>
              </span>
            </label>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={busyMode !== null}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--mce-admin-accent)] px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busyMode === "mirror" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                Mirror release
              </button>
              <button
                type="button"
                onClick={() => void runMirror(true)}
                disabled={busyMode !== null}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--mce-admin-border-strong)] bg-[var(--mce-admin-surface)] px-4 text-sm font-semibold text-[var(--mce-admin-text-secondary)] hover:bg-[var(--mce-admin-surface-hover)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busyMode === "check" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Dry check
              </button>
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-lg border border-[var(--mce-admin-border)] bg-[var(--mce-admin-surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--mce-admin-text)]">
              <ShieldCheck className="h-4 w-4 text-[var(--mce-admin-accent-bright)]" />
              Local access
            </div>
            <p className="mt-2 text-sm leading-6 text-[var(--mce-admin-text-secondary)]">
              The token never goes into client code. The server uses <span className="font-semibold">RELEASE_MIRROR_GITHUB_TOKEN</span>, <span className="font-semibold">UPDATER_GITHUB_TOKEN</span>, your local GitHub CLI login, or the one-time token you paste above.
            </p>
          </div>

          <AdminBanner tone="warning">
            <strong>Important.</strong> This copies release assets. It does not build the desktop app. Run the release workflow first, then mirror the completed release here.
          </AdminBanner>
        </aside>
      </div>

      {result && (
        <section className="mt-6 rounded-lg border border-[var(--mce-admin-border)] bg-[var(--mce-admin-surface)]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--mce-admin-border)] p-5">
            <div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={cn("h-5 w-5", result.dryRun ? "text-[var(--mce-admin-accent-bright)]" : "text-emerald-600")} />
                <h2 className="text-lg font-semibold text-[var(--mce-admin-text)]">
                  {result.dryRun ? "Dry check complete" : `Mirrored ${result.tag}`}
                </h2>
              </div>
              <p className="mt-1 text-sm text-[var(--mce-admin-text-secondary)]">
                {result.assets.length} assets checked, total source size {formatBytes(totalSize)}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={result.targetReleaseUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--mce-admin-border-strong)] bg-[var(--mce-admin-surface)] px-3 text-sm font-semibold text-[var(--mce-admin-text-secondary)] hover:bg-[var(--mce-admin-surface-hover)]"
              >
                Open target
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => void copyManifestUrl()}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--mce-admin-border-strong)] bg-[var(--mce-admin-surface)] px-3 text-sm font-semibold text-[var(--mce-admin-text-secondary)] hover:bg-[var(--mce-admin-surface-hover)]"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied" : "Copy manifest URL"}
              </button>
            </div>
          </div>

          <div className="grid gap-6 p-5 lg:grid-cols-[1fr_300px]">
            <div className="adm-tablewrap rounded-lg border border-[var(--mce-admin-border)]">
              <div className="grid grid-cols-[1fr_120px_120px] bg-[var(--mce-admin-surface-raised)] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[var(--mce-admin-text-muted)]">
                <span>Asset</span>
                <span>Size</span>
                <span>Status</span>
              </div>
              <div className="divide-y divide-slate-100">
                {result.assets.map((asset) => (
                  <div key={asset.name} className="grid grid-cols-[1fr_120px_120px] items-center gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--mce-admin-text)]">{asset.name}</p>
                      {asset.message && <p className="mt-0.5 text-xs text-[var(--mce-admin-text-muted)]">{asset.message}</p>}
                    </div>
                    <span className="text-[var(--mce-admin-text-muted)]">{formatBytes(asset.size)}</span>
                    <span className={cn("w-fit rounded-full border px-2 py-1 text-xs font-bold", actionClass(asset.action))}>
                      {actionLabel(asset.action)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-[var(--mce-admin-border)] bg-[var(--mce-admin-surface-raised)] p-4">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--mce-admin-text-muted)]">Run log</p>
              <div className="mt-3 space-y-2">
                {result.logs.map((log, index) => (
                  <div key={`${log}-${index}`} className="rounded-md bg-[var(--mce-admin-surface)] px-3 py-2 text-xs font-medium text-[var(--mce-admin-text-secondary)] shadow-sm">
                    {log}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      <AdminConfirm
        open={confirmOpen}
        title="Mirror this release"
        consequences={[
          `Release assets are copied from ${sourceRepo} to ${targetRepo}, which is where the updater looks for new versions.`,
          replaceExisting
            ? "Assets with the same filename in the target, including latest.json, are replaced. Churches checking for updates will see the new release straight away."
            : "Assets with the same filename in the target are skipped.",
          "Run Dry check first if you have not. It shows what would change without touching anything.",
        ]}
        target={`${sourceRepo} (${tag || "latest"}) to ${targetRepo}`}
        confirmLabel="Mirror release"
        busy={busyMode === "mirror"}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          void runMirror(false);
        }}
      />
    </AdminPage>
  );
}
