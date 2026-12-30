import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/auth";
import { resolvePaymentPricing } from "@/lib/paymentPricing";
import { getPlatformSettings } from "@/lib/platformSettings";
import { isBachsConfigured, isBachsCurrencySupported } from "@/lib/bachs";

export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthUserFromRequest(req);
    if (!authUser?.mongoUser?._id) {
      return NextResponse.json({ enabled: false }, { status: 401 });
    }

    const platformSettings = await getPlatformSettings();
    const pricingResolution = await resolvePaymentPricing(req, authUser.mongoUser.country, "bachs");
    const localCurrency = String(pricingResolution.checkoutPricing.currency || "").toUpperCase();
    // Prices in a currency Bachs.io does not collect are charged in USD.
    const chargesLocalCurrency = isBachsCurrencySupported(localCurrency);
    const currency = chargesLocalCurrency ? localCurrency : "USD";

    return NextResponse.json({
      enabled:
        platformSettings.system.allowPayments &&
        platformSettings.controls?.paymentProviders?.bachs !== false &&
        isBachsConfigured() &&
        isBachsCurrencySupported(currency),
      paymentMethod: "bachs",
      defaultProvider: platformSettings.controls?.defaultPaymentProvider ?? "auto",
      country: pricingResolution.countryCode,
      currency,
      chargesLocalCurrency,
      countryResolutionRequired: pricingResolution.requiresCountrySelection,
    });
  } catch (error) {
    console.error("[Bachs Config] Error:", error);
    return NextResponse.json({ enabled: false });
  }
}
