"use client";

import { dateLocale } from "@/i18n/translate";
import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import { recordDownload } from "@/lib/api";
import { getUserId } from "@/lib/userId";
import { AlertTriangle, Apple, ArrowUpRight, BookOpen, CheckCircle2, Download, ExternalLink, Grid2x2, Loader2, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { HeroLaptop } from "@/components/StudioLaptop";

const REPO = "jolamyfoodsng/makechurcheasy";
const INSTALL_GUIDE_URL = "https://www.youtube.com/watch?v=RxXiZNvOImk";

interface GitHubAsset {
  name: string;
  size: number;
}

interface GitHubRelease {
  tag_name: string;
  name: string;
  body: string;
  published_at: string;
  assets: GitHubAsset[];
}

interface PlatformDownload {
  key: PlatformKey;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  filename: string;
  size: string;
  recommended?: boolean;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}

type PlatformKey = "windows" | "macos-silicon" | "macos-intel";

function getPlatformKey(filename: string): PlatformKey | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".exe")) return "windows";
  if (lower.includes("aarch64") || lower.includes("arm64")) return "macos-silicon";
  if (lower.includes("x64") || lower.includes("x86_64")) return "macos-intel";
  if (lower.endsWith(".dmg")) return "macos-silicon";
  return null;
}

// Prefer DMG installers for macOS when both .dmg and .app.tar.gz are available
function assetPriority(filename: string): number {
  const lower = filename.toLowerCase();

  // Prefer DMG installers for macOS because they provide the familiar
  // drag-to-Applications installation experience.
  if (lower.endsWith(".dmg")) return 10;
  if (lower.endsWith(".app.tar.gz")) return 5;

  // Windows installer
  if (lower.endsWith(".exe")) return 10;

  return 0;
}

const PLATFORM_META = (say: Translate): Record<PlatformKey, Omit<PlatformDownload, "filename" | "size">> => ({
  windows: {
    key: "windows",
    icon: Grid2x2,
    title: "Windows",
    subtitle: say("ui.windows1064BitOrLater"),
  },
  "macos-silicon": {
    key: "macos-silicon",
    icon: Apple,
    title: "macOS",
    subtitle: say("ui.appleSiliconM1M2M3M4"),
  },
  "macos-intel": {
    key: "macos-intel",
    icon: Apple,
    title: "macOS",
    subtitle: say("ui.intelX64Cpu"),
  },
});

/** The order the cards are shown in. */
const PLATFORM_ORDER: PlatformKey[] = ["macos-silicon", "windows", "macos-intel"];

function detectClientPlatform(): PlatformKey {
  if (typeof window === "undefined") return "macos-silicon";
  const ua = navigator.userAgent;
  if (/windows/i.test(ua)) return "windows";
  if (/mac os/i.test(ua)) {
    const navAny = navigator as any;
    if (navAny.userAgentData?.architecture?.toLowerCase?.() === "x86") {
      return "macos-intel";
    }
    return "macos-silicon";
  }
  return "macos-silicon";
}

function deduplicatePlatforms(say: Translate, assets: GitHubAsset[], recommendedKey: PlatformKey = "macos-silicon"): PlatformDownload[] {
  const best = new Map<PlatformKey, { asset: GitHubAsset; priority: number }>();

  for (const asset of assets) {
    const key = getPlatformKey(asset.name);
    if (!key) continue;
    const priority = assetPriority(asset.name);
    const existing = best.get(key);
    if (!existing || priority > existing.priority || (priority === existing.priority && asset.size > existing.asset.size)) {
      best.set(key, { asset, priority });
    }
  }

  return Array.from(best.entries())
    .sort(([a], [b]) => PLATFORM_ORDER.indexOf(a) - PLATFORM_ORDER.indexOf(b))
    .map(([key, { asset }]) => ({
      ...PLATFORM_META(say)[key],
      recommended: key === recommendedKey,
      filename: asset.name,
      size: "",
    }));
}

const CARD = "rounded-xl border border-border-subtle bg-surface shadow-xs";

