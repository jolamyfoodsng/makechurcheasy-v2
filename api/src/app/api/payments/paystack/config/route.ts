import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/auth";
import { resolvePaymentPricing } from "@/lib/paymentPricing";
import { getPlatformSettings } from "@/lib/platformSettings";
import { isPaystackConfigured, isPaystackCurrencySupported } from "@/lib/paystack";

export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthUserFromRequest(req);
    if (!authUser?.mongoUser?._id) {
      return NextResponse.json({ enabled: false }, { status: 401 });
    }

    const platformSettings = await getPlatformSettings();
    const pricing = await resolvePaymentPricing(req, authUser.mongoUser.country, "paystack");

    return NextResponse.json({
      enabled:
        platformSettings.system.allowPayments &&
        platformSettings.controls?.paymentProviders?.paystack !== false &&
        isPaystackConfigured() &&
        isPaystackCurrencySupported(pricing.checkoutPricing.currency),
      paymentMethod: "paystack",
      defaultProvider: platformSettings.controls?.defaultPaymentProvider ?? "auto",
      country: pricing.countryCode,
      currency: pricing.checkoutPricing.currency,
    });
  } catch (error) {
    console.error("[Paystack Config] Error:", error);
    return NextResponse.json({ enabled: false });
  }
}
