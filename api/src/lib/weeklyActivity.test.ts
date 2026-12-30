import { describe, expect, it } from "vitest";
import { buildWeeks } from "./weeklyActivity";

describe("buildWeeks", () => {
  // Wednesday
  const now = new Date("2026-12-30T12:00:00Z");

  it("splits use into Monday-to-Sunday weeks, one row per day", () => {
    const [thisWeek, lastWeek] = buildWeeks(
      [
        { userId: "u", event: "bible_present", day: "2026-12-28", count: 3 },
        { userId: "u", event: "app_started", day: "2026-12-29", count: 1 },
        { userId: "u", event: "media_presented", day: "2026-12-27", count: 2 },
      ],
      [{ userId: "u", startedAt: new Date("2026-12-30T09:00:00Z"), usedSeconds: 600 }],
      2,
      now,
    );
    expect(thisWeek.start).toBe("2026-12-28");
    expect(lastWeek.start).toBe("2026-12-21");
    expect(thisWeek.days.map((d) => d.actions)).toEqual([3, 0, 1, 0, 0, 0, 0]);
    // Opening the app alone does not make a day active.
    expect(thisWeek.days[1].opened).toBe(true);
    expect(thisWeek.activeDays).toBe(2);
    expect(lastWeek.days[6].actions).toBe(2);
    expect(lastWeek.activeDays).toBe(1);
  });
});
