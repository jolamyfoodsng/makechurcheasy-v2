import { describe, expect, it, vi } from "vitest";
vi.mock("./mongodb", () => ({ default: new Promise(() => { }) }));
import { alertProblem, buildProblemMessage } from "./problemTelegramAlerts";

const user = { id: "u1", name: "Grace <b>", email: "grace@example.com", churchName: "Grace Chapel" };
const props = { area: "obs_connect", reason: "OBS refused the password", step: "Connecting by hand", appVersion: "4.3.28" };
const at = new Date("2026-12-29T04:00:00.000Z");

function harness() {
  const seen = new Map<string, Date>();
  const sent: string[] = [];
  let now = at;
  return {
    sent,
    later: (hours: number) => { now = new Date(now.getTime() + hours * 3_600_000); return now; },
    deps: {
      now: () => now,
      claim: async (key: string, when: Date, before: Date) => {
        const last = seen.get(key);
        if (last && last > before) return false;
        seen.set(key, when);
        return true;
      },
      send: async (message: string) => { sent.push(message); return true; },
    },
  };
}

describe("alertProblem", () => {
  it("sends who, what and a link to their profile, escaped", () => {
    const message = buildProblemMessage(user, props, at);
    expect(message).toContain("Problem: Connecting to OBS");
    expect(message).toContain("Grace &lt;b&gt;");
    expect(message).toContain("OBS refused the password");
    expect(message).toContain("/admin/users/u1?tab=activity");
  });

  it("alerts once while someone keeps retrying, then again after 6 hours", async () => {
    const h = harness();
    expect(await alertProblem(user, "app_problem", props, at, h.deps)).toBe(true);
    expect(await alertProblem(user, "app_problem", { ...props, reason: "Timed out" }, at, h.deps)).toBe(false);
    const later = h.later(7);
    expect(await alertProblem(user, "app_problem", props, later, h.deps)).toBe(true);
    expect(h.sent).toHaveLength(2);
  });

  it("ignores other events, other areas and old problems sent late", async () => {
    const h = harness();
    expect(await alertProblem(user, "bible_present", props, at, h.deps)).toBe(false);
    expect(await alertProblem(user, "app_problem", { ...props, area: "song_import" }, at, h.deps)).toBe(false);
    h.later(25);
    expect(await alertProblem(user, "app_problem", props, at, h.deps)).toBe(false);
  });

  it("does not throw when Telegram fails", async () => {
    const h = harness();
    await expect(alertProblem(user, "app_problem", props, at, { ...h.deps, send: async () => { throw new Error("down"); } })).resolves.toBe(false);
  });
});
