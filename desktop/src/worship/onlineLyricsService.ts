import i18n from "../i18n";
import { invoke } from "@tauri-apps/api/core";
import { unicodeSearchNormalize } from "./unicodeUtils";

export interface OnlineLyricsSearchResult {
  id: string;
  sourceId: string;
  sourceName: string;
  title: string;
  artist: string;
  url: string;
  preview: string;
  lyrics: string;
  thumbnailUrl?: string | null;
  score?: number;
}

interface WordPressLyricsSource {
  sourceId: string;
  sourceName: string;
  apiUrl: string;
}

interface WpRenderedField {
  rendered?: string;
}

interface WpPost {
  link?: string;
  title?: WpRenderedField;
  content?: WpRenderedField;
  jetpack_featured_media_url?: string | null;
}

interface SpotifyOEmbedResponse {
  title?: string;
}

interface LrcLibTrack {
  id?: number;
  name?: string;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

type TauriWindow = Window & { __TAURI_INTERNALS__?: unknown };

const WORDPRESS_LYRICS_SOURCES: WordPressLyricsSource[] = [
  {
    sourceId: "gospellyricsng",
    sourceName: "GospellyricsNG",
    apiUrl: "https://gospellyricsng.com/wp-json/wp/v2/posts",
  },
  {
    sourceId: "nglyrics",
    sourceName: "NgLyrics",
    apiUrl: "https://www.nglyrics.net/wp-json/wp/v2/posts",
  },
  {
    sourceId: "ceenaija",
    sourceName: "CeeNaija",
    apiUrl: "https://www.ceenaija.com/wp-json/wp/v2/posts",
  },
  {
    sourceId: "gospelsongs",
    sourceName: "GospelSongs.com.ng",
    apiUrl: "https://gospelsongs.com.ng/wp-json/wp/v2/posts",
  },
];

const AFRICAN_GOSPEL_LYRICS_SOURCE: WordPressLyricsSource = {
  sourceId: "africangospellyrics",
  sourceName: "African Gospel Lyrics",
  apiUrl: "",
};

const ONLINE_LYRICS_RESULT_LIMIT = 12;
const ONLINE_LYRICS_CACHE_TTL_MS = 5 * 60 * 1000;
const SPOTIFY_TRACK_URL_PATTERN = /(?:open\.spotify\.com\/track\/|spotify:track:)([A-Za-z0-9]+)/i;
const onlineLyricsSearchCache = new Map<string, { timestamp: number; results: OnlineLyricsSearchResult[] }>();
const onlineLyricsSearchInflight = new Map<string, Promise<OnlineLyricsSearchResult[]>>();

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in (window as TauriWindow);
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }
  try {
    return JSON.stringify(error);
  } catch {
    return i18n.t("ui.unknownError");
  }
}

export function formatOnlineLyricsSearchError(error: unknown): string {
  const message = errorMessage(error);
  const lowerMessage = message.toLowerCase();

  if (
    lowerMessage.includes("unknown command")
    || lowerMessage.includes("command")
    || lowerMessage.includes("__tauri")
    || lowerMessage.includes("desktop backend")
  ) {
    return i18n.t("ui.onlineLyricsSearchNeedsTheDesktopApp", { message });
  }

  if (lowerMessage.includes("failed to fetch") || lowerMessage.includes("network")) {
    return i18n.t("ui.onlineLyricsSearchCouldNotReachThe");
  }

  return i18n.t("ui.onlineLyricsSearchFailed", { message });
}

function cleanInlineText(text: string): string {
  return text
    .replace(/\u00a0/g, " ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, "\"")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function htmlFragmentToText(html: string): string {
  const withLineBreaks = html
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6]|blockquote)\s*>/gi, "\n");

  if (typeof DOMParser !== "undefined") {
    const document = new DOMParser().parseFromString(withLineBreaks, "text/html");
    document.querySelectorAll("script, style, noscript").forEach((node) => node.remove());
    return normalizeTextBlock(document.body?.textContent ?? "");
  }

  return normalizeTextBlock(withLineBreaks.replace(/<[^>]+>/g, " "));
}

