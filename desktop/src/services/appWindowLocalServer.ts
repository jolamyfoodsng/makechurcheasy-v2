/**
 * appWindowLocalServer.ts — lets the Dock talk to the app's local server from an app window.
 *
 * Inside OBS the Dock is loaded from the local server (http://127.0.0.1:45678), so requests such as
 * `/api/auth/status` reach it. The vMix Dock is a window of the app itself, where the same address
 * points at the app's bundled files: it answers with index.html. The Dock then looked signed out
 * while the app was signed in. Here those requests are sent to the local server instead.
 */
import { getInAppPreviewBaseUrlSync } from "./overlayUrl";

const LOCAL_SERVER_PATH = /^\/(?:api|uploads)\//;

type PageLocation = Pick<Location, "protocol" | "hostname" | "host" | "href">;

/** True when the page comes from the installed app's own files, not from an http server. */
export function isBundledAppPage(location: PageLocation): boolean {
  return location.protocol === "tauri:" || location.hostname === "tauri.localhost";
}

/** The local server address for a request to this page's own `/api/` or `/uploads/`, else null. */
export function toLocalServerUrl(url: string, location: PageLocation, base: string): string | null {
  let target: URL;
  try {
    target = new URL(url, location.href);
  } catch {
    return null;
  }
  if (target.protocol !== location.protocol || target.host !== location.host) return null;
  if (!LOCAL_SERVER_PATH.test(target.pathname)) return null;
  return `${base}${target.pathname}${target.search}`;
}

/**
 * The local server is another origin for an app window. A JSON POST would first need a permission
 * request that some of its endpoints (save-media, save-dock-data) do not answer. The server reads
 * the body as JSON whatever its type, so send it as plain text, which needs no permission request.
 */
function withoutPreflight(init: RequestInit | undefined): RequestInit | undefined {
  if (init?.method?.toUpperCase() !== "POST" || typeof init.body !== "string") return init;
  const headers = new Headers(init.headers);
  if (!headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return init;
  headers.set("Content-Type", "text/plain;charset=UTF-8");
  return { ...init, headers };
}

/** Call once, before the Dock makes any request. Does nothing in OBS, a browser or development. */
export function routeDockRequestsToLocalServer(): void {
  if (!isBundledAppPage(window.location)) return;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === "string" || input instanceof URL) {
      const url = toLocalServerUrl(String(input), window.location, getInAppPreviewBaseUrlSync());
      if (url) return nativeFetch(url, withoutPreflight(init));
    }
    return nativeFetch(input, init);
  };
}
