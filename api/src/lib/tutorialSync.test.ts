import { describe, expect, it, vi } from "vitest";

vi.mock("./mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("./announcements", () => ({ createAnnouncement: vi.fn() }));
vi.mock("./broadcastEmail", () => ({ createBroadcastCampaign: vi.fn() }));
vi.mock("./db", () => ({ COLLECTIONS: {}, ensureIndexes: vi.fn() }));

import { formatIsoDuration, parsePlaylistFeed, tutorialVideoKey, videoIdFromUrl } from "./tutorialSync";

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
