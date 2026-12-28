import { describe, expect, it } from "vitest";
import { buildDiscountEdit } from "./discountEdit";
import type { Announcement } from "@/types/schemas";

const NOW = "2026-12-27T12:00:00.000Z";
const APP = "https://example.test";
const campaign = {
  title: "50% Off MakeChurchEazy",
  message: "Use promo code SAVE50-2M to get 50% off for 2 month(s).",
  audience: "expired_trials",
  targetEmails: [],
  ctaUrl: `${APP}/subscription/plans?promo=SAVE50-2M&plan=growth&billing=monthly`,
  offerCode: "SAVE50-2M",
  offerDiscountPercent: 50,
  offerDurationMonths: 2,
  offerMaxRedemptions: null,
  offerRedemptionCount: 0,
  offerApplicablePlans: ["growth"],
  offerApplicableBillingCycles: ["monthly"],
  expiresAt: "2027-01-10T12:00:00.000Z",
} as unknown as Announcement;
const personal = {
  ...campaign,
  message: "Exclusive offer: Get 50% off the growth plan for 2 month(s).",
  audience: "all_users",
  ctaUrl: undefined,
  targetEmails: ["a@church.test"],
  targetUserIds: ["u1"],
  offerMaxRedemptions: 1,
} as unknown as Announcement;
const form = (over: Record<string, unknown> = {}) => ({
  discountPercent: 50,
  durationMonths: 2,
  applicablePlans: ["basic"],
  applicableBillingCycles: ["monthly"],
  audience: "expired_trials",
  targetEmails: [],
  maxRedemptions: null,
  expiresAt: "2027-01-10T12:00:00.000Z",
  ...over,
});
const personalForm = (over: Record<string, unknown> = {}) => form({ audience: "all_users", targetEmails: ["a@church.test"], maxRedemptions: 1, ...over });
const edit = (existing: Announcement, input: Record<string, unknown>) => buildDiscountEdit(existing, input, APP, NOW);

describe("buildDiscountEdit", () => {
  it("moves a campaign from Growth to Basic, including the pop-up link, and keeps its audience", () => {
    const changes = edit(campaign, form());
    expect(changes).toMatchObject({ offerApplicablePlans: ["basic"], audience: "expired_trials", expiresAt: "2027-01-10T12:00:00.000Z" });
    expect(changes.ctaUrl).toBe(`${APP}/subscription/plans?promo=SAVE50-2M&plan=basic&billing=monthly`);
    expect(changes).not.toHaveProperty("offerCode");
  });

  it("updates automatic wording but leaves an admin's own wording alone", () => {
    expect(edit(personal, personalForm()).message).toBe("Exclusive offer: Get 50% off the basic plan for 2 month(s).");
    const own = { ...campaign, title: "Christmas gift", message: "For you" } as Announcement;
    const changes = edit(own, form({ discountPercent: 40 }));
    expect(changes).not.toHaveProperty("title");
    expect(changes).not.toHaveProperty("message");
  });

  it("keeps a personal code tied to its person unless the emails change", () => {
    expect(edit(personal, personalForm())).not.toHaveProperty("targetUserIds");
    expect(edit(personal, personalForm({ targetEmails: ["b@church.test"] })).targetUserIds).toEqual([]);
    expect(() => edit(personal, personalForm({ targetEmails: [] }))).toThrow(/one person/);
  });

  it("refuses bad values", () => {
    expect(() => edit(campaign, form({ discountPercent: 100 }))).toThrow(/Discount %/);
    expect(() => edit(campaign, form({ applicablePlans: ["pro"] }))).toThrow(/plan/);
    expect(() => edit(campaign, form({ audience: "everyone" }))).toThrow(/audience/);
    expect(() => edit(campaign, form({ targetEmails: ["nope"] }))).toThrow(/valid email/);
    expect(() => edit(campaign, form({ expiresAt: "2026-12-01T00:00:00.000Z" }))).toThrow(/future/);
    expect(() => edit(personal, personalForm({ expiresAt: null }))).toThrow(/expiry/);
    expect(() => edit({ ...campaign, offerRedemptionCount: 3 } as Announcement, form({ maxRedemptions: 2 }))).toThrow(/already been used 3/);
  });

  it("refuses win-back codes", () => {
    expect(() => edit({ ...campaign, audience: "personal_offer_users" } as Announcement, form())).toThrow(/Win-back/);
  });
});
