import { describe, expect, it } from "vitest";
import { pickUsableDiscounts } from "./discountCode";
import type { Announcement } from "@/types/schemas";

const NOW = "2026-12-17T12:00:00.000Z";
const base = {
  status: "active",
  publishAt: "2026-12-10T00:00:00.000Z",
  expiresAt: "2026-12-24T00:00:00.000Z",
  offerCode: "save50-ab12",
  offerDiscountPercent: 50,
  offerDurationMonths: 2,
  offerMaxRedemptions: 1,
  offerRedemptionCount: 0,
  offerApplicablePlans: ["growth"],
  offerApplicableBillingCycles: ["monthly"],
} as unknown as Announcement;
const make = (over: Record<string, unknown>) => ({ ...base, ...over }) as unknown as Announcement;

describe("pickUsableDiscounts", () => {
  it("returns a live, unused discount with a link that applies the code", () => {
    const [d] = pickUsableDiscounts([base], new Set(), NOW);
    expect(d).toMatchObject({ code: "SAVE50-AB12", percentOff: 50, durationMonths: 2, plan: "growth", billingCycle: "monthly" });
    expect(d.claimPath).toBe("/subscription/plans?promo=SAVE50-AB12&plan=growth&billing=monthly");
  });

  it("drops it once the person has used it", () => {
    expect(pickUsableDiscounts([base], new Set(["SAVE50-AB12"]), NOW)).toEqual([]);
  });

  it("drops it once it is used up, expired, not live yet, or switched off", () => {
    expect(pickUsableDiscounts([make({ offerRedemptionCount: 1 })], new Set(), NOW)).toEqual([]);
    expect(pickUsableDiscounts([make({ expiresAt: "2026-12-17T11:59:59.000Z" })], new Set(), NOW)).toEqual([]);
    expect(pickUsableDiscounts([make({ publishAt: "2026-12-18T00:00:00.000Z" })], new Set(), NOW)).toEqual([]);
    expect(pickUsableDiscounts([make({ status: "paused" })], new Set(), NOW)).toEqual([]);
  });

  it("keeps a discount with no limit and no end date", () => {
    expect(pickUsableDiscounts([make({ offerMaxRedemptions: null, expiresAt: null, offerRedemptionCount: 40 })], new Set(), NOW)).toHaveLength(1);
  });

  it("puts the one that ends soonest first", () => {
    const later = make({ offerCode: "LATER", expiresAt: "2026-12-30T00:00:00.000Z" });
    const sooner = make({ offerCode: "SOONER", expiresAt: "2026-12-19T00:00:00.000Z" });
    expect(pickUsableDiscounts([later, sooner], new Set(), NOW).map((d) => d.code)).toEqual(["SOONER", "LATER"]);
  });

  it("hides a monthly-only discount from someone on a yearly plan, who cannot move to monthly", () => {
    expect(pickUsableDiscounts([base], new Set(), NOW, "yearly")).toEqual([]);
    expect(pickUsableDiscounts([base], new Set(), NOW, "monthly")).toHaveLength(1);
    const yearlyOffer = make({ offerApplicableBillingCycles: ["yearly"] });
    expect(pickUsableDiscounts([yearlyOffer], new Set(), NOW, "yearly")).toHaveLength(1);
    const anyCycle = make({ offerApplicableBillingCycles: [] });
    expect(pickUsableDiscounts([anyCycle], new Set(), NOW, "yearly")).toHaveLength(1);
  });
});
