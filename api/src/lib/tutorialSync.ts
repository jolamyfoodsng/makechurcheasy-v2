/**
 * tutorialSync.ts: keeps the Tutorials section in step with YouTube.
 *
 * For every enabled tutorial playlist that has a YouTube playlist link, it checks YouTube,
 * adds videos that are not in the playlist yet, and (when switched on) tells users about them
 * with one in-app announcement and one email. Only PUBLIC videos are added: unlisted, private
 * and still-processing videos are skipped. Public status is confirmed with the YouTube Data API,
 * which needs YOUTUBE_API_KEY (a read-only key; no sign-in or channel access is needed).
 *
 * Safe by default: the sync is OFF until an admin turns it on, and a video is announced only once.
 */

import clientPromise from "./mongodb";
import { COLLECTIONS, ensureIndexes } from "./db";
import {
  extractYouTubePlaylistId,
  fetchPlaylistFromApi,
  unescapeXml,
  type TutorialPlaylistDocument,
  type TutorialVideoDocument,
} from "./tutorialPlaylists";
import { createAnnouncement } from "./announcements";
import { createBroadcastCampaign } from "./broadcastEmail";

const SETTINGS_COLLECTION = "tutorial_sync";
const ALERTS_COLLECTION = "tutorial_video_alerts";
const SETTINGS_ID = "settings";
const SYSTEM_USER = "tutorial-sync";

/** The scheduler calls us every 15 minutes; we only talk to YouTube this often. */
export const TUTORIAL_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** Older videos found for the first time are added quietly: they are not "new". */
const ALERT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const EMAIL_DRIP_BATCH = 1000;

export interface TutorialSyncSettings {
  enabled: boolean;
  notifyInApp: boolean;
  notifyEmail: boolean;
  lastRunAt: string | null;
  lastResult: TutorialSyncResult | null;
}

export interface TutorialSyncResult {
  ranAt: string;
  playlistsChecked: number;
  videosAdded: number;
  videosSkippedNotPublic: number;
  alerted: number;
  publicCheck: "verified" | "unverified";
  errors: string[];
}

export interface FeedVideo {
  videoId: string;
  title: string;
  description: string;
  publishedAt: string;
  thumbnailUrl: string;
}

const DEFAULT_SETTINGS: TutorialSyncSettingsDoc = {
  enabled: false,
  notifyInApp: true,
  notifyEmail: true,
  lastRunAt: null,
  lastResult: null,
};

type TutorialSyncSettingsDoc = TutorialSyncSettings & { _id?: string };

async function settingsCollection() {
  const client = await clientPromise;
  return client.db().collection<TutorialSyncSettingsDoc>(SETTINGS_COLLECTION);
}

export async function getTutorialSyncSettings(): Promise<TutorialSyncSettings> {
  const doc = await (await settingsCollection()).findOne({ _id: SETTINGS_ID });
  return { ...DEFAULT_SETTINGS, ...(doc ?? {}), _id: undefined } as TutorialSyncSettings;
}

export async function updateTutorialSyncSettings(
  patch: Partial<Pick<TutorialSyncSettings, "enabled" | "notifyInApp" | "notifyEmail">>,
): Promise<TutorialSyncSettings> {
  const set: Record<string, boolean> = {};
  for (const key of ["enabled", "notifyInApp", "notifyEmail"] as const) {
    if (typeof patch[key] === "boolean") set[key] = patch[key] as boolean;
  }
  if (Object.keys(set).length) {
    await (await settingsCollection()).updateOne({ _id: SETTINGS_ID }, { $set: set }, { upsert: true });
  }
  return getTutorialSyncSettings();
}

