import { afterEach, describe, expect, it, vi } from "vitest";
import { isBundledAppPage, routeDockRequestsToLocalServer, toLocalServerUrl } from "./appWindowLocalServer";
import { toShownUploadUrl } from "./overlayUrl";

const at = (href: string) => {
  const url = new URL(href);
  return { href, protocol: url.protocol, hostname: url.hostname, host: url.host };
};
const WINDOWS = at("http://tauri.localhost/dock");
const MAC = at("tauri://localhost/dock");
const OBS = at("http://127.0.0.1:45678/dock");
const LOCAL = "http://127.0.0.1:45678";

afterEach(() => vi.unstubAllGlobals());

function openDock(location: ReturnType<typeof at>) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response("{}"));
  vi.stubGlobal("window", { location: { ...location, origin: new URL(location.href).origin }, fetch: fetchMock });
  routeDockRequestsToLocalServer();
  return { fetchMock, fetch: window.fetch };
}

describe("vMix Dock window requests", () => {
  it("knows the installed app's own pages", () => {
    expect(isBundledAppPage(WINDOWS)).toBe(true);
    expect(isBundledAppPage(MAC)).toBe(true);
    expect(isBundledAppPage(OBS)).toBe(false);
    expect(isBundledAppPage(at("http://localhost:1420/dock"))).toBe(false);
  });

  it.each([["Windows", WINDOWS], ["Mac", MAC]])("asks the local server who is signed in on %s", async (_name, location) => {
    const { fetchMock, fetch } = openDock(location);
    await fetch("/api/auth/status", { cache: "no-store" });
    expect(fetchMock).toHaveBeenCalledWith(`${LOCAL}/api/auth/status`, { cache: "no-store" });
  });

  it("keeps the query, and leaves other requests alone", () => {
    expect(toLocalServerUrl("/uploads/dock-worship-songs.json?_=1", WINDOWS, LOCAL)).toBe(`${LOCAL}/uploads/dock-worship-songs.json?_=1`);
    expect(toLocalServerUrl("/fonts/a.ttf", WINDOWS, LOCAL)).toBeNull();
    expect(toLocalServerUrl("https://api.makechurcheazy.com/api/device/status", WINDOWS, LOCAL)).toBeNull();
    expect(toLocalServerUrl(`${LOCAL}/api/auth/status`, WINDOWS, LOCAL)).toBeNull();
  });

  it("sends JSON saves in a form the local server accepts from an app window", async () => {
    const { fetchMock, fetch } = openDock(WINDOWS);
    const body = JSON.stringify({ name: "a", data: "b" });
    await fetch("/api/save-dock-data", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${LOCAL}/api/save-dock-data`);
    expect(init?.body).toBe(body);
    expect(new Headers(init?.headers).get("Content-Type")).toBe("text/plain;charset=UTF-8");
  });

  it("shows uploaded pictures from the local server", () => {
    openDock(WINDOWS);
    expect(toShownUploadUrl("/uploads/a.jpg")).toBe(`${LOCAL}/uploads/a.jpg`);
    expect(toShownUploadUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(toShownUploadUrl("data:image/png;base64,AA")).toBe("data:image/png;base64,AA");
  });

  it("changes nothing inside OBS", () => {
    const { fetchMock, fetch } = openDock(OBS);
    expect(fetch).toBe(fetchMock);
  });
});