function normalizeTextBlock(text: string): string {
  const lines: string[] = [];
  let lastBlank = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = cleanInlineText(rawLine);
    if (!line) {
      if (!lastBlank && lines.length > 0) {
        lines.push("");
      }
      lastBlank = true;
      continue;
    }
    lines.push(line);
    lastBlank = false;
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function shouldBreakLyricsLine(line: string): boolean {
  const lowerLine = line.toLowerCase();
  return (
    lowerLine.startsWith("discover more from")
    || lowerLine.startsWith("subscribe to get")
    || lowerLine.startsWith("share on ")
    || lowerLine.startsWith("email a link")
    || lowerLine.startsWith("like loading")
    || lowerLine === "related"
    || lowerLine === "more"
    || lowerLine === "print"
    || lowerLine.includes("thanks for visiting")
    || lowerLine.includes("property and copyright")
    || lowerLine.includes("personal and educational purpose only")
  );
}

function shouldDropLyricsLine(line: string): boolean {
  const lowerLine = line.toLowerCase();
  return (
    line.length > 260
    || lowerLine.includes("gospellyricsng.com")
    || lowerLine.includes("nglyrics.net")
    || lowerLine.includes("download mp3")
    || lowerLine.includes("watch video")
    || lowerLine.includes("follow us")
    || lowerLine.includes("subscribe")
    || lowerLine.includes("share this")
    || lowerLine.includes("related posts")
    || lowerLine.includes("copyright")
    || lowerLine.includes("ceenaija")
    || lowerLine.includes("download here")
    || lowerLine.includes("get mp3 audio")
    || lowerLine.includes("stream, and share")
    || lowerLine.startsWith("lyrics:")
    || /\(opens in new window\)/i.test(line)
    || /^(share|tweet|pin|whatsapp|telegram|facebook|email|pinterest|tumblr|x|lyrics)$/i.test(line)
  );
}

function pruneLyricsText(text: string): string {
  const lines = normalizeTextBlock(text).split("\n");
  const lyricsStart = lines.findIndex((rawLine) => {
    const lowerLine = cleanInlineText(rawLine).toLowerCase();
    return lowerLine === "lyrics" || lowerLine.startsWith("lyrics:");
  });
  const searchableLines = lyricsStart >= 0 ? lines.slice(lyricsStart + 1) : lines;
  const keep: string[] = [];

  for (const rawLine of searchableLines) {
    const line = cleanInlineText(rawLine);

    if (!line) {
      if (keep.length > 0 && keep[keep.length - 1] !== "") {
        keep.push("");
      }
      continue;
    }

    if (shouldBreakLyricsLine(line)) {
      break;
    }

    if (shouldDropLyricsLine(line)) {
      continue;
    }

    keep.push(line);
  }

  return keep.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function cleanOnlineLyricsResult(result: OnlineLyricsSearchResult): OnlineLyricsSearchResult {
  const lyrics = pruneLyricsText(result.lyrics);
  const fallbackLyrics = lyrics || pruneLyricsText(result.preview);

  return {
    ...result,
    lyrics: fallbackLyrics,
    preview: buildPreview(fallbackLyrics || result.preview),
  };
}

function extractTitleArtist(rawTitle: string, fallbackText: string): { title: string; artist: string } {
  let title = cleanInlineText(rawTitle)
    .replace(/\s*\|\s*.*$/i, "")
    .replace(/\s*\(mp3\s*[&+]\s*lyrics\)\s*$/i, "")
    .replace(/\s*mp3\s*[&+]\s*lyrics\s*$/i, "")
    .replace(/\s*lyrics\s*$/i, "")
    .trim();
  let artist = "";
  const markerLines = fallbackText
    .split(/\r?\n/)
    .slice(0, 100)
    .map((line) => cleanInlineText(line));
  const lyricsMarkerLine = markerLines.find((line) => /^lyrics:\s+.+?\s+by\s+.+/i.test(line));
  const downloadMarkerLine = markerLines.find((line) =>
    /^download\s+.+?\s+(?:mp3\s+audio|audio|mp3)\s+by\s+.+/i.test(line),
  );
  const lyricsMarkerMatch = lyricsMarkerLine?.match(/^lyrics:\s+(.+?)\s+by\s+(.+)$/i);
  const downloadMarkerMatch = downloadMarkerLine?.match(/^download\s+(.+?)\s+(?:mp3\s+audio|audio|mp3)\s+by\s+(.+)$/i);

  if (lyricsMarkerMatch) {
    return {
      title: cleanInlineText(lyricsMarkerMatch[1]).replace(/\s*\(mp3\s*[&+]\s*lyrics\)\s*$/i, ""),
      artist: cleanInlineText(lyricsMarkerMatch[2]),
    };
  }

  if (downloadMarkerMatch) {
    return {
      title: cleanInlineText(downloadMarkerMatch[1]).replace(/\s*\(mp3\s*[&+]\s*lyrics\)\s*$/i, ""),
      artist: cleanInlineText(downloadMarkerMatch[2]),
    };
  }

  const byMatch = title.match(/^(.+?)\s+(?:by|ft\.?|feat\.?|featuring)\s+(.+)$/i);
  const dashMatch = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);

  if (byMatch) {
    title = cleanInlineText(byMatch[1]);
    artist = cleanInlineText(byMatch[2]);
  } else if (dashMatch) {
    title = cleanInlineText(dashMatch[1]);
    artist = cleanInlineText(dashMatch[2]);
  }

  if (!artist) {
    const firstLine = cleanInlineText(fallbackText.split(/\r?\n/).find(Boolean) ?? "");
    const fallbackMatch = firstLine.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (fallbackMatch && fallbackMatch[1].length <= 80 && fallbackMatch[2].length <= 120) {
      title = title || cleanInlineText(fallbackMatch[1]);
      artist = cleanInlineText(fallbackMatch[2]);
    }
  }

  return { title, artist };
}

function buildPreview(text: string): string {
  return normalizeTextBlock(text)
    .split("\n")
    .map((line) => cleanInlineText(line))
    .filter(Boolean)
    .slice(0, 3)
    .join(" / ")
    .slice(0, 180);
}

function stripLrcTimestamps(text: string): string {
  return text
    .split(/\r?\n/)
    .map((rawLine) => {
      let line = rawLine.trim();
      while (line.startsWith("[")) {
        const close = line.indexOf("]");
        if (close < 0) break;
        const tag = line.slice(1, close);
        const isTimestamp = /^\d{1,3}:\d{2}(?:\.\d{1,3})?$/.test(tag);
        const isMetadata = /^(?:ar|ti|al|by|offset):/i.test(tag);
        if (!isTimestamp && !isMetadata) break;
        line = line.slice(close + 1).trimStart();
      }
      return line;
    })
    .filter(Boolean)
    .join("\n");
}

function tokenize(value: string): string[] {
  return unicodeSearchNormalize(value)
    .split(" ")
    .filter((token) => token.length > 1);
}

function computeScore(query: string, title: string, artist: string, preview: string, lyrics: string): number {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return 0;
  }

  const titleText = `${title} ${artist}`.toLowerCase();
  const haystackTokens = new Set(tokenize(`${title} ${artist} ${preview} ${lyrics.slice(0, 1200)}`));
  let score = 0;

  for (const token of queryTokens) {
    if (titleText.includes(token)) {
      score += 28;
    } else if (haystackTokens.has(token)) {
      score += 12;
    }
  }

  if (titleText.includes(query.toLowerCase())) {
    score += 60;
  }

  return score;
}

