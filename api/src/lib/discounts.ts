import { ObjectId } from "mongodb";
import clientPromise from "./mongodb";
import { COLLECTIONS } from "./db";
import { userMatchesAnnouncement } from "./announcements";
import { markOfferRedeemed } from "./offerMatch";
import type { Announcement, DiscountBillingCycle, PlanTier } from "@/types/schemas";
import { asStringArray, normalizeDiscountCode, pickUsableDiscounts, type PersonalDiscount } from "./discountCode";
import { loadPlanChangeContext } from "./planChangeCredit";

export { normalizeDiscountCode, pickUsableDiscounts, type PersonalDiscount };

export class DiscountCodeError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "DiscountCodeError";
    this.status = status;
  }
}

export interface AppliedDiscount {
  announcementId: string;
  announcementTitle: string;
  code: string;
  percentOff: number;
  durationMonths: number;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
  monthsRemainingAfterCheckout: number;
  /** One-time bundle. originalAmount stays the monthly price, which is what any later payment costs. */
  payMonths?: number;
  getMonths?: number;
  /** Days added to the usual 30. */
  bonusDays?: number;
}

function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function announcementAllowsPlan(announcement: Announcement, plan: PlanTier): boolean {
  const plans = asStringArray(announcement.offerApplicablePlans);
  return plans.length === 0 || plans.includes(plan);
}

function announcementAllowsCycle(announcement: Announcement, billingCycle: DiscountBillingCycle): boolean {
  const cycles = asStringArray(announcement.offerApplicableBillingCycles);
  return cycles.length === 0 || cycles.includes(billingCycle);
}

function remainingMonthsAfterCheckout(durationMonths: number, billingCycle: DiscountBillingCycle): number {
  if (billingCycle !== "monthly") return 0;
  return Math.max(0, durationMonths - 1);
}

