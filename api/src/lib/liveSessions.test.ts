import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("@/lib/emailTemplates", () => ({
  sendEmail: vi.fn(),
  liveHelpConfirmationEmail: vi.fn(),
  liveHelpReminderEmail: vi.fn(),
}));

import {
  LIVE_HELP_NOTE_MAX,
  LIVE_HELP_TOPICS,
  LIVE_SLOTS,
  cleanLiveHelpNote,
  getSlot,
  isValidMeetUrl,
  listUpcomingSessions,
  nextOccurrence,
  watLabel,
} from "./liveSessions";

const at = (iso: string) => Date.parse(iso);

describe("nextOccurrence", () => {
  it("finds Friday 6 PM Nigerian time (17:00 UTC) from a Wednesday", () => {
    const next = nextOccurrence(getSlot("fri-1800")!, at("2026-12-16T09:00:00Z"));
    expect(next.toISOString()).toBe("2026-12-18T17:00:00.000Z");
  });

  it("keeps a session that is in progress", () => {
    const next = nextOccurrence(getSlot("fri-1800")!, at("2026-12-18T17:30:00Z"));
    expect(next.toISOString()).toBe("2026-12-18T17:00:00.000Z");
  });

  it("moves to next week once the session is over", () => {
    const next = nextOccurrence(getSlot("fri-1800")!, at("2026-12-18T18:01:00Z"));
    expect(next.toISOString()).toBe("2026-12-25T17:00:00.000Z");
  });

  it("puts Sunday 8:30 PM Nigerian time at 19:30 UTC", () => {
    const next = nextOccurrence(getSlot("sun-2030")!, at("2026-12-16T09:00:00Z"));
    expect(next.toISOString()).toBe("2026-12-20T19:30:00.000Z");
  });
});

describe("sessions list", () => {
  it("lists all five sessions soonest first", () => {
    const list = listUpcomingSessions(at("2026-12-16T09:00:00Z"));
    expect(list).toHaveLength(LIVE_SLOTS.length);
    expect(list.map((s) => s.slotId)).toEqual(["fri-1800", "fri-2000", "sat-1800", "sat-2000", "sun-2030"]);
  });
  it("labels Nigerian times", () => {
    expect(watLabel(getSlot("sun-2030")!)).toBe("8:30 PM");
  });
});

describe("meet links", () => {
  it("only accepts Google Meet addresses", () => {
    expect(isValidMeetUrl("https://meet.google.com/abc-defg-hij")).toBe(true);
    expect(isValidMeetUrl("https://evil.example/abc")).toBe(false);
    expect(isValidMeetUrl("http://meet.google.com/abc")).toBe(false);
    expect(isValidMeetUrl("not a url")).toBe(false);
  });
});

describe("the Other topic and its note", () => {
  it("is one of the choices", () => {
    expect(LIVE_HELP_TOPICS).toContain("other");
  });

  it("keeps normal text and trims it", () => {
    expect(cleanLiveHelpNote("  My projector shows a black screen.  ")).toBe("My projector shows a black screen.");
  });

  it("returns nothing for empty or non-text input", () => {
    expect(cleanLiveHelpNote("   ")).toBe("");
    expect(cleanLiveHelpNote(undefined)).toBe("");
    expect(cleanLiveHelpNote(42)).toBe("");
  });

  it("removes control characters but keeps line breaks, and squeezes blank lines", () => {
    expect(cleanLiveHelpNote("Line one\u0000\u0007\r\nLine two\n\n\n\nLine three")).toBe("Line one\nLine two\n\nLine three");
  });

  it("caps the length", () => {
    expect(cleanLiveHelpNote("a".repeat(LIVE_HELP_NOTE_MAX + 200))).toHaveLength(LIVE_HELP_NOTE_MAX);
  });
});
