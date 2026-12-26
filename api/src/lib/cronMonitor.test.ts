import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("@/lib/telegramNotifications", () => ({
  escapeTelegramHtml: (v: unknown) => String(v ?? ""),
  sendTelegramMessage: vi.fn(),
}));

import { describeSchedule, describeStepResult, detectFailure } from "./cronMonitor";

describe("detectFailure", () => {
  it("treats a normal result as ok", () => {
    expect(detectFailure({ sent: 3, skipped: 1 })).toBeNull();
    expect(detectFailure(null)).toBeNull();
  });
  it("catches an error field", () => {
    expect(detectFailure({ error: "boom" })).toBe("boom");
  });
  it("catches success:false and HTTP errors", () => {
    expect(detectFailure({ success: false, message: "nope" })).toBe("nope");
    expect(detectFailure({ status: 500 })).toBe("HTTP 500");
  });
});

describe("plain-words summaries", () => {
  it("explains the 15-minute check without field names", () => {
    const text = describeStepResult("userTrialAndPayments", {
      trials: { reminder3Sent: 4, reminder1Sent: 1, expired: 26, errors: 0 },
      nearPayment: { remindersSent: 0, warningsSent: 0, errors: 0 },
      lowCredit: { alertsSent: 190, errors: 2 },
    });
    expect(text).toContain("4 people were told their free trial ends in 3 days");
    expect(text).toContain("1 person was told their free trial ends tomorrow");
    expect(text).toContain("26 free trials ended");
    expect(text).toContain("190 people saw an in-app");
    expect(text).toContain("2 people could not be checked");
    expect(text).not.toMatch(/reminder3Sent|alertsSent/);
  });
  it("says so when there was nothing to do", () => {
    expect(describeStepResult("userTrialAndPayments", { trials: {}, nearPayment: {}, lowCredit: {} })).toBe("Nothing needed doing this time.");
    expect(describeStepResult("broadcastDispatch", { success: true })).toBe("Nothing needed doing this time.");
  });
  it("writes schedules in words", () => {
    expect(describeSchedule("*/15 * * * *")).toBe("Every 15 minutes");
    expect(describeSchedule("0 2 * * *")).toBe("Daily at 02:00 UTC");
  });
});
