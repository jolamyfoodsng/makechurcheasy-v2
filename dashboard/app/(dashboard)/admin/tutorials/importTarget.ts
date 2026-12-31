/**
 * Decides which playlist a YouTube import belongs to on the Tutorials admin page.
 *
 * Importing a different YouTube playlist must never fill in the playlist that happens to be open:
 * publishing would then replace it, and the page could only ever hold one.
 */

export interface ImportablePlaylist {
  playlistId: string;
  youtubePlaylistUrl?: string;
}

/** The list id in a YouTube playlist link, or "" when there is none. */
export function youtubeListId(url: string | undefined): string {
  return url?.match(/[?&]list=([A-Za-z0-9_-]+)/)?.[1] ?? "";
}

export type ImportTarget<T> =
  | { kind: "current" } // fill in the form that is open
  | { kind: "existing"; playlist: T } // this YouTube playlist is already here: open and refresh it
  | { kind: "new" }; // start a separate playlist

export function pickImportTarget<T extends ImportablePlaylist>(
  imported: { playlistId: string; youtubePlaylistUrl: string },
  playlists: T[],
  open: { selectedId: string | null; youtubePlaylistUrl?: string },
): ImportTarget<T> {
  const listId = youtubeListId(imported.youtubePlaylistUrl);
  const openListId = youtubeListId(open.youtubePlaylistUrl);
  if (listId && openListId === listId) return { kind: "current" };

  const existing = playlists.find(
    (p) => p.playlistId === imported.playlistId || (listId !== "" && youtubeListId(p.youtubePlaylistUrl) === listId),
  );
  if (existing) return { kind: "existing", playlist: existing };

  // A new, unsaved form with no YouTube link yet: keep the title and details typed so far.
  if (!open.selectedId && !openListId) return { kind: "current" };
  return { kind: "new" };
}

export interface MergeableVideo {
  videoId: string;
  youtubeUrl: string;
  title: string;
  sortOrder: number;
}

/** The video id in a YouTube link; falls back to the stored id. */
function videoKey(video: MergeableVideo): string {
  const fromUrl = video.youtubeUrl.match(/(?:[?&]v=|youtu\.be\/|\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})/)?.[1];
  return fromUrl ?? video.videoId;
}

/**
 * Adds the videos YouTube has that the playlist doesn't. Videos already there are kept exactly as
 * the admin left them (hidden, featured, tags, hand-written titles), and none are removed.
 */
export function mergeImportedVideos<T extends MergeableVideo>(current: T[], incoming: T[]): T[] {
  const kept = current.filter((v) => v.youtubeUrl.trim() || v.title.trim());
  const known = new Set(kept.map(videoKey));
  const added = incoming.filter((v) => !known.has(videoKey(v)));
  return [...kept, ...added].map((v, sortOrder) => ({ ...v, sortOrder }));
}
