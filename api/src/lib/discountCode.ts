import type { Announcement, DiscountBillingCycle, PlanTier } from "@/types/schemas";

/** Pure discount helpers (no database), so they can be tested on their own. */

export function normalizeDiscountCode(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
}

export function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value === "string") {
    return value.split(",").map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

/** A discount given to one person (by an admin or a campaign), as the dashboard shows it. */
export interface PersonalDiscount {
  code: string;
  percentOff: number;
  durationMonths: number;
  payMonths?: number;
  getMonths?: number;
  plan: PlanTier | null;
  billingCycle: DiscountBillingCycle | null;
  expiresAt: string | null;
  /** Dashboard path that opens the plans page with the code already applied. */
  claimPath: string;
}

/**
 * From announcements that carry an offer code, the ones this person can still use: live, not expired, not
 * used up, and not already used by them. Soonest to expire first.
 */
export function pickUsableDiscounts(
  announcements: Announcement[],
  redeemedCodes: ReadonlySet<string>,
  nowIso: string,
  /** The billing period of the plan they pay for now. Yearly plans cannot move to monthly, so monthly-only discounts are of no use to them. */
  currentCycle?: "monthly" | "yearly" | null,
): PersonalDiscount[] {
  const usable: PersonalDiscount[] = [];
  for (const announcement of announcements) {
    const code = normalizeDiscountCode(announcement.offerCode);
    const percentOff = Number(announcement.offerDiscountPercent || 0);
    const getMonths = Number(announcement.offerGetMonths || 0);
    if (!code || !(percentOff > 0 || getMonths > 0)) continue;
    if (announcement.status !== "active") continue;
    if (announcement.publishAt > nowIso) continue;
    if (announcement.expiresAt && announcement.expiresAt <= nowIso) continue;
    const maxRedemptions = Number(announcement.offerMaxRedemptions || 0);
    if (maxRedemptions > 0 && Number(announcement.offerRedemptionCount || 0) >= maxRedemptions) continue;
    if (redeemedCodes.has(code)) continue;

    const plan = (asStringArray(announcement.offerApplicablePlans)[0] || null) as PlanTier | null;
    const billingCycle = (asStringArray(announcement.offerApplicableBillingCycles)[0] || null) as DiscountBillingCycle | null;
    const cycles = asStringArray(announcement.offerApplicableBillingCycles);
    if (currentCycle === "yearly" && cycles.length > 0 && !cycles.includes("yearly")) continue;
    const params = new URLSearchParams({ promo: code });
    if (plan) params.set("plan", plan);
    if (billingCycle) params.set("billing", billingCycle);
    usable.push({
      code,
      percentOff: getMonths > 0 ? 0 : Math.min(95, Math.max(1, Math.round(percentOff))),
      durationMonths: getMonths > 0 ? getMonths : Math.min(60, Math.max(1, Math.round(Number(announcement.offerDurationMonths || 1)))),
      ...(getMonths > 0 ? { payMonths: Number(announcement.offerPayMonths || 0), getMonths } : {}),
      plan,
      billingCycle,
      expiresAt: announcement.expiresAt || null,
      claimPath: `/subscription/plans?${params.toString()}`,
    });
  }
  return usable.sort((a, b) => (a.expiresAt || "9999").localeCompare(b.expiresAt || "9999"));
}

