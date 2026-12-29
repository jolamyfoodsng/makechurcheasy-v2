import { describe, expect, it } from "vitest";
import { buildStreamHistory } from "./multistreamHistory";

const at = (time: string) => new Date(`2026-12-27T${time}Z`);
const now = at("20:00:00");

describe("buildStreamHistory", () => {
  it("joins a service split by a short dropout and keeps every platform", () => {
    const rows = buildStreamHistory([
      { deviceId: "a", startedAt: at("09:32:00"), endedAt: at("10:00:00"), usedSeconds: 1680, channels: [{ platform: "youtube" }, { platform: "instagram" }], status: "ended" },
      { deviceId: "a", startedAt: at("09:00:00"), endedAt: at("09:30:00"), usedSeconds: 1800, channels: [{ platform: "youtube" }, { platform: "facebook" }], status: "interrupted" },
    ], now);
    expect(rows).toEqual([{
      startedAt: at("09:00:00").toISOString(), endedAt: at("10:00:00").toISOString(),
      usedSeconds: 3480, platforms: ["youtube", "facebook", "instagram"], live: false,
    }]);
  });

  it("keeps separate services and computers apart, newest first", () => {
    const rows = buildStreamHistory([
      { deviceId: "a", startedAt: at("09:00:00"), endedAt: at("09:30:00"), usedSeconds: 1800 },
      { deviceId: "a", startedAt: at("18:00:00"), endedAt: at("18:40:00"), usedSeconds: 2400 },
      { deviceId: "b", startedAt: at("09:10:00"), endedAt: at("09:20:00"), usedSeconds: 600 },
    ], now);
    expect(rows.map((row) => row.usedSeconds)).toEqual([2400, 600, 1800]);
  });

  it("marks a running stream live, not one whose app stopped reporting", () => {
    const record = { startedAt: at("19:00:00"), usedSeconds: 60, status: "active" };
    expect(buildStreamHistory([{ ...record, lastHeartbeat: at("19:59:30") }], now)[0].live).toBe(true);
    expect(buildStreamHistory([{ ...record, lastHeartbeat: at("19:30:00") }], now)[0].live).toBe(false);
  });

  it("leaves out records with no counted time", () => {
    expect(buildStreamHistory([{ startedAt: at("09:00:00"), usedSeconds: 0, status: "ended" }], now)).toEqual([]);
  });
});
