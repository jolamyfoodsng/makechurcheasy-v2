import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ doc: null as any }));

vi.mock("./mongodb", () => {
  const collection = () => ({
    createIndex: async () => "",
    createIndexes: async () => [],
    findOne: async () => structuredClone(store.doc),
    updateOne: async (_filter: unknown, update: any) => {
      store.doc ??= {};
      for (const [path, value] of Object.entries(update.$set ?? {})) {
        const keys = path.split(".");
        const last = keys.pop()!;
        let at = store.doc;
        for (const key of keys) at = at[key] ??= {};
        at[last] = structuredClone(value);
      }
      return {};
    },
  });
  return { default: Promise.resolve({ db: () => ({ collection }) }) };
});

import { getPlanConfig, invalidatePlanConfigCache } from "./db";

describe("plan config migrations", () => {
  beforeEach(() => {
    store.doc = null;
    invalidatePlanConfigCache();
  });

  it("gives Basic the Time tools with 8 designs and leaves what an admin set alone", async () => {
    // Start from the current defaults, wound back to how v13 stored them, with admin changes.
    await getPlanConfig();
    const doc = store.doc;
    doc.version = 13;
    for (const plan of Object.values<any>(doc.plans)) delete plan.entitlements.countdownTemplates;
    doc.plans.basic.entitlements.countdowns = false;
    doc.plans.basic.credits = 999;
    doc.pricingPlans.find((p: any) => p.id === "basic").features = [
      { text: "A line an admin wrote" },
      { text: "Countdowns and transcript translation require Growth" },
    ];
    invalidatePlanConfigCache();

    const config: any = await getPlanConfig();
    expect(config.version).toBe(15);
    expect(config.plans.basic.entitlements).toMatchObject({ countdowns: true, countdownTemplates: 8 });
    expect(config.plans.free.entitlements).toMatchObject({ countdowns: false, countdownTemplates: 0 });
    expect(config.plans.growth.entitlements.countdownTemplates).toBe(-1);
    expect(config.plans.basic.credits).toBe(999);
    expect(config.pricingPlans.find((p: any) => p.id === "basic").features.map((f: any) => f.text)).toEqual([
      "A line an admin wrote",
      "Countdowns, timers and clocks, with the first 8 designs of each",
      "Transcript translation requires Growth",
    ]);
  });

  it("closes broadcast graphics on Free and opens them fully on Basic, leaving the rest alone", async () => {
    await getPlanConfig();
    const doc = store.doc;
    doc.version = 14;
    doc.plans.free.entitlements.lowerThirds = 3;
    doc.plans.basic.entitlements.lowerThirds = 15;
    doc.plans.basic.entitlements.themes = 12;
    doc.pricingPlans.find((p: any) => p.id === "basic").features = [
      { text: "A line an admin wrote" },
      { text: "Up to 15 broadcast graphics and 10 themes, unlimited tickers" },
    ];
    invalidatePlanConfigCache();

    const config: any = await getPlanConfig();
    expect(config.version).toBe(15);
    expect(config.plans.free.entitlements.lowerThirds).toBe(0);
    expect(config.plans.basic.entitlements).toMatchObject({ lowerThirds: -1, themes: 12 });
    expect(config.pricingPlans.find((p: any) => p.id === "basic").features.map((f: any) => f.text)).toEqual([
      "A line an admin wrote",
      "Unlimited broadcast graphics and tickers, and 10 themes",
    ]);
  });
});