export function isSpotifyTrackLyricsQuery(query: string): boolean {
  return SPOTIFY_TRACK_URL_PATTERN.test(query);
}

async function resolveSpotifyTrackTitle(query: string): Promise<string> {
  const response = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(query)}`, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Spotify returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as SpotifyOEmbedResponse;
  const title = cleanInlineText(payload.title ?? "");

  if (!title) {
    throw new Error(i18n.t("ui.spotifyDidNotReturnATrackTitle"));
  }

  return title;
}

async function resolveLyricsSearchQuery(query: string): Promise<string> {
  if (!isSpotifyTrackLyricsQuery(query)) {
    return query;
  }

  return resolveSpotifyTrackTitle(query);
}

function buildWordPressResult(
  source: WordPressLyricsSource,
  post: WpPost,
  query: string
): OnlineLyricsSearchResult | null {
  const url = cleanInlineText(post.link ?? "");
  const rawTitle = htmlFragmentToText(post.title?.rendered ?? "");
  const rawContent = post.content?.rendered ?? "";
  const contentText = htmlFragmentToText(rawContent);
  const lyrics = pruneLyricsText(contentText);
  const { title, artist } = extractTitleArtist(rawTitle, contentText);
  const preview = buildPreview(lyrics || contentText);
  const score = computeScore(query, title, artist, preview, lyrics);

  if (!url || !title || (lyrics.length < 40 && preview.length < 24) || score < 12) {
    return null;
  }

  return {
    id: `${source.sourceId}:${url}`,
    sourceId: source.sourceId,
    sourceName: source.sourceName,
    title,
    artist,
    url,
    preview,
    lyrics,
    thumbnailUrl: post.jetpack_featured_media_url ?? null,
    score,
  };
}

async function searchWordPressLyricsSource(
  source: WordPressLyricsSource,
  query: string
): Promise<OnlineLyricsSearchResult[]> {
  const url = new URL(source.apiUrl);
  url.searchParams.set("search", query);
  url.searchParams.set("per_page", "8");
  url.searchParams.set("_fields", "link,title,content,jetpack_featured_media_url");

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`${source.sourceName} returned HTTP ${response.status}`);
  }

  const posts = (await response.json()) as WpPost[];
  if (!Array.isArray(posts)) {
    throw new Error(i18n.t("ui.returnedAnInvalidResponse", { sourceName: source.sourceName }));
  }

  return posts
    .map((post) => buildWordPressResult(source, post, query))
    .filter((result): result is OnlineLyricsSearchResult => result !== null);
}

async function searchAfricanGospelLyricsSource(query: string): Promise<OnlineLyricsSearchResult[]> {
  const searchUrl = new URL("https://africangospellyrics.com/");
  searchUrl.searchParams.set("s", query);

  const response = await fetch(searchUrl.toString(), {
    headers: { Accept: "text/html" },
  });

  if (!response.ok) {
    throw new Error(`${AFRICAN_GOSPEL_LYRICS_SOURCE.sourceName} returned HTTP ${response.status}`);
  }

  if (typeof DOMParser === "undefined") {
    throw new Error(i18n.t("ui.requiresABrowserParser", { sourceName: AFRICAN_GOSPEL_LYRICS_SOURCE.sourceName }));
  }

  const searchDocument = new DOMParser().parseFromString(await response.text(), "text/html");
  const posts = Array.from(searchDocument.querySelectorAll("div.post")).slice(0, 5);
  const settledResults = await Promise.allSettled(
    posts.map(async (post) => {
      const link = post.querySelector<HTMLAnchorElement>("h2.post-title a");
      const url = cleanInlineText(link?.href ?? "");
      const title = cleanInlineText(link?.textContent ?? "");
      if (!url || !title) return null;

      const detailResponse = await fetch(url, {
        headers: { Accept: "text/html" },
      });
      if (!detailResponse.ok) return null;

      const detailDocument = new DOMParser().parseFromString(await detailResponse.text(), "text/html");
      const rawContent = detailDocument.querySelector("div.post-content")?.innerHTML ?? "";
      return buildWordPressResult(
        AFRICAN_GOSPEL_LYRICS_SOURCE,
        {
          link: url,
          title: { rendered: title },
          content: { rendered: rawContent },
        },
        query,
      );
    }),
  );

  return settledResults
    .flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))
    .filter((result): result is OnlineLyricsSearchResult => result !== null)
    .sort((left, right) => (right.score ?? 0) - (left.score ?? 0));
}

function buildLrcLibResult(track: LrcLibTrack, query: string): OnlineLyricsSearchResult | null {
  const id = typeof track.id === "number" ? String(track.id) : "";
  const plainLyrics = pruneLyricsText(track.plainLyrics ?? "");
  const syncedLyrics = pruneLyricsText(stripLrcTimestamps(track.syncedLyrics ?? ""));
  const lyrics = plainLyrics || syncedLyrics;
  const title = cleanInlineText(track.trackName ?? track.name ?? "");
  const artist = cleanInlineText(track.artistName ?? "");
  const preview = buildPreview(lyrics);
  const score = computeScore(query, title, artist, preview, lyrics);

  if (!id || track.instrumental || !title || lyrics.length < 40 || score < 12) {
    return null;
  }

  return {
    id: `lrclib:${id}`,
    sourceId: "lrclib",
    sourceName: "LRCLIB",
    title,
    artist,
    url: `https://lrclib.net/api/get/${id}`,
    preview,
    lyrics,
    thumbnailUrl: null,
    score,
  };
}

