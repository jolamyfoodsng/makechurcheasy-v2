import type { useTranslations } from "next-intl";

/** The translator a component gets from `useTranslations()`, for helpers that build text outside a component. */
export type Translate = ReturnType<typeof useTranslations>;

/**
 * The locale for dates and lists: the language the page is shown in. For parts that load in the
 * browser; a component that is also drawn on the server passes its own `useLocale()` to `dateLocaleOf`.
 */
export function dateLocale(): string {
  return dateLocaleOf(typeof document === "undefined" ? "en-US" : document.documentElement.lang);
}

export function dateLocaleOf(locale: string): string {
  if (!locale || locale === "en") return "en-US";
  // "gh" is our name for Twi; browsers know it as Akan.
  return locale === "gh" ? "ak" : locale;
}

/** "Basic or Growth", "Basic and Growth", in the page's language. */
export function listText(names: string[], type: "or" | "and"): string {
  return new Intl.ListFormat(dateLocale(), { type: type === "or" ? "disjunction" : "conjunction" }).format(names);
}
