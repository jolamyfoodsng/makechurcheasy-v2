import type { Announcement, AnnouncementAudience, DiscountBillingCycle, PlanTier } from "@/types/schemas";
import { asStringArray, normalizeDiscountCode } from "./discountCode";

/** Pure rules for editing a discount an admin already created (no database), so they can be tested on their own. */

export class DiscountEditError extends Error {}

const PLANS: PlanTier[] = ["growth", "basic"];
const CYCLES: DiscountBillingCycle[] = ["monthly", "yearly"];
const AUDIENCES: AnnouncementAudience[] = [
  "all_users",
  "free_users",
  "expired_trials",
  "cancelled_users",
  "inactive_7d",
  "inactive_30d",
  "never_opened_app",
];

/** Win-back offers write their own codes, so those are changed on the Win-back offers page. */
export function isWinBackDiscount(discount: Announcement): boolean {
  return Boolean(discount.personalOffer?.ladderId) || discount.audience === "personal_offer_users";
}

function wholeNumber(value: unknown, label: string, min: number, max: number): number {
  const number = typeof value === "string" && !value.trim() ? NaN : Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new DiscountEditError(`${label} must be a whole number between ${min} and ${max}.`);
  }
  return number;
}

function pickList<T extends string>(value: unknown, allowed: T[], label: string): T[] {
  const chosen = asStringArray(value);
  const picked = allowed.filter((item) => chosen.includes(item));
  if (picked.length === 0 || picked.length !== new Set(chosen).size) throw new DiscountEditError(`Choose a valid ${label}.`);
  return picked;
}

/** The wording written for a discount when the admin does not write their own. */
function automaticMessages(code: string, percent: number, months: number, plans: string[]): { campaign: string; personal: string } {
  return {
    campaign: `Use promo code ${code} to get ${percent}% off for ${months} month(s).`,
    personal: `Exclusive offer: Get ${percent}% off the ${plans.join(" or ")} plan for ${months} month(s).`,
  };
}

/**
 * Turns the edit form into the fields to save. The code itself never changes, because people may already
 * have it. Automatic wording follows the new values; wording an admin wrote is left alone.
 */
export function buildDiscountEdit(
  existing: Announcement,
  input: Record<string, unknown>,
  appUrl: string,
  nowIso: string,
): Partial<Announcement> {
  if (isWinBackDiscount(existing)) {
    throw new DiscountEditError("This code belongs to a win-back offer. Change it on the Win-back offers page.");
  }

  const code = normalizeDiscountCode(existing.offerCode);
  const percent = wholeNumber(input.discountPercent, "Discount %", 1, 95);
  const months = wholeNumber(input.durationMonths, "Duration", 1, 60);
  const plans = pickList(input.applicablePlans, PLANS, "plan");
  const cycles = pickList(input.applicableBillingCycles, CYCLES, "billing cycle");

  const used = Number(existing.offerRedemptionCount || 0);
  const noLimit = input.maxRedemptions === null || input.maxRedemptions === undefined || input.maxRedemptions === "";
  const maxRedemptions = noLimit ? null : wholeNumber(input.maxRedemptions, "Redemption limit", 1, 1000000);
  if (maxRedemptions !== null && maxRedemptions < used) {
    throw new DiscountEditError(`This code has already been used ${used} time(s), so the limit cannot be lower than that.`);
  }

  const audience = String(input.audience || "") as AnnouncementAudience;
  if (audience !== existing.audience && !AUDIENCES.includes(audience)) throw new DiscountEditError("Choose a valid audience.");

  const emails = [...new Set(asStringArray(input.targetEmails).map((email) => email.trim().toLowerCase()).filter(Boolean))];
  const badEmail = emails.find((email) => !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email));
  if (badEmail) throw new DiscountEditError(`"${badEmail}" is not a valid email address.`);
  const oldEmails = asStringArray(existing.targetEmails);
  const emailsChanged = emails.length !== oldEmails.length || emails.some((email) => !oldEmails.includes(email));
  // Emptying the list on a code made for one person would open it to a whole audience.
  if (emails.length === 0 && existing.targetUserIds?.length) {
    throw new DiscountEditError("This code was made for one person. Keep at least one email on it.");
  }

  let expiresAt: string | null = null;
  if (input.expiresAt) {
    const time = new Date(String(input.expiresAt)).getTime();
    if (Number.isNaN(time)) throw new DiscountEditError("Choose a valid expiry date.");
    expiresAt = new Date(time).toISOString();
    if (expiresAt !== existing.expiresAt && expiresAt <= nowIso) throw new DiscountEditError("The expiry date must be in the future.");
  } else if (emails.length > 0) {
    throw new DiscountEditError("A discount for named people needs an expiry date.");
  }

  const changes: Partial<Announcement> = {
    offerDiscountPercent: percent,
    offerDurationMonths: months,
    offerApplicablePlans: plans,
    offerApplicableBillingCycles: cycles,
    offerMaxRedemptions: maxRedemptions,
    audience,
    targetEmails: emails,
    expiresAt,
    updatedAt: nowIso,
  };
  // The person a code was made for is also stored by user id, which would shut out any new email.
  if (emailsChanged && existing.targetUserIds?.length) changes.targetUserIds = [];

  const oldPercent = Number(existing.offerDiscountPercent || 0);
  const oldText = automaticMessages(code, oldPercent, Number(existing.offerDurationMonths || 1), asStringArray(existing.offerApplicablePlans));
  const newText = automaticMessages(code, percent, months, plans);
  if (existing.title === `${oldPercent}% Off MakeChurchEazy`) changes.title = `${percent}% Off MakeChurchEazy`;
  if (existing.message === oldText.campaign) changes.message = newText.campaign;
  else if (existing.message === oldText.personal) changes.message = newText.personal;

  // The pop-up's button carries the plan and billing cycle in its link.
  if (existing.ctaUrl?.includes("/subscription/plans?promo=")) {
    changes.ctaUrl = `${appUrl}/subscription/plans?${new URLSearchParams({ promo: code, plan: plans[0], billing: cycles[0] }).toString()}`;
  }
  return changes;
}
