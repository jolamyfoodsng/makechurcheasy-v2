/**
 * tutorialButtons.ts — the link behind each page's "Watch tutorial" button.
 *
 * Set in Admin → Tutorial buttons. The app downloads the links when it starts, when the
 * connection comes back, when the window regains focus (at most every 5 minutes) and every
 * 30 minutes, and keeps the last copy for offline use. Until the first download, every page opens
 * its default video. After that, a page with no link here shows no button:
 * the server leaves out pages that are switched off or have no link.
 */
import { useSyncExternalStore } from "react";
import { getEnvConfig } from "./envConfig";
import { DEFAULT_TUTORIAL_URLS, TUTORIAL_PAGE_KEYS, type TutorialPageKey } from "./tutorialPages";

export type TutorialLinks = Partial<Record<TutorialPageKey, string>>;

const STORAGE_KEY = "mce.tutorial-buttons.v1";
const REFRESH_EVERY_MS = 30 * 60 * 1000;
const FOCUS_REFRESH_MIN_MS = 5 * 60 * 1000;

let links: TutorialLinks | null = null;
const listeners = new Set<() => void>();

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** The links in an answer or saved copy, or null when it is not one. Unknown pages and unsafe links are left out. */
export function readTutorialLinks(value: unknown): TutorialLinks | null {
  const raw = (value as { links?: unknown } | null)?.links;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: TutorialLinks = {};
  for (const key of TUTORIAL_PAGE_KEYS) {
    const url = (raw as Record<string, unknown>)[key];
    if (isHttpsUrl(url)) out[key] = url;
  }
  return out;
}

function loadSaved(): TutorialLinks {
  try {
    return readTutorialLinks(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")) ?? DEFAULT_TUTORIAL_URLS;
  } catch {
    return DEFAULT_TUTORIAL_URLS;
  }
}

/** The page's link, or undefined when it shows no button. */
export function getTutorialLink(page: TutorialPageKey): string | undefined {
  links ??= loadSaved();
  return links[page];
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Like getTutorialLink, and updates the page when the admin's change arrives. */
export function useTutorialLink(page: TutorialPageKey): string | undefined {
  const read = () => getTutorialLink(page);
  return useSyncExternalStore(subscribe, read, read);
}

async function download(): Promise<TutorialLinks | null> {
  const { apiBaseUrl, authApiUrl } = getEnvConfig();
  for (const base of new Set([apiBaseUrl, authApiUrl].filter(Boolean).map((url) => url.replace(/\/+$/, "")))) {
    try {
      const answer = await fetch(`${base}/api/tutorials/page-buttons`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
      const next = answer.ok ? readTutorialLinks(await answer.json()) : null;
      if (next) return next;
    } catch {
      // Try the next address. With none, the last copy stays in use.
    }
  }
  return null;
}

let refreshing: Promise<void> | null = null;
export function refreshTutorialButtons(): Promise<void> {
  if (!navigator.onLine) return Promise.resolve();
  refreshing ??= (async () => {
    const next = await download();
    if (!next) return;
    links = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ links: next }));
    } catch {
      // Storage is full: the links still apply until the app closes.
    }
    listeners.forEach((listener) => listener());
  })().finally(() => { refreshing = null; });
  return refreshing;
}

let started = false;
/** Keeps the links up to date while the app is open. */
export function startTutorialButtons(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  let last = 0;
  const again = () => { last = Date.now(); void refreshTutorialButtons(); };
  again();
  window.addEventListener("online", again);
  window.addEventListener("focus", () => { if (Date.now() - last > FOCUS_REFRESH_MIN_MS) again(); });
  window.setInterval(again, REFRESH_EVERY_MS);
}
