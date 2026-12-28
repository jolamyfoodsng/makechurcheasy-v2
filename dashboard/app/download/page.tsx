"use client";

import { ArrowUpRight, ChevronDown, CircleHelp, CirclePlay, Download, Loader2, Monitor, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { recordDownload } from "@/lib/api";
import { getUserId } from "@/lib/userId";
import shared from "../homepage.module.css";
import { MarketingFooter, MarketingHeader } from "../marketing-shell";
import { DownloadDialog, type SetupRequest } from "./DownloadDialog";
import styles from "./page.module.css";

type PlatformKey = "macos-silicon" | "windows" | "macos-intel";

interface GitHubAsset {
  name: string;
  size: number;
}

interface GitHubRelease {
  tag_name: string;
  name: string;
  assets: GitHubAsset[];
  published_at: string;
}

const REPO_URL = "https://github.com/jolamyfoodsng/makechurcheasy/releases";

const PLATFORMS: { key: PlatformKey; name: string; detail: string; button: string }[] = [
  { key: "macos-silicon", name: "Mac · Apple Silicon", detail: "M-series chips", button: "Download for Mac" },
  { key: "windows", name: "Windows", detail: "Windows 10 or 11 · 64-bit", button: "Download for Windows" },
  { key: "macos-intel", name: "Mac · Intel", detail: "Intel-based Macs", button: "Download for Mac" },
];

const STEPS = {
  mac: ["Open the downloaded .dmg file", "Drag MakeChurchEazy to Applications", "Launch MakeChurchEazy"],
  windows: ["Open the downloaded .exe file", "Follow the setup steps", "Launch MakeChurchEazy"],
};

function getPlatformKey(filename: string): PlatformKey | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".exe")) return "windows";
  if (lower.includes("aarch64") || lower.includes("arm64")) return "macos-silicon";
  if (lower.includes("x64") || lower.includes("x86_64")) return "macos-intel";
  if (lower.endsWith(".dmg")) return "macos-silicon";
  return null;
}

function assetPriority(filename: string): number {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".dmg")) return 10;
  if (lower.endsWith(".app.tar.gz")) return 5;
  if (lower.endsWith(".exe")) return 10;
  return 0;
}

/** The best installer for each platform in this release. */
function pickInstallers(assets: GitHubAsset[]) {
  const best: Partial<Record<PlatformKey, GitHubAsset>> = {};
  for (const asset of assets) {
    const key = getPlatformKey(asset.name);
    if (!key) continue;
    const current = best[key];
    const gain = current ? assetPriority(asset.name) - assetPriority(current.name) : 1;
    if (gain > 0 || (gain === 0 && asset.size > current!.size)) best[key] = asset;
  }
  return best;
}

