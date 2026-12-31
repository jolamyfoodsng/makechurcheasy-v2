import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/auth";
import { getPersonalDiscountsForUser } from "@/lib/discounts";
import { listActiveOffersForUser } from "@/lib/offerJourneys";
import { priceTokensForCountry } from "@/lib/priceTokensForUser";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Device-Id, X-Device-Secret, X-App-Version",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/user/discounts
 *
 * The discounts given to this person personally that they can still use. Once one is used, expires or is
 * used up it is no longer returned, so the dashboard banner for it goes away.
 */
export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthUserFromRequest(req);
    if (!authUser?.mongoUser?._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: CORS_HEADERS });
    }
    const discounts = await getPersonalDiscountsForUser(authUser.mongoUser);
    // The end-of-trial offer shows in the same banner.
    const country = authUser.mongoUser.country;
    const ending = await Promise.all((await listActiveOffersForUser(authUser.mongoUser._id.toString()).catch(() => []))
      .filter((offer) => offer.ladderId === "trial_ending" && offer.code)
      .map(async (offer) => {
        const tokens = await priceTokensForCountry(country, offer);
        return {
        price: tokens.offer_price,
        wasPrice: tokens.offer_was,
        code: offer.code as string,
        percentOff: offer.percentOff,
        durationMonths: offer.getMonths,
        payMonths: offer.payMonths,
        getMonths: offer.getMonths,
        plan: offer.plans[0] || "basic",
        billingCycle: offer.billingCycle,
        expiresAt: offer.closesAt,
        claimPath: `/subscription/plans?promo=${encodeURIComponent(offer.code as string)}&plan=${offer.plans[0] || "basic"}&billing=${offer.billingCycle}`,
        };
      }));
    return NextResponse.json({ discounts: [...ending, ...discounts] }, { headers: { ...CORS_HEADERS, "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[UserDiscounts] GET error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500, headers: CORS_HEADERS });
  }
}
