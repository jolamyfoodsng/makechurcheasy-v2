import { describe, expect, it } from "vitest";
import { trialProgress, trialTimeParts } from "./trialCountdown";

const H = 3_600_000;
const D = 24 * H;

describe("trialTimeParts", () => {
  it("splits days and hours", () => expect(trialTimeParts(5 * D + 12 * H + 5000)).toEqual({ days: 5, hours: 12, minutes: 0 }));
  it("splits hours and minutes under a day", () => expect(trialTimeParts(3 * H + 20 * 60_000)).toEqual({ days: 0, hours: 3, minutes: 20 }));
  it("never gives 0 minutes while time remains", () => expect(trialTimeParts(10_000)).toEqual({ days: 0, hours: 0, minutes: 1 }));
  it("is null when the time is up", () => expect(trialTimeParts(0)).toBeNull());
});

describe("trialProgress", () => {
  const now = Date.parse("2026-12-19T00:00:00Z");
  it("is halfway through a 14 day trial after 7 days", () => {
    const startedAt = new Date(now - 7 * D).toISOString();
    const endsAt = new Date(now + 7 * D).toISOString();
    expect(trialProgress({ startedAt, endsAt }, now)).toBeCloseTo(0.5, 5);
  });
  it("uses durationDays when there is no start", () => {
    const endsAt = new Date(now + 7 * D).toISOString();
    expect(trialProgress({ endsAt, durationDays: 14 }, now)).toBeCloseTo(0.5, 5);
  });
  it("is null when the length is unknown", () => {
    expect(trialProgress({ endsAt: new Date(now + D).toISOString() }, now)).toBeNull();
    expect(trialProgress(null, now)).toBeNull();
  });
});
