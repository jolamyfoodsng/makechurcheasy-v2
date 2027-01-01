import i18n from "../i18n";

const ENGLISH = "en-US";
let cache: { language: string; exact: Map<string, string>; patterns: Array<[RegExp, string]> } | null = null;

function buildCache(language: string) {
  const english = i18n.getResourceBundle(ENGLISH, "translation") as Record<string, unknown> | undefined;
  const local = i18n.getResourceBundle(language, "translation") as Record<string, unknown> | undefined;
  const exact = new Map<string, string>();
  const patterns: Array<[RegExp, string]> = [];
  for (const [key, value] of Object.entries(local ?? {})) {
    const source = english?.[key];
    if (typeof value !== "string" || typeof source !== "string") continue;
    if (!value.includes("{{")) {
      if (!exact.has(value)) exact.set(value, source);
      continue;
    }
    const fixed = value.split(/\{\{\w+\}\}/);
    if (fixed.join("").trim().length < 12) continue;
    patterns.push([new RegExp(`^${fixed.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s\\S]*")}$`), source]);
  }
  return { language, exact, patterns };
}

/**
 * The English wording of a message that may already be in the interface language. For code that
 * decides what to do from the words of an error: those checks only know the English ones. A message
 * that isn't one of ours (from OBS, the system or the network) comes back as it is.
 */
export function englishOf(message: string): string {
  const language = i18n.resolvedLanguage ?? i18n.language;
  if (!message || !language || language === ENGLISH) return message;
  if (cache?.language !== language) cache = buildCache(language);
  return cache.exact.get(message) ?? cache.patterns.find(([pattern]) => pattern.test(message))?.[1] ?? message;
}
