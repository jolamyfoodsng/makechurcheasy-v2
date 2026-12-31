/**
 * Price placeholders for offers and announcements. An admin writes {offer_price} or
 * {basic_price} and the API swaps in the viewer's own current price, read from the
 * country pricing they can change in Admin, so no redeploy or app update is needed.
 */

export interface PriceTokenInput {
  currencySymbol: string;
  basicMonthly: number;
  growthMonthly: number;
  /** One-time bundle: pay for payMonths, get getMonths of Basic. */
  payMonths?: number;
  getMonths?: number;
}

export type PriceTokens = Record<string, string>;

export function buildPriceTokens(input: PriceTokenInput): PriceTokens {
  const money = (amount: number) =>
    `${input.currencySymbol}${(Math.round(amount * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  const months = (n: number) => `${n} month${n === 1 ? "" : "s"}`;
  const tokens: PriceTokens = {
    basic_price: money(input.basicMonthly),
    growth_price: money(input.growthMonthly),
  };
  if (input.getMonths && input.payMonths) {
    tokens.offer_price = money(input.basicMonthly * input.payMonths);
    tokens.offer_was = money(input.basicMonthly * input.getMonths);
    tokens.offer_pay = months(input.payMonths);
    tokens.offer_get = months(input.getMonths);
  }
  return tokens;
}

/** Unknown placeholders are left as written. */
export function fillPriceTokens(text: string, tokens: PriceTokens): string {
  return text.replace(/\{([a-z_]+)\}/g, (match, key: string) => tokens[key] ?? match);
}

export function hasPriceTokens(...texts: Array<string | null | undefined>): boolean {
  return texts.some((text) => /\{(basic_price|growth_price|offer_[a-z]+)\}/.test(text || ""));
}
