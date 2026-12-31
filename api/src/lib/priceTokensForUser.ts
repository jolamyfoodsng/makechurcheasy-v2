import { getCountryPricing } from "./countryPricing";
import { resolveFlutterwavePricing } from "./flutterwavePricing";
import { buildPriceTokens, type PriceTokens } from "./priceTokens";

/** The same prices the default checkout (Flutterwave) charges this country. */
export async function priceTokensForCountry(
  country: unknown,
  bundle?: { payMonths?: number | null; getMonths?: number | null },
): Promise<PriceTokens> {
  const code = String(country || "");
  const pricing = await resolveFlutterwavePricing(code, await getCountryPricing(code));
  return buildPriceTokens({
    currencySymbol: pricing.currencySymbol,
    basicMonthly: pricing.plans.basic.monthly,
    growthMonthly: pricing.plans.growth.monthly,
    payMonths: Number(bundle?.payMonths) || 0,
    getMonths: Number(bundle?.getMonths) || 0,
  });
}
