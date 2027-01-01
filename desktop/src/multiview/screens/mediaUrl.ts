import { getOverlayBaseUrlSync } from "../../services/overlayUrl";

/** The app's local address can change between starts, so the file name is what counts. */
export function mediaBoxUrl(item: { url: string; diskFileName?: string }): string {
  return item.diskFileName ? `${getOverlayBaseUrlSync()}/uploads/${encodeURIComponent(item.diskFileName)}` : item.url;
}