export default function Downloads() {
  const say = useTranslations();
  const [release, setRelease] = useState<GitHubRelease | null>(null);
  const [platforms, setPlatforms] = useState<PlatformDownload[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showToast, setShowToast] = useState(false);

  useEffect(() => {
    fetch("/api/releases/latest", {
      headers: { Accept: "application/json" },
    })
      .then((res) => {
        if (!res.ok) throw new Error(say("ui.githubApiReturned", { status: res.status }));
        return res.json();
      })
      .then((data: GitHubRelease) => {
        setRelease(data);
        const clientPlatform = detectClientPlatform();
        const matched = deduplicatePlatforms(say, data.assets, clientPlatform);
        matched.forEach((p) => {
          const asset = data.assets.find((a) => a.name === p.filename);
          if (asset) p.size = formatFileSize(asset.size);
        });
        setPlatforms(matched);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch release:", err);
        setError(say("ui.couldNotLoadReleaseInformationPleaseTry"));
        setLoading(false);
      });
  }, []);

  const version = release?.tag_name?.replace(/^v/, "") ?? "";
  const releaseName = release?.name ?? "";
  const releaseNotes = release?.body ?? "";
  const publishedDate = release?.published_at
    ? new Date(release.published_at).toLocaleDateString(dateLocale(), { month: "long", day: "numeric", year: "numeric" })
    : "";

  const header = (
    <header>
      <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-text-primary">{say("ui.downloads")}</h1>
      <p className="mt-1 text-base text-text-muted">{say("ui.installMakechurcheazyStudioOnYourComputer")}</p>
    </header>
  );

  if (loading) {
    return (
      <div className="p-4 md:p-8 max-w-6xl mx-auto w-full space-y-6 pb-16">
        {header}
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-text-muted" aria-label={say("ui.loadingReleaseInformation")} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 md:p-8 max-w-6xl mx-auto w-full space-y-6 pb-16">
        {header}
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center`}>
          <AlertTriangle className="mb-4 h-10 w-10 text-amber-500" aria-hidden="true" />
          <h2 className="mb-2 text-lg font-semibold text-text-primary">{say("ui.unableToLoadReleases")}</h2>
          <p className="mb-4 text-sm text-text-secondary">{error}</p>
          <a
            href={`https://github.com/${REPO}/releases`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-brand-blue hover:underline"
          >
            {say("ui.viewReleasesOnGithub")} <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full space-y-6 pb-16">
      {header}

      {/* Release hero */}
      <section
        aria-labelledby="release-heading"
        className="relative overflow-hidden rounded-2xl border border-brand-blue/15 bg-brand-blue-tint p-6 sm:p-8"
      >
        <HeroLaptop />
        <div className="relative max-w-lg lg:max-w-[54%]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand-blue/10 px-3 py-1 text-sm font-semibold text-brand-blue">{say("ui.latestRelease")}</span>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">{say("ui.stable")}</span>
          </div>
          <h2 id="release-heading" className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-text-primary">
            {releaseName || say("ui.makechurcheazyV", { version })}
          </h2>
          {publishedDate && <p className="mt-2 text-base sm:text-lg text-text-secondary">{say("ui.released", { publishedDate })}</p>}
        </div>
      </section>

      {/* Platform downloads */}
      {platforms.length > 0 && (
        <section aria-labelledby="platform-heading" className="space-y-4 pt-2">
          <h2 id="platform-heading" className="text-2xl font-bold tracking-tight text-text-primary">{say("ui.chooseYourPlatform")}</h2>
          <ul className="grid gap-4 md:grid-cols-3">
            {platforms.map((platform) => (
              <li key={platform.filename} className={`${CARD} flex flex-col p-5`}>
                <div className="flex items-start gap-4">
                  <platform.icon className="h-10 w-10 shrink-0 text-brand-blue" strokeWidth={1.5} aria-hidden="true" />
                  <div className="min-w-0">
                    <h3 className="text-xl font-bold tracking-tight text-text-primary">{platform.title}</h3>
                    <p className="text-sm text-text-muted">{platform.subtitle}</p>
                  </div>
                </div>
                <div className="mt-4 min-h-[32px]">
                  {platform.recommended && (
                    <span className="inline-flex rounded-full bg-brand-blue/10 px-3 py-1 text-sm font-semibold text-brand-blue">{say("ui.recommended")}</span>
                  )}
                </div>
                <p className="mt-2 text-lg text-text-secondary">{platform.size}</p>
                <a
                  href={`/api/releases/download/${encodeURIComponent(platform.filename)}`}
                  onClick={() => {
                    const userId = getUserId();
                    if (userId) recordDownload(userId, version).catch(() => { });
                    setShowToast(true);
                    setTimeout(() => setShowToast(false), 3000);
                  }}
                  className={`mt-4 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-lg border-2 border-brand-blue text-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue ${
                    platform.recommended
                      ? "bg-brand-blue text-white hover:bg-brand-blue-dark"
                      : "bg-surface text-brand-blue hover:bg-brand-blue-tint"
                  }`}
                >
                  <Download className="h-5 w-5" aria-hidden="true" />
                  {say("ui.download")}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {platforms.length === 0 && !loading && (
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center`}>
          <Download className="mb-4 h-10 w-10 text-text-muted" aria-hidden="true" />
          <h2 className="mb-2 text-lg font-semibold text-text-primary">{say("ui.noDownloadsAvailable")}</h2>
          <p className="text-sm text-text-secondary">{say("ui.noCompatibleDownloadFilesWereFoundFor")}</p>
        </div>
      )}

      {/* Help */}
      <section aria-label={say("ui.installationHelp")} className={`${CARD} flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center`}>
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-brand-blue-tint text-brand-blue" aria-hidden="true">
            <BookOpen className="h-7 w-7" />
          </span>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-text-primary">{say("ui.needHelpInstalling")}</h2>
            <p className="text-base text-text-secondary">{say("ui.followOurStepByStepInstallationGuide")}</p>
          </div>
        </div>
        <a
          href={INSTALL_GUIDE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-blue px-6 text-base font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
        >
          {say("ui.viewGuide")}
          <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
        </a>
      </section>

      {/* Download started toast */}
      {showToast && (
        <div className="fixed top-4 right-4 z-50" role="status">
          <div className="flex items-center gap-3 rounded-xl bg-emerald-700 px-4 py-3 text-white shadow-lg">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold">{say("ui.downloadStartedCheckYourDownloadsFolder")}</span>
          </div>
        </div>
      )}
    </div>
  );
}
