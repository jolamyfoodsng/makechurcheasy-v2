import { beforeEach, describe, expect, it, vi } from "vitest";

const { docs, updateOne } = vi.hoisted(() => {
  const docs: Record<string, Record<string, unknown> | null> = {};
  return { docs, updateOne: vi.fn() };
});
vi.mock("./mongodb", () => ({
  default: Promise.resolve({
    db: () => ({
      collection: (name: string) => ({
        findOne: async () => docs[name] ?? null,
        updateOne: (...args: unknown[]) => updateOne(name, ...args),
      }),
    }),
  }),
}));

async function trialDays(stored: Record<string, unknown> | null): Promise<number> {
  vi.resetModules();
  docs.platform_settings = stored;
  const { getDefaultTrialDays } = await import("./trial");
  return getDefaultTrialDays();
}

describe("the saved trial length", () => {
  beforeEach(() => updateOne.mockReset().mockResolvedValue({}));

  it("moves from 30 days to 14 once, in both places it is saved", async () => {
    expect(await trialDays({ trial: { enabled: true, defaultDurationDays: 30 }, trialDurationMigrationVersion: 1 })).toBe(14);
    expect(updateOne).toHaveBeenCalledTimes(2);
    expect(updateOne.mock.calls[0][2].$set).toMatchObject({ "trial.defaultDurationDays": 14, trialDurationMigrationVersion: 2 });
    expect(updateOne.mock.calls[1][0]).toBe("trial_settings");
  });

  it("then follows whatever an admin sets", async () => {
    expect(await trialDays({ trial: { enabled: true, defaultDurationDays: 21 }, trialDurationMigrationVersion: 2 })).toBe(21);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it("is 14 for a new installation", async () => {
    expect(await trialDays(null)).toBe(14);
  });
});