/** Reads the 11-character YouTube id out of a saved video link. */
export function videoIdFromUrl(url: string): string | null {
  const match = url.match(/(?:[?&]v=|youtu\.be\/|\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : null;
}

/** The id format the admin tutorials page saves ("video-" plus the lowercased YouTube id). */
export function tutorialVideoKey(youtubeId: string): string {
  return `video-${youtubeId.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

/** "PT1H2M3S" -> "1:02:03". */
export function formatIsoDuration(iso: string): string {
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return "";
  const [h, m, s] = [Number(match[1] ?? 0), Number(match[2] ?? 0), Number(match[3] ?? 0)];
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function parsePlaylistFeed(xml: string): FeedVideo[] {
  const videos: FeedVideo[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match: RegExpExecArray | null;
  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];
    const videoId = (entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1] || "";
    const title = unescapeXml((entry.match(/<title>([^<]+)<\/title>/) || [])[1] || "").trim();
    if (!videoId || !title) continue;
    videos.push({
      videoId,
      title,
      description: unescapeXml((entry.match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1] || "").trim().slice(0, 1000),
      publishedAt: (entry.match(/<published>([^<]+)<\/published>/) || [])[1] || "",
      thumbnailUrl:
        (entry.match(/<media:thumbnail[^>]+url="([^"]+)"/) || [])[1] || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    });
  }
  return videos;
}

async function fetchFeed(playlistId: string): Promise<FeedVideo[]> {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
  });
  if (!res.ok) throw new Error(`YouTube returned ${res.status} for playlist ${playlistId}`);
  return parsePlaylistFeed(await res.text());
}

/**
 * The playlist's videos: from the official API when a key is set, otherwise (or if that fails) from
 * YouTube's public feed, which has no uptime promise and has returned 503 for every playlist.
 */
export async function fetchPlaylistVideos(playlistId: string, apiKey: string): Promise<FeedVideo[]> {
  if (!apiKey) return fetchFeed(playlistId);
  try {
    return (await fetchPlaylistFromApi(playlistId, apiKey)).videos;
  } catch (apiError) {
    try {
      return await fetchFeed(playlistId);
    } catch {
      // The API's reason is the useful one: it is the route we rely on.
      throw apiError;
    }
  }
}

/** Which of these videos are public and finished processing, with their lengths. Needs YOUTUBE_API_KEY. */
async function checkPublic(ids: string[], apiKey: string): Promise<Map<string, { duration: string }>> {
  const result = new Map<string, { duration: string }>();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const url =
      `https://www.googleapis.com/youtube/v3/videos?part=status,contentDetails&id=${chunk.join(",")}` +
      `&key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`YouTube API returned ${res.status}`);
    const body = (await res.json()) as {
      items?: Array<{ id: string; status?: { privacyStatus?: string; uploadStatus?: string }; contentDetails?: { duration?: string } }>;
    };
    for (const item of body.items ?? []) {
      if (item.status?.privacyStatus === "public" && item.status?.uploadStatus === "processed") {
        result.set(item.id, { duration: formatIsoDuration(item.contentDetails?.duration ?? "") });
      }
    }
  }
  return result;
}

interface NewVideo {
  feed: FeedVideo;
  duration: string;
}

/**
 * The video's 16:9 thumbnail for the announcement. The large one only exists for HD uploads; the
 * medium one always does, and unlike the feed's hqdefault it has no black bars.
 */
export async function announcementThumbnail(videoId: string): Promise<string> {
  const base = `https://i.ytimg.com/vi/${videoId}`;
  try {
    const res = await fetch(`${base}/maxresdefault.jpg`, { method: "HEAD" });
    if (res.ok) return `${base}/maxresdefault.jpg`;
  } catch {
    // Fall back below.
  }
  return `${base}/mqdefault.jpg`;
}

/** The thumbnail with the "New tutorial" strip, drawn by /api/tutorials/announcement-image. */
export function announcementImageUrl(videoId: string): string {
  const site = process.env.NEXT_PUBLIC_APP_URL || "https://makechurcheazy.com";
  return `${site.replace(/\/$/, "")}/api/tutorials/announcement-image?v=${encodeURIComponent(videoId)}`;
}

async function announce(videos: NewVideo[], settings: TutorialSyncSettings): Promise<void> {
  const first = videos[0].feed;
  const many = videos.length > 1;
  const link = `https://www.youtube.com/watch?v=${first.videoId}`;
  const title = many ? `${videos.length} new tutorials are out` : "New tutorial: " + first.title;
  const names = videos.map((v) => v.feed.title).join("; ");
  const message = many
    ? `Fresh how-to videos just landed in Tutorials: ${names}.`
    : `${first.title}. A new how-to video is now in Tutorials.`;

  if (settings.notifyInApp) {
    await createAnnouncement(
      {
        title,
        message,
        audience: "all_users",
        surfaces: ["dashboard", "desktop"],
        tone: "info",
        // A clickable picture in the apps already installed; the link below is what a click opens.
        layout: "image_only",
        imageUrl: announcementImageUrl(first.videoId),
        ctaLabel: "Watch now",
        ctaUrl: link,
        status: "active",
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      },
      SYSTEM_USER,
    );
  }

  if (settings.notifyEmail) {
    const bodyText = many
      ? `We just added ${videos.length} new tutorials:\n\n${videos.map((v) => `- ${v.feed.title}`).join("\n")}\n\nEach one is a short, step-by-step video you can follow along with.`
      : `We just added a new tutorial: ${first.title}.\n\nIt is a short, step-by-step video you can follow along with.`;
    await createBroadcastCampaign(
      {
        subject: many ? `${videos.length} new Make Church Eazy tutorials` : `New tutorial: ${first.title}`.slice(0, 90),
        bodyText,
        ctaLabel: many ? "See the tutorials" : "Watch the tutorial",
        ctaUrl: link,
        audience: "all_users",
        nickname: "new-tutorial",
        dripBatchSize: EMAIL_DRIP_BATCH,
        // A minute ahead, so the scheduler's broadcast step picks it up as a normal scheduled send.
        scheduledFor: new Date(Date.now() + 60_000).toISOString(),
      },
      SYSTEM_USER,
      { recipients: 0, sent: 0, failed: 0, skippedOptOut: 0, capped: false },
    );
  }
}

/**
 * Checks YouTube and adds new public videos. `force` skips the "only every few hours" gate
 * and the on/off switch (used by the admin "Sync now" button).
 */
export async function runTutorialSync(options: { force?: boolean; dryRun?: boolean } = {}): Promise<TutorialSyncResult | { skipped: string }> {
  const settings = await getTutorialSyncSettings();
  if (!options.force) {
    if (!settings.enabled) return { skipped: "off" };
    if (settings.lastRunAt && Date.now() - new Date(settings.lastRunAt).getTime() < TUTORIAL_SYNC_INTERVAL_MS) {
      return { skipped: "not due yet" };
    }
  }

  await ensureIndexes();
  const client = await clientPromise;
  const db = client.db();
  const playlists = db.collection<TutorialPlaylistDocument>(COLLECTIONS.TUTORIAL_PLAYLISTS);
  const alerts = db.collection<{ videoId: string; alertedAt: string }>(ALERTS_COLLECTION);
  await alerts.createIndex({ videoId: 1 }, { unique: true });

  const apiKey = process.env.YOUTUBE_API_KEY || "";
  const result: TutorialSyncResult = {
    ranAt: new Date().toISOString(),
    playlistsChecked: 0,
    videosAdded: 0,
    videosSkippedNotPublic: 0,
    alerted: 0,
    publicCheck: apiKey ? "verified" : "unverified",
    errors: [],
  };
  const toAlert: NewVideo[] = [];

  const docs = await playlists
    .find({ enabled: true, youtubePlaylistUrl: { $regex: "." } })
    .toArray();

  for (const playlist of docs) {
    const listId = playlist.youtubePlaylistUrl ? extractYouTubePlaylistId(playlist.youtubePlaylistUrl) : null;
    if (!listId) continue;
    result.playlistsChecked += 1;
    try {
      const known = new Set(playlist.videos.map((v) => videoIdFromUrl(v.youtubeUrl)).filter(Boolean) as string[]);
      const fresh = (await fetchPlaylistVideos(listId, apiKey)).filter((v) => !known.has(v.videoId));
      if (!fresh.length) continue;

      // Only public, finished videos are added. Without an API key we cannot tell unlisted from public.
      const publicInfo = apiKey ? await checkPublic(fresh.map((v) => v.videoId), apiKey) : null;
      let sortOrder = playlist.videos.reduce((max, v) => Math.max(max, v.sortOrder), -1) + 1;

      // Oldest first, so the playlist order matches the upload order.
      for (const feed of [...fresh].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))) {
        if (publicInfo && !publicInfo.has(feed.videoId)) {
          result.videosSkippedNotPublic += 1;
          continue;
        }
        const duration = publicInfo?.get(feed.videoId)?.duration ?? "";
        const video: TutorialVideoDocument = {
          videoId: tutorialVideoKey(feed.videoId),
          title: feed.title.slice(0, 180),
          description: feed.description.slice(0, 1_200),
          youtubeUrl: `https://www.youtube.com/watch?v=${feed.videoId}`,
          thumbnailUrl: feed.thumbnailUrl,
          duration: duration || undefined,
          tags: [],
          release: "current",
          featured: false,
          enabled: true,
          sortOrder: sortOrder++,
        };
        if (options.dryRun) {
          result.videosAdded += 1;
          continue;
        }
        // The filter keeps a second overlapping run from adding the same video twice.
        const added = await playlists.updateOne(
          { playlistId: playlist.playlistId, "videos.videoId": { $ne: video.videoId } },
          { $push: { videos: video }, $set: { updatedAt: new Date().toISOString(), updatedBy: SYSTEM_USER } },
        );
        if (!added.modifiedCount) continue;
        result.videosAdded += 1;

        // "Sync now" while the sync is switched off still adds videos, but never alerts anyone.
        const isRecent = settings.enabled && feed.publishedAt && Date.now() - new Date(feed.publishedAt).getTime() < ALERT_WINDOW_MS;
        if (!isRecent) continue;
        try {
          await alerts.insertOne({ videoId: feed.videoId, alertedAt: new Date().toISOString() });
          toAlert.push({ feed, duration });
        } catch {
          // Already announced before (for example the video was removed and added back).
        }
      }
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  if (toAlert.length && !options.dryRun) {
    try {
      await announce(toAlert, settings);
      result.alerted = toAlert.length;
    } catch (error) {
      result.errors.push(`Alert failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (!options.dryRun) {
    await (await settingsCollection()).updateOne(
      { _id: SETTINGS_ID },
      { $set: { lastRunAt: result.ranAt, lastResult: result } },
      { upsert: true },
    );
  }
  return result;
}