async function searchLrcLibLyricsSource(query: string): Promise<OnlineLyricsSearchResult[]> {
  const url = new URL("https://lrclib.net/api/search");
  url.searchParams.set("q", query);

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "Lrclib-Client": "MakeChurchEasy/1.0",
    },
  });

  if (!response.ok) {
    throw new Error(`LRCLIB returned HTTP ${response.status}`);
  }

  const tracks = (await response.json()) as LrcLibTrack[];
  if (!Array.isArray(tracks)) {
    throw new Error(i18n.t("ui.lrclibReturnedAnInvalidResponse"));
  }

  return tracks
    .map((track) => buildLrcLibResult(track, query))
    .filter((result): result is OnlineLyricsSearchResult => result !== null);
}

async function searchOnlineSongLyricsFallback(query: string): Promise<OnlineLyricsSearchResult[]> {
  const sourceSearches = [
    () => searchLrcLibLyricsSource(query),
    ...WORDPRESS_LYRICS_SOURCES.map((source) => () => searchWordPressLyricsSource(source, query)),
    () => searchAfricanGospelLyricsSource(query),
  ];
  const settledResults = await Promise.allSettled(sourceSearches.map((search) => search()));
  const results = settledResults.flatMap((result) => (result.status === "fulfilled" ? result.value : []));

  if (results.length === 0 && settledResults.every((result) => result.status === "rejected")) {
    const firstError = settledResults.find((result) => result.status === "rejected");
    throw new Error(
      firstError?.reason
        ? errorMessage(firstError.reason)
        : i18n.t("ui.noOnlineLyricsSourcesResponded"),
    );
  }

  const seenUrls = new Set<string>();
  return results
    .filter((result) => {
      const key = result.url.toLowerCase();
      if (seenUrls.has(key)) {
        return false;
      }
      seenUrls.add(key);
      return true;
    })
    .sort((left, right) => (right.score ?? 0) - (left.score ?? 0))
    .slice(0, ONLINE_LYRICS_RESULT_LIMIT);
}

