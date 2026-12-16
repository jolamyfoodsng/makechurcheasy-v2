import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("@/lib/telegramNotifications", () => ({
  escapeTelegramHtml: (v: unknown) => String(v ?? ""),
  sendTelegramMessage: vi.fn(),
}));

import { detectFailure } from "./cronMonitor";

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
