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