export async function searchOnlineSongLyrics(query: string): Promise<OnlineLyricsSearchResult[]> {
  const trimmedQuery = query.trim();
  if (trimmedQuery.length < 3) {
    return [];
  }
  const resolvedQuery = await resolveLyricsSearchQuery(trimmedQuery);
  const cacheKey = cleanInlineText(resolvedQuery).toLowerCase();
  const now = Date.now();
  const cached = onlineLyricsSearchCache.get(cacheKey);
  if (cached && now - cached.timestamp < ONLINE_LYRICS_CACHE_TTL_MS) {
    return cached.results;
  }

  const inflight = onlineLyricsSearchInflight.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const request = (async () => {
    let invokeError: unknown = null;

    if (hasTauriRuntime()) {
      try {
        const results = await invoke<OnlineLyricsSearchResult[]>("search_online_song_lyrics", {
          query: resolvedQuery,
        });

        const cleaned = Array.isArray(results) ? results.map(cleanOnlineLyricsResult) : [];
        onlineLyricsSearchCache.set(cacheKey, { timestamp: Date.now(), results: cleaned });
        return cleaned;
      } catch (error) {
        invokeError = error;
        console.warn("[onlineLyricsService] Desktop lyrics search failed; trying browser fallback:", error);
      }
    }

    try {
      const cleaned = (await searchOnlineSongLyricsFallback(resolvedQuery)).map(cleanOnlineLyricsResult);
      onlineLyricsSearchCache.set(cacheKey, { timestamp: Date.now(), results: cleaned });
      return cleaned;
    } catch (fallbackError) {
      if (invokeError) {
        throw new Error(
          i18n.t("ui.desktopSearchFailedBrowserFallbackFailed", { value: errorMessage(invokeError), value2: errorMessage(fallbackError) })
        );
      }

      if (!hasTauriRuntime()) {
        throw new Error(i18n.t("ui.desktopBackendIsUnavailableBrowserFallbackFailed", { value: errorMessage(fallbackError) }));
      }

      throw fallbackError;
    }
  })();

  onlineLyricsSearchInflight.set(cacheKey, request);
  try {
    return await request;
  } finally {
    onlineLyricsSearchInflight.delete(cacheKey);
  }
}
