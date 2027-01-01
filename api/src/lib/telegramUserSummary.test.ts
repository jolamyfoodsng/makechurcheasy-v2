import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";

const trial = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("./mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("./trialRecords", () => ({ getTrialForUser: vi.fn(async () => trial.current), updateTrialRecord: vi.fn() }));

import { runUserCommand } from "./telegramAdminUsers";
import { buildUserSummary, describeWindow, humanDate, shortCountry, windowStarts, type ActivityRow, type UserSummaryInput } from "./telegramUserSummary";
import { loadUserEngagement, scoreUserEngagement } from "./userEngagement";

const NOW = new Date("2027-01-06T12:00:00Z"); // a Wednesday
const row = (event: string, day: number, week = day, month = week, extra: Partial<ActivityRow> = {}): ActivityRow => ({ event, day, week, month, ...extra });
const RAW_TIMESTAMP = /\d{4}-\d{2}-\d{2}|\d{2}:\d{2}/;

const base: UserSummaryInput = {
  name: "Ada Example",
  churchName: "Example Chapel",
  email: "ada@example.com",
  emailVerified: true,
  country: "United States",
  joinedAt: "2026-12-12T09:00:00.000Z",
  activeAt: ["2027-01-06T08:00:00.000Z"],
  plan: "free",
  activity: [],
  payments: [],
};

describe("humanDate", () => {
  it.each([
    ["2027-01-06T01:00:00Z", "today"],
    ["2027-01-05T09:00:00Z", "yesterday"],
    ["2027-01-07T09:00:00Z", "tomorrow"],
    ["2027-01-04T23:30:00Z", "yesterday"], // already the 5th in Lagos
    ["2027-01-04T09:00:00Z", "2 days ago"],
    ["2027-01-09T09:00:00Z", "in 3 days"],
    ["2027-01-15T09:00:00Z", "next week (15th Jan)"],
    ["2027-02-22T09:00:00Z", "next month (22nd Feb)"],
    ["2027-03-03T09:00:00Z", "on 3rd Mar"],
    ["2026-01-10T09:00:00Z", "on 10th Jan 2026"],
  ])("%s is %s", (value, expected) => expect(humanDate(value, NOW)).toBe(expected));

  it("has nothing to say about a missing or broken date", () => {
    expect(humanDate(null, NOW)).toBeNull();
    expect(humanDate("not a date", NOW)).toBeNull();
  });
});

describe("shortCountry", () => {
  it.each([
    ["United States", "US"], ["us", "US"], ["Nigeria", "NG"], ["United Kingdom", "UK"], ["GB", "UK"],
    ["", ""], [null, ""], ["Unknown", ""], ["Atlantis", "Atlantis"],
  ])("%s is %s", (value, expected) => expect(shortCountry(value)).toBe(expected));
});

describe("describeWindow", () => {
  it("says what was done in plain words", () => {
    const rows = [
      row("bible_present", 4), row("worship_song_presented", 1), row("app_started", 2), row("app_closed", 2),
      row("worship_song_imported", 1, 1, 1, { songsDay: 12, songsWeek: 12, songsMonth: 12 }),
    ];
    expect(describeWindow(rows, "day")).toBe("Showed 4 Bible verses and a song slide, imported 12 songs, and opened the app twice.");
  });

  it("names problems and failed payments", () => {
    expect(describeWindow([row("app_problem", 2, 2, 2, { area: "vmix_connect" }), row("payment_failed", 1)], "day"))
      .toBe("Had 2 problems (connecting to vMix). A payment did not go through.");
  });

  it("does not call it no activity when only small things were recorded", () => {
    expect(describeWindow([row("app_closed", 1)], "day")).toBe("Only small things: closed the desktop app.");
    expect(describeWindow([row("app_started", 0, 1)], "day")).toBe("");
  });
});

describe("buildUserSummary", () => {
  it("reads properly with no activity, no payments and no country", () => {
    const text = buildUserSummary({ ...base, country: undefined, activeAt: [], emailVerified: false }, NOW);
    expect(text).toContain("👤 <b>Ada Example</b> from Example Chapel\nada@example.com (not verified)");
    expect(text).toContain("Joined on 12th Dec 2026. No record of when they were last active. On the Free plan.");
    expect(text).toContain("No activity in the last 30 days.");
    expect(text).toContain("💳 No payments yet.");
    expect(text).not.toMatch(/undefined|null|Unknown|—/);
  });

  it("explains each kind of trial", () => {
    const say = (t: UserSummaryInput["trial"], plan = "free") => buildUserSummary({ ...base, plan, trial: t }, NOW);
    expect(say({ status: "active", endsAt: "2027-01-15T09:00:00Z" }, "trial")).toContain("On a free trial that ends next week (15th Jan).");
    expect(say({ status: "expired", endsAt: "2027-01-04T09:00:00Z" })).toContain("On the Free plan; their trial ended 2 days ago.");
    // The nightly job has not marked it as ended yet.
    expect(say({ status: "active", endsAt: "2027-01-05T09:00:00Z" })).toContain("their trial ended yesterday.");
    expect(say({ status: "stopped", endsAt: "2027-01-15T09:00:00Z", stoppedAt: "2027-01-06T09:00:00Z" })).toContain("their trial was stopped today.");
    expect(say({ status: "expired", endsAt: "2026-12-20T09:00:00Z" }, "growth")).not.toContain("trial");
  });

  it("shows payments, and points to the rest when there are more than three", () => {
    const pay = (paidAt: string, currency = "USD", amount = 20) => ({ amount, currency, plan: "growth", planName: "Growth", billingCycle: "monthly", paidAt });
    expect(buildUserSummary({ ...base, payments: [pay("2027-01-04T09:00:00Z")] }, NOW)).toContain("💳 Paid <b>$20</b> for Growth (monthly) 2 days ago.");
    expect(buildUserSummary({ ...base, payments: [pay("2027-01-06T09:00:00Z", "NGN", 15000)] }, NOW)).toContain("<b>NGN 15,000</b>");
    expect(buildUserSummary({ ...base, payments: [pay("2027-01-06T09:00:00Z", "USDT", 20.5)] }, NOW)).toContain("<b>USDT 20.5</b>");
    const many = buildUserSummary({ ...base, payments: ["2027-01-06", "2026-12-06", "2026-11-06", "2026-10-06"].map((d) => pay(`${d}T09:00:00Z`)) }, NOW);
    expect(many).toContain("/payments ada@example.com");
    expect(many).not.toContain("Oct");
  });

  it("escapes what people typed", () => {
    const text = buildUserSummary({ ...base, name: "<b>Ada", activity: [row("<script>", 1)] }, NOW);
    expect(text).toContain("&lt;b&gt;Ada");
    expect(text).not.toContain("<script>");
  });
});

/** A tiny stand-in for the database that hands back made-up data. */
function fakeDb(data: { user: Record<string, unknown>; rows: ActivityRow[]; buckets: unknown[]; payments: unknown[] }): Db {
  const cursor = (items: unknown[]) => {
    const c = { sort: () => c, limit: () => c, toArray: async () => items };
    return c;
  };
  return {
    collection: (name: string) => ({
      find: () => cursor(name === "users" ? [data.user] : name === "billing_transactions" ? data.payments : []),
      findOne: async () => (name === "users" ? data.user : null),
      countDocuments: async () => 0,
      // The score groups by hour; the words group by event.
      aggregate: (stages: unknown[]) => cursor(JSON.stringify(stages).includes("%Y-%m-%dT%H") ? data.buckets : data.rows),
    }),
  } as unknown as Db;
}

describe("/user", () => {
  it("returns the short summary with the same percentages as admin", async () => {
    vi.useFakeTimers({ now: NOW });
    try {
      const _id = new ObjectId();
      const id = _id.toString();
      const bucket = (event: string, hour: string, count: number) => ({ userId: id, event, hour, count, seconds: 0 });
      const db = fakeDb({
        user: {
          _id, name: "Ada Example", churchName: "Example Chapel", email: "ada@example.com", emailVerified: true, country: "United States",
          plan: "growth", createdAt: "2026-12-12T09:00:00.000Z", lastActive: "2027-01-06T08:00:00.000Z",
          subscriptionExpiresAt: "2027-02-04T09:00:00.000Z",
        },
        rows: [row("bible_present", 4, 18, 64), row("worship_song_presented", 2, 9, 31), row("app_started", 2, 5, 12)],
        buckets: [
          bucket("bible_present", "2027-01-06T08", 4), bucket("worship_song_presented", "2027-01-06T08", 2),
          bucket("bible_present", "2027-01-03T09", 14), bucket("worship_song_presented", "2027-01-03T09", 7),
          bucket("bible_present", "2026-12-20T09", 46), bucket("worship_song_presented", "2026-12-20T09", 22),
        ],
        payments: [{ amount: 20, currency: "USD", plan: "growth", planName: "Growth", billingCycle: "monthly", paidAt: "2027-01-04T09:00:00.000Z" }],
      });
      const text = (await runUserCommand(db, "user", ["ada@example.com"], { fromId: "1", chatId: "1", env: { TELEGRAM_ADMIN_USER_IDS: "1" } }))!;
      const score = scoreUserEngagement((await loadUserEngagement(db, [id], NOW)).get(id)!);

      expect(text).toContain("<b>Ada Example</b> from Example Chapel, US");
      expect(text).toContain("Joined on 12th Dec 2026, last active today. On the Growth plan; the current period ends next month (4th Feb).");
      expect(text).toContain(`<b>Today</b> (last 24 hours) · <b>${score.daily.score}%</b> ${score.daily.grade}`);
      expect(text).toContain(`<b>This week</b> (last 7 days) · <b>${score.weekly.score}%</b> ${score.weekly.grade}`);
      expect(text).toContain(`<b>This month</b> (last 30 days) · <b>${score.score}%</b> ${score.grade}`);
      expect(text).toContain("Used it on 3 days. Showed 64 Bible verses and 31 song slides");
      expect(text).toContain("💳 Paid <b>$20</b> for Growth (monthly) 2 days ago.");
      expect(text).not.toContain(id);
      expect(text).not.toMatch(RAW_TIMESTAMP);
      expect(text).not.toMatch(/devices/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it("counts from the same whole hours as the admin score", () => {
    const starts = windowStarts(new Date("2027-01-06T12:20:00Z"));
    expect(starts.day.toISOString()).toBe("2027-01-05T13:00:00.000Z");
    expect(starts.week.toISOString()).toBe("2026-12-30T13:00:00.000Z");
  });
});
