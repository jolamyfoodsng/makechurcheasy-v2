import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("./announcements", () => ({ createAnnouncement: vi.fn() }));
vi.mock("./broadcastEmail", () => ({ createBroadcastCampaign: vi.fn() }));
vi.mock("./db", () => ({ COLLECTIONS: {}, ensureIndexes: vi.fn() }));

import { announcementThumbnail, fetchPlaylistVideos, formatIsoDuration, parsePlaylistFeed, tutorialVideoKey, videoIdFromUrl } from "./tutorialSync";

const FEED = `<feed><title>Bible Dock</title>
<entry><yt:videoId>AbC_123-xYz</yt:videoId><title>Search &amp; project</title><published>2026-12-10T09:00:00+00:00</published>
<media:group><media:thumbnail url="https://i.ytimg.com/vi/AbC_123-xYz/hq.jpg" width="480" height="360"/><media:description>How to search.</media:description></media:group></entry>
<entry><yt:videoId>ZZZ_999-aaa</yt:videoId><title>Verse AI</title><published>2026-12-12T09:00:00+00:00</published></entry></feed>`;

describe("tutorial sync helpers", () => {
  it("reads videos, dates and thumbnails from the playlist feed", () => {
    const videos = parsePlaylistFeed(FEED);
    expect(videos).toHaveLength(2);
    expect(videos[0]).toMatchObject({ videoId: "AbC_123-xYz", title: "Search & project", description: "How to search." });
    expect(videos[0].publishedAt).toBe("2026-12-10T09:00:00+00:00");
    expect(videos[1].thumbnailUrl).toContain("ZZZ_999-aaa");
  });

  it("finds the YouTube id in saved links and matches the admin page's id format", () => {
    expect(videoIdFromUrl("https://www.youtube.com/watch?v=AbC_123-xYz&list=PL1")).toBe("AbC_123-xYz");
    expect(videoIdFromUrl("https://youtu.be/AbC_123-xYz")).toBe("AbC_123-xYz");
    expect(videoIdFromUrl("https://example.com")).toBeNull();
    expect(tutorialVideoKey("AbC_123-xYz")).toBe("video-abc-123-xyz");
  });

  it("formats video lengths", () => {
    expect(formatIsoDuration("PT4M5S")).toBe("4:05");
    expect(formatIsoDuration("PT1H2M3S")).toBe("1:02:03");
    expect(formatIsoDuration("")).toBe("");
  });
});

describe("reading a playlist", () => {
  afterEach(() => vi.unstubAllGlobals());
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const item = (videoId: string, privacyStatus = "public") => ({
    snippet: { title: `Video ${videoId}`, description: "d", publishedAt: "2026-12-20T00:00:00Z" },
    contentDetails: { videoId, videoPublishedAt: "2026-12-10T00:00:00Z" },
    status: { privacyStatus },
  });

  it("uses the API across pages, without private videos, and never touches the feed", async () => {
    const fetchMock = vi.fn(async (input: string) => {
      const url = new URL(input);
      if (url.hostname === "www.youtube.com") return new Response("", { status: 503 });
      if (url.pathname.endsWith("/playlists")) return json({ items: [{ snippet: { title: "Getting Started" } }] });
      return url.searchParams.get("pageToken")
        ? json({ items: [item("ccccccccccc")] })
        : json({ nextPageToken: "p2", items: [item("aaaaaaaaaaa"), item("bbbbbbbbbbb", "private")] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const videos = await fetchPlaylistVideos("PL1", "key");
    expect(videos.map((v) => v.videoId)).toEqual(["aaaaaaaaaaa", "ccccccccccc"]);
    expect(videos[0].publishedAt).toBe("2026-12-10T00:00:00Z");
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("feeds/videos.xml"))).toBe(false);
  });

  it("falls back to the feed when the API fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string) =>
      input.includes("feeds/videos.xml") ? new Response(FEED) : json({ error: {} }, 500)));
    expect(await fetchPlaylistVideos("PL1", "key")).toHaveLength(2);
  });

  it("reports the API's reason, without the key, when both fail", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string) =>
      input.includes("feeds/videos.xml")
        ? new Response("", { status: 503 })
        : json({ error: { errors: [{ reason: "quotaExceeded" }] } }, 403)));
    await expect(fetchPlaylistVideos("PL1", "secret-key")).rejects.toThrow("YouTube API returned 403 (quotaExceeded)");
  });
});

describe("announcement thumbnail", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the large thumbnail when YouTube has it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
    expect(await announcementThumbnail("abc")).toBe("https://i.ytimg.com/vi/abc/maxresdefault.jpg");
  });

  it("falls back to the medium one when it is missing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    expect(await announcementThumbnail("abc")).toBe("https://i.ytimg.com/vi/abc/mqdefault.jpg");
  });
});
