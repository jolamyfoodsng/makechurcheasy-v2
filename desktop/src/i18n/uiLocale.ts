import i18n from "../i18n";

/** The interface language, for writing dates and times. Use it in place of a fixed or computer language. */
export function uiLocale(): string {
  return i18n.language || "en-US";
}
