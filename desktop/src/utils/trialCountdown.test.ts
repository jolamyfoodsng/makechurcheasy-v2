import { describe, expect, it } from "vitest";
import { formatTrialTimeLeft, trialProgress } from "./trialCountdown";

const H = 3_600_000;
const D = 24 * H;

describe("formatTrialTimeLeft", () => {
  it("shows days and hours", () => expect(formatTrialTimeLeft(5 * D + 12 * H + 5000)).toBe("5d 12h left"));
  it("shows hours and minutes under a day", () => expect(formatTrialTimeLeft(3 * H + 20 * 60_000)).toBe("3h 20m left"));
  it("shows minutes under an hour", () => expect(formatTrialTimeLeft(12 * 60_000)).toBe("12m left"));
  it("never says 0m left while time remains", () => expect(formatTrialTimeLeft(10_000)).toBe("1m left"));
  it("says Ended when the time is up", () => expect(formatTrialTimeLeft(0)).toBe("Ended"));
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