function AppleIcon({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" /></svg>;
}

function WindowsIcon({ size, className }: { size: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M0 3.45 9.75 2.1v9.45H0zM10.95 1.95 24 0v11.4H10.95zM0 12.6h9.75v9.45L0 20.7zM10.95 12.6H24V24l-12.9-1.8z" /></svg>;
}

export default function DownloadPage() {
  const [release, setRelease] = useState<GitHubRelease | null>(null);
  const [error, setError] = useState(false);
  const [platform, setPlatform] = useState<PlatformKey>("macos-silicon");
  const [guide, setGuide] = useState<"mac" | "windows">("mac");
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, setPending] = useState<GitHubAsset>();
  const split = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const agent = navigator.userAgent;
    if (/windows/i.test(agent)) {
      setPlatform("windows");
      setGuide("windows");
    } else {
      // Only some browsers say which chip a Mac has. The rest get Apple Silicon.
      (navigator as any).userAgentData?.getHighEntropyValues?.(["architecture"])
        .then((hints: any) => { if (hints?.architecture === "x86") setPlatform("macos-intel"); })
        .catch(() => {});
    }

    fetch("/api/releases/latest", { headers: { Accept: "application/json" } })
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load release info (${response.status})`);
        return response.json();
      })
      .then(setRelease)
      .catch((reason) => {
        console.error("Failed to fetch release:", reason);
        setError(true);
      });
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        moreButton.current?.focus();
      } else if (split.current?.contains(event.target as Node)) return;
      setMenuOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

  const version = release?.tag_name?.replace(/^v/, "") ?? "";
  const installers = useMemo(() => pickInstallers(release?.assets ?? []), [release]);
  const selected = PLATFORMS.find((item) => item.key === platform)!;
  const installer = installers[platform];

  /** Picks a platform and opens the download form for it. */
  function choose(key: PlatformKey) {
    setPlatform(key);
    setGuide(key === "windows" ? "windows" : "mac");
    setMenuOpen(false);
    setPending(installers[key]);
  }

  /** Starts the file, and asks for the setup email. False means the email could not be sent. */
  async function startDownload(request?: SetupRequest): Promise<boolean> {
    if (!pending) return false;
    const a = document.createElement("a");
    a.href = `/api/releases/download/${encodeURIComponent(pending.name)}`;
    a.download = pending.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Signed in: tick off "download the app" in their dashboard setup steps.
    const userId = getUserId();
    if (userId && version) recordDownload(userId, version).catch(() => {});
    if (!request) return true;
    try {
      const response = await fetch("/api/downloads/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        keepalive: true,
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  const platformIcon = (key: PlatformKey, size: number, className?: string) =>
    key === "windows" ? <WindowsIcon size={size} className={className} /> : <AppleIcon size={size} />;

  return (
    <div className={`${shared.home} min-h-screen flex flex-col`}>
      <MarketingHeader />
      <main className={styles.page}>
        {pending && <DownloadDialog dismiss={() => setPending(undefined)} start={startDownload} />}

        <section className={styles.hero}>
          <div className={`${styles.wrap} ${styles.heroInner}`}>
            <p className={styles.release}>Latest stable release</p>
            <h1>Download <span>MakeChurchEazy</span></h1>
            <p className={styles.lead}>Present Bible verses, lyrics and media with OBS, vMix or on their own.</p>

            {error ? (
              <p className={styles.note} role="alert">
                We couldn’t load the download.{" "}
                <button type="button" className={styles.link} onClick={() => window.location.reload()}>Try again</button>
              </p>
            ) : (
              <div className={styles.split} ref={split}>
                <button type="button" className={styles.main} disabled={!installer} onClick={() => choose(platform)}>
                  {release ? platformIcon(platform, 24) : <Loader2 size={22} className="animate-spin" aria-hidden />}
                  {selected.button}
                </button>
                <button type="button" ref={moreButton} className={styles.more} disabled={!release} aria-label="Other downloads"
                  aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
                  <ChevronDown size={24} aria-hidden />
                </button>
                {menuOpen && (
                  <ul className={styles.menu}>
                    {PLATFORMS.filter((item) => installers[item.key]).map((item) => (
                      <li key={item.key}>
                        <button type="button" onClick={() => choose(item.key)}>{platformIcon(item.key, 20, styles.windows)} {item.name}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.platforms}`}>
          <h2 className={styles.title}>Choose your platform</h2>
          <div className={styles.cards}>
            {PLATFORMS.map((item) => (
              <button key={item.key} type="button" className={styles.card} aria-pressed={platform === item.key}
                disabled={!installers[item.key]} onClick={() => choose(item.key)}>
                {platformIcon(item.key, 38, styles.windows)}
                <span><strong>{item.name}</strong><small>{item.detail}</small></span>
                {platform === item.key ? <SelectedIcon /> : <Download size={28} aria-hidden />}
              </button>
            ))}
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.columns}`}>
          <div>
            <div className={styles.guideHead}>
              <h2 className={styles.title}>Installation guide</h2>
              <div className={styles.tabs} role="group" aria-label="Show steps for">
                <button type="button" aria-pressed={guide === "mac"} onClick={() => setGuide("mac")}><AppleIcon size={18} /> macOS</button>
                <button type="button" aria-pressed={guide === "windows"} onClick={() => setGuide("windows")}><WindowsIcon size={17} /> Windows</button>
              </div>
            </div>
            <ol className={styles.steps}>{STEPS[guide].map((step) => <li key={step}>{step}</li>)}</ol>
          </div>

          <div>
            <h2 className={styles.title}>Help &amp; requirements</h2>
            <div className={styles.help}>
              <details name="help">
                <summary><Monitor size={26} aria-hidden /> System requirements <Plus size={22} aria-hidden /></summary>
                <div>
                  <dl>
                    <dt>Computer</dt><dd>Windows 10 or 11 (64-bit), or macOS 13 or later</dd>
                    <dt>Memory</dt><dd>4 GB. 8 GB is better for video.</dd>
                    <dt>Free space</dt><dd>500 MB for Bibles and themes</dd>
                    <dt>Streaming software (optional)</dt><dd>OBS Studio 30 or later, or vMix on Windows</dd>
                    <dt>Internet</dt><dd>Needed to sign in, sync and use AI features</dd>
                    {version && <><dt>Current version</dt><dd>{version}</dd></>}
                  </dl>
                </div>
              </details>
              <details name="help">
                <summary><CircleHelp size={26} aria-hidden /> Troubleshooting <Plus size={22} aria-hidden /></summary>
                <div>
                  <p><strong>Mac won’t open the app?</strong> Go to System Settings, then Privacy &amp; Security, and click Open Anyway.</p>
                  <p><strong>Windows shows a warning?</strong> Click More info, then Run anyway.</p>
                  <p><strong>Your browser blocked the download?</strong> Choose Keep, or get it from <a href={REPO_URL} target="_blank" rel="noopener noreferrer">our releases page</a>.</p>
                  <p><strong>Still stuck?</strong> Watch our <Link href="/tutorials">video tutorials</Link>.</p>
                </div>
              </details>
              <details name="help">
                <summary><CirclePlay size={26} aria-hidden /> Using OBS or vMix <Plus size={22} aria-hidden /></summary>
                <div>
                  <p><strong>OBS:</strong> in OBS, open Tools, then WebSocket Server Settings, and turn the server on. No OBS yet? <a href="https://obsproject.com" target="_blank" rel="noopener noreferrer">Get it free</a>.</p>
                  <p><strong>vMix (Windows):</strong> in vMix, open Settings, then Web Controller, and tick Enable.</p>
                  <p><strong>Neither?</strong> Use MakeChurchEazy Studio. It’s built in.</p>
                </div>
              </details>
            </div>
            <Link className={styles.link} href="/contact">Contact support <ArrowUpRight size={18} aria-hidden /></Link>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  );
}

function SelectedIcon() {
  return <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden><circle cx="15" cy="15" r="15" fill="currentColor" /><path d="m9 15.5 4 4 8-8.5" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
