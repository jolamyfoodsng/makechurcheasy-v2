export interface DiscountItem {
  _id: string;
  offerCode: string;
  offerDiscountPercent: number;
  offerDurationMonths: number;
  offerMaxRedemptions?: number | null;
  offerRedemptionCount?: number;
  offerApplicablePlans?: string[];
  offerApplicableBillingCycles?: string[];
  audience?: string;
  targetEmails?: string[];
  personalOffer?: { ladderId?: string } | null;
  status: "active" | "archived" | "draft";
  expiresAt?: string | null;
  createdAt: string;
  claimUrl: string;
}

export const AUDIENCES: ReadonlyArray<readonly [id: string, label: string]> = [
  ["all_users", "All users"],
  ["free_users", "Free plan users only"],
  ["expired_trials", "Expired trial users only"],
  ["cancelled_users", "Cancelled subscribers only"],
  ["inactive_7d", "Inactive for 7+ days"],
  ["inactive_30d", "Inactive for 30+ days"],
  ["never_opened_app", "Never opened desktop app"],
];

/** Codes written by a win-back offer are changed on the Win-back offers page, not here. */
export function isWinBack(discount: DiscountItem): boolean {
  return Boolean(discount.personalOffer?.ladderId) || discount.audience === "personal_offer_users";
}
