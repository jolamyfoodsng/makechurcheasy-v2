import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ findOne: vi.fn(), updateOne: vi.fn() }));
const requireAdmin = vi.hoisted(() => vi.fn());
vi.mock("./mongodb", () => ({ default: Promise.resolve({ db: () => ({ collection: () => db }) }) }));
vi.mock("./adminAuth", () => ({ requireAdmin }));
vi.mock("./auditLog", () => ({ logAuditEvent: vi.fn() }));

import { NextRequest, NextResponse } from "next/server";
import { GET as adminGet, PUT as adminPut } from "../app/api/admin/tutorial-buttons/route";
import { GET as publicGet } from "../app/api/tutorials/page-buttons/route";
import { cleanTutorialUrl, parseTutorialButtonsInput, readTutorialButtons, visibleTutorialLinks } from "./tutorialButtons";
import { DEFAULT_TUTORIAL_URLS, TUTORIAL_PAGES } from "./tutorialPages";

const LINK = "https://youtu.be/AbC_123-xYz";

describe("tutorial button settings", () => {
  it("accepts only full https links", () => {
    expect(cleanTutorialUrl(`  ${LINK} `)).toBe(LINK);
    expect(cleanTutorialUrl("")).toBe("");
    for (const bad of ["http://youtu.be/AbC_123-xYz", "youtu.be/AbC", "javascript:alert(1)", "https://", "https://localhost/a", "https://me:pw@youtu.be/a", "https://youtu.be/a b", `https://youtu.be/${"a".repeat(1000)}`, null, 4]) {
      expect(cleanTutorialUrl(bad), String(bad)).toBeNull();
    }
  });

  it("starts with every page on and its default video filled in", () => {
    const buttons = readTutorialButtons(undefined);
    expect(Object.keys(buttons)).toHaveLength(TUTORIAL_PAGES.length);
    expect(Object.values(buttons).every((button) => button.enabled)).toBe(true);
    expect(visibleTutorialLinks(buttons)).toEqual(DEFAULT_TUTORIAL_URLS);
  });

  it("shows a page only when it is on and has a link", () => {
    const blank = Object.fromEntries(TUTORIAL_PAGES.map(({ key }) => [key, { enabled: true, url: "" }]));
    const buttons = readTutorialButtons({
      ...blank,
      studio: { enabled: true, url: LINK },
      songs: { enabled: false, url: LINK },
      media: { enabled: true, url: "" },
      setup: { enabled: true, url: "" },
    });
    expect(buttons.songs).toEqual({ enabled: false, url: LINK });
    expect(visibleTutorialLinks(buttons)).toEqual({ studio: LINK });
  });

  it("rejects unknown pages, missing switches and bad links", () => {
    expect(parseTutorialButtonsInput({ studio: { enabled: false, url: LINK } })).toEqual({ studio: { enabled: false, url: LINK } });
    expect(() => parseTutorialButtonsInput({ "a.b": { enabled: true, url: LINK } })).toThrow("Unknown page");
    expect(() => parseTutorialButtonsInput({ studio: { url: LINK } })).toThrow("on or off");
    expect(() => parseTutorialButtonsInput({ studio: { enabled: true, url: "http://a.com" } })).toThrow("Studio: enter a full link");
    expect(() => parseTutorialButtonsInput({})).toThrow();
    expect(() => parseTutorialButtonsInput(null)).toThrow();
  });
});

describe("tutorial button routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.findOne.mockResolvedValue(null);
    requireAdmin.mockResolvedValue({ ok: true, adminUserId: "admin1" });
  });
  const put = (body: unknown) => adminPut(new NextRequest("http://localhost/api/admin/tutorial-buttons", { method: "PUT", body: JSON.stringify(body) }));

  it("keeps everyone but admins out of the admin routes", async () => {
    requireAdmin.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) });
    expect((await adminGet(new NextRequest("http://localhost/x"))).status).toBe(403);
    expect((await put({ pages: { studio: { enabled: true, url: LINK } } })).status).toBe(403);
    expect(db.updateOne).not.toHaveBeenCalled();
  });

  it("saves only the pages sent", async () => {
    expect((await put({ pages: { studio: { enabled: true, url: LINK } } })).status).toBe(200);
    const { $set } = db.updateOne.mock.calls[0][1];
    expect($set["pages.studio"]).toEqual({ enabled: true, url: LINK });
    expect(Object.keys($set).filter((key) => key.startsWith("pages"))).toEqual(["pages.studio"]);
  });

  it("saves nothing when one link is wrong", async () => {
    const answer = await put({ pages: { studio: { enabled: true, url: LINK }, songs: { enabled: true, url: "nope" } } });
    expect(answer.status).toBe(400);
    expect(JSON.stringify(await answer.json())).toContain("Worship songs");
    expect(db.updateOne).not.toHaveBeenCalled();
  });

  it("gives the app only the links to show", async () => {
    db.findOne.mockResolvedValue({ pages: { setup: { enabled: false, url: LINK }, bible: { enabled: true, url: LINK } } });
    const { setup: _off, ...others } = DEFAULT_TUTORIAL_URLS;
    expect(await (await publicGet()).json()).toEqual({ links: { ...others, bible: LINK } });
  });
});
