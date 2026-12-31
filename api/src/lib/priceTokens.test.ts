import { describe, expect, it } from "vitest";
import { buildPriceTokens, fillPriceTokens, hasPriceTokens } from "./priceTokens";

const naira = { currencySymbol: "₦", basicMonthly: 2700, growthMonthly: 5500 };

describe("price placeholders", () => {
  it("fills the offer and normal price", () => {
    const tokens = buildPriceTokens({ ...naira, payMonths: 1, getMonths: 2 });
    expect(fillPriceTokens("{offer_was} {offer_price}: pay {offer_pay}, get {offer_get}", tokens))
      .toBe("₦5,400 ₦2,700: pay 1 month, get 2 months");
  });
  it("follows a changed price and handles half price", () => {
    const tokens = buildPriceTokens({ ...naira, basicMonthly: 3000, payMonths: 1.5, getMonths: 3 });
    expect(tokens.offer_price).toBe("₦4,500");
    expect(tokens.offer_was).toBe("₦9,000");
  });
  it("leaves unknown placeholders alone", () => {
    expect(fillPriceTokens("{email} {offer_price}", buildPriceTokens(naira))).toBe("{email} {offer_price}");
    expect(hasPriceTokens("Only {basic_price}")).toBe(true);
    expect(hasPriceTokens("Hello {email}")).toBe(false);
  });
});