/** The live discount (an active announcement carrying an offer code) behind `code`, or null. */
export async function findActiveDiscount(code: string): Promise<Announcement | null> {
  const normalizedCode = normalizeDiscountCode(code);
  if (!normalizedCode) return null;
  const now = new Date().toISOString();
  const client = await clientPromise;
  return client
    .db()
    .collection<Announcement>(COLLECTIONS.ANNOUNCEMENTS)
    .findOne(
      {
        offerCode: normalizedCode,
        status: "active",
        publishAt: { $lte: now },
        $and: [
          { $or: [{ offerDiscountPercent: { $gt: 0 } }, { offerGetMonths: { $gt: 0 } }] },
          { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
        ],
      },
      { collation: { locale: "en", strength: 2 }, sort: { priority: -1, createdAt: -1 } },
    );
}

/** The dashboard link that opens the plans page with the code already applied. */
export function discountClaimUrl(announcement: Announcement): string {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://makechurcheazy.com";
  const params = new URLSearchParams({
    promo: announcement.offerCode || "",
    plan: asStringArray(announcement.offerApplicablePlans)[0] || "growth",
    billing: asStringArray(announcement.offerApplicableBillingCycles)[0] || "monthly",
  });
  return `${appUrl}/subscription/plans?${params.toString()}`;
}

export async function resolveDiscountCode({
  code,
  user,
  plan,
  billingCycle,
  originalAmount,
}: {
  code: string;
  user: Record<string, any>;
  plan: PlanTier;
  billingCycle: DiscountBillingCycle;
  originalAmount: number;
}): Promise<AppliedDiscount> {
  const normalizedCode = normalizeDiscountCode(code);
  if (!normalizedCode) {
    throw new DiscountCodeError("Enter a discount code.");
  }
  if (billingCycle === "lifetime") {
    throw new DiscountCodeError("Discount codes are not available for lifetime offers.");
  }
  if (!originalAmount || originalAmount <= 0) {
    throw new DiscountCodeError("This plan does not have a valid price.");
  }

  const announcement = await findActiveDiscount(normalizedCode);

  if (!announcement) {
    throw new DiscountCodeError("This discount code is not active.");
  }
  if (!announcementAllowsPlan(announcement, plan)) {
    throw new DiscountCodeError(`This discount code does not apply to ${plan}.`);
  }
  if (!announcementAllowsCycle(announcement, billingCycle)) {
    throw new DiscountCodeError(`This discount code does not apply to ${billingCycle} billing.`);
  }
  if (!(await userMatchesAnnouncement(announcement, user))) {
    throw new DiscountCodeError("This discount code is not available for this account.", 403);
  }

  const maxRedemptions = Number(announcement.offerMaxRedemptions || 0);
  const redemptionCount = Number(announcement.offerRedemptionCount || 0);
  if (maxRedemptions > 0 && redemptionCount >= maxRedemptions) {
    throw new DiscountCodeError("This discount code has reached its redemption limit.");
  }

  const getMonths = Math.floor(Number(announcement.offerGetMonths || 0));
  const payMonths = Number(announcement.offerPayMonths || 0);
  if (getMonths > 0 && payMonths > 0) {
    if (billingCycle !== "monthly") throw new DiscountCodeError("This offer is for the monthly price.");
    return {
      announcementId: announcement._id?.toString() || "",
      announcementTitle: announcement.title,
      code: normalizedCode,
      percentOff: 0,
      durationMonths: getMonths,
      originalAmount: roundMoney(originalAmount),
      discountAmount: 0,
      finalAmount: Math.max(1, roundMoney(originalAmount * payMonths)),
      monthsRemainingAfterCheckout: 0,
      payMonths,
      getMonths,
      bonusDays: (getMonths - 1) * 30,
    };
  }

  const percentOff = Math.min(95, Math.max(1, Math.round(Number(announcement.offerDiscountPercent || 0))));
  const durationMonths = Math.min(60, Math.max(1, Math.round(Number(announcement.offerDurationMonths || 1))));
  const discountAmount = roundMoney((originalAmount * percentOff) / 100);
  const finalAmount = Math.max(1, roundMoney(originalAmount - discountAmount));

  return {
    announcementId: announcement._id?.toString() || "",
    announcementTitle: announcement.title,
    code: normalizedCode,
    percentOff,
    durationMonths,
    originalAmount: roundMoney(originalAmount),
    discountAmount,
    finalAmount,
    monthsRemainingAfterCheckout: remainingMonthsAfterCheckout(durationMonths, billingCycle),
  };
}

export async function recordDiscountRedemption({
  discount,
  userId,
  paystackReference,
  plan,
  billingCycle,
}: {
  discount: AppliedDiscount | null;
  userId: string;
  paystackReference: string;
  plan: PlanTier;
  billingCycle: DiscountBillingCycle;
}): Promise<void> {
  if (!discount?.code || !paystackReference) return;

  const client = await clientPromise;
  const db = client.db();
  const now = new Date().toISOString();

  // If the code belonged to a win-back offer, mark that offer redeemed. Safe to
  // repeat, so a payment that is reported twice (webhook and verify) is fine.
  await markOfferRedeemed(userId, discount.code, paystackReference).catch((error) =>
    console.error("[discounts] Could not mark win-back offer redeemed:", error),
  );

  try {
    await db.collection(COLLECTIONS.DISCOUNT_REDEMPTIONS).insertOne({
      code: discount.code,
      announcementId: discount.announcementId,
      userId,
      paystackReference,
      plan,
      billingCycle,
      percentOff: discount.percentOff,
      durationMonths: discount.durationMonths,
      discountAmount: discount.discountAmount,
      finalAmount: discount.finalAmount,
      createdAt: now,
    });
  } catch (error: any) {
    if (error?.code === 11000) return;
    throw error;
  }

  if (ObjectId.isValid(discount.announcementId)) {
    await db.collection(COLLECTIONS.ANNOUNCEMENTS).updateOne(
      { _id: new ObjectId(discount.announcementId) },
      { $inc: { offerRedemptionCount: 1 }, $set: { updatedAt: now } },
    );
  }
}

export function discountFromPaymentMetadata(metadata: Record<string, any>): AppliedDiscount | null {
  const code = normalizeDiscountCode(metadata.discountCode);
  if (!code) return null;

  const originalAmount = Number(metadata.discountOriginalPrice ?? metadata.originalPrice ?? 0);
  const discountAmount = Number(metadata.discountAmount ?? 0);
  const finalAmount = Number(metadata.discountedPrice ?? metadata.price ?? 0);
  const percentOff = Number(metadata.discountPercent ?? 0);
  const durationMonths = Number(metadata.discountDurationMonths ?? 1);

  return {
    announcementId: String(metadata.discountAnnouncementId || ""),
    announcementTitle: String(metadata.discountAnnouncementTitle || ""),
    code,
    percentOff: Number.isFinite(percentOff) ? percentOff : 0,
    durationMonths: Number.isFinite(durationMonths) ? durationMonths : 1,
    originalAmount: Number.isFinite(originalAmount) ? originalAmount : 0,
    discountAmount: Number.isFinite(discountAmount) ? discountAmount : 0,
    finalAmount: Number.isFinite(finalAmount) ? finalAmount : 0,
    monthsRemainingAfterCheckout: Number(metadata.discountMonthsRemaining ?? 0) || 0,
    payMonths: Number(metadata.bundlePayMonths) || 0,
    getMonths: Number(metadata.bundleGetMonths) || 0,
    bonusDays: Number(metadata.bonusDays) || 0,
  };
}

/** Discounts given to this person personally (their user id or email is on the offer) that they can still use. */
export async function getPersonalDiscountsForUser(user: Record<string, any>): Promise<PersonalDiscount[]> {
  const userId = user._id?.toString?.() || String(user._id || "");
  const email = String(user.email || "").toLowerCase();
  if (!userId) return [];

  const nowIso = new Date().toISOString();
  const client = await clientPromise;
  const db = client.db();
  const targets: Record<string, unknown>[] = [{ targetUserIds: userId }];
  if (email) targets.push({ targetEmails: email });

  const candidates = await db
    .collection<Announcement>(COLLECTIONS.ANNOUNCEMENTS)
    .find({
      status: "active",
      publishAt: { $lte: nowIso },
      offerCode: { $exists: true, $nin: [null, ""] },
      $and: [
        { $or: [{ offerDiscountPercent: { $gt: 0 } }, { offerGetMonths: { $gt: 0 } }] },
        { $or: targets },
        { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: nowIso } }] },
      ],
    })
    .sort({ priority: -1, createdAt: -1 })
    .limit(20)
    .toArray();
  if (candidates.length === 0) return [];

  const matching: Announcement[] = [];
  for (const announcement of candidates) {
    if (await userMatchesAnnouncement(announcement, user)) matching.push(announcement);
  }

  const codes = matching.map((a) => normalizeDiscountCode(a.offerCode)).filter(Boolean);
  const redemptions = codes.length
    ? await db
        .collection(COLLECTIONS.DISCOUNT_REDEMPTIONS)
        .find({ userId: { $in: [userId, ...(ObjectId.isValid(userId) ? [new ObjectId(userId)] : [])] }, code: { $in: codes } }, { projection: { code: 1 } })
        .toArray()
    : [];
  const redeemed = new Set(redemptions.map((r) => normalizeDiscountCode(r.code)));

  const planContext = await loadPlanChangeContext(userId, user).catch(() => null);
  return pickUsableDiscounts(matching, redeemed, nowIso, planContext?.currentCycle ?? null);
}
