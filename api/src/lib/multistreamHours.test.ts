import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { buildPacks, convertPackPrice, creditPurchasedHours, listHourPurchases, secondsBeyondPlan } from "./multistreamHours";
import { getMultistreamQuota, quotaExhaustedMessage } from "./multistreamQuota";

const settings = { enabled: true, packHours: 6, packPriceNGN: 500 };

describe("extra multi-stream hour prices", () => {
  it("sells 6 hours for 500 naira, and multiples of it", () => {
    expect(buildPacks(settings, "NGN", { ngn: null, target: null })).toEqual([
      { id: "x1", hours: 6, price: 500, currency: "NGN" },
      { id: "x2", hours: 12, price: 1000, currency: "NGN" },
      { id: "x4", hours: 24, price: 2000, currency: "NGN" },
    ]);
  });
  it("converts to the church's currency, and charges naira when there is no rate", () => {
    expect(buildPacks(settings, "GHS", { ngn: 1500, target: 12 })[0]).toMatchObject({ price: 4, currency: "GHS" });
    expect(buildPacks(settings, "GHS", { ngn: 1500, target: null })[0]).toMatchObject({ price: 500, currency: "NGN" });
    expect(convertPackPrice(500, 1500, 3700)).toBe(1234);
    expect(convertPackPrice(500, 1500, 1)).toBe(0.34);
  });
  it("sells nothing when switched off", () => {
    expect(buildPacks({ ...settings, enabled: false }, "NGN", { ngn: null, target: null })).toEqual([]);
  });
});

describe("secondsBeyondPlan", () => {
  it("only counts new time past the plan", () => {
    expect(secondsBeyondPlan(0, 50, 100)).toBe(0);
    expect(secondsBeyondPlan(90, 120, 100)).toBe(20);
    expect(secondsBeyondPlan(120, 150, 100)).toBe(30);
    // Moving to a smaller plan does not charge time that was already counted.
    expect(secondsBeyondPlan(150, 160, 20)).toBe(10);
  });
});

// Needs a real database: TEST_MONGODB_URI=mongodb://127.0.0.1:27099 npx vitest run src/lib/multistreamHours.test.ts
const uri = process.env.TEST_MONGODB_URI;
describe.skipIf(!uri)("bought hours in the database", () => {
  let client: MongoClient;
  let db: Db;
  const dec = new Date("2026-12-10T10:00:00Z");
  const jan = new Date("2027-01-05T10:00:00Z");
  const user = { _id: new ObjectId(), plan: "basic", multistreamHoursOverride: 10 } as Record<string, any>;
  const userId = String(user._id);
  const stream = (hours: number, at = dec) => db.collection("multistream_sessions").insertOne({ userId, startedAt: at, usedSeconds: hours * 3600 });
  const buy = async (reference: string, at = dec) => {
    const quota = await getMultistreamQuota(db, user, at);
    return creditPurchasedHours(db, { userId, reference, hours: 6, amount: 500, currency: "NGN", provider: "paystack", monthKey: at.toISOString().slice(0, 7), usedSeconds: quota.usedSeconds });
  };

  beforeAll(async () => { client = await new MongoClient(uri!).connect(); db = client.db(`mshours_test_${Date.now()}`); });
  beforeEach(async () => { await db.dropDatabase(); });
  afterAll(async () => { await db.dropDatabase(); await client.close(); });

  it("uses the plan first, then bought hours, and carries the rest into the next month", async () => {
    await stream(4);
    await buy("a");
    expect(await getMultistreamQuota(db, user, dec)).toMatchObject({ hours: 16, planHours: 10, remainingSeconds: 12 * 3600, purchasedSeconds: 6 * 3600 });
    await stream(8);
    expect(await getMultistreamQuota(db, user, dec)).toMatchObject({ hours: 16, remainingSeconds: 4 * 3600, purchasedSeconds: 4 * 3600, exhausted: false });
    // Reading again charges nothing more.
    expect((await getMultistreamQuota(db, user, dec)).purchasedSeconds).toBe(4 * 3600);
    expect(await getMultistreamQuota(db, user, jan)).toMatchObject({ hours: 14, remainingSeconds: 14 * 3600, purchasedSeconds: 4 * 3600 });
  });

  it("adds hours once per payment, even when confirmations arrive together", async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => buy("same")));
    expect(results.filter((r) => r.credited)).toHaveLength(1);
    expect((await getMultistreamQuota(db, user, dec)).purchasedSeconds).toBe(6 * 3600);
    expect(await listHourPurchases(db, userId)).toHaveLength(1);
  });

  it("does not take earlier over-use out of new hours", async () => {
    await stream(13);
    expect((await getMultistreamQuota(db, user, dec)).exhausted).toBe(true);
    await buy("late");
    expect(await getMultistreamQuota(db, user, dec)).toMatchObject({ remainingSeconds: 6 * 3600, exhausted: false });
  });

  it("charges a stretch once when several requests see it at the same time", async () => {
    await buy("b");
    await stream(12);
    await Promise.all(Array.from({ length: 8 }, () => getMultistreamQuota(db, user, dec)));
    expect((await getMultistreamQuota(db, user, dec)).purchasedSeconds).toBe(4 * 3600);
  });

  it("runs out at zero, and keeps hours while the church has no plan", async () => {
    await buy("c");
    const free = { ...user, multistreamHoursOverride: 0 };
    expect(await getMultistreamQuota(db, free, dec)).toMatchObject({ allowed: false, remainingSeconds: 0, purchasedSeconds: 6 * 3600 });
    await stream(20);
    const quota = await getMultistreamQuota(db, user, dec);
    expect(quota).toMatchObject({ purchasedSeconds: 0, exhausted: true });
    expect(await quotaExhaustedMessage(quota)).toContain("This month's 10 multi-stream hours");
  });
});
