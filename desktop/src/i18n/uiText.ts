import i18next from "i18next";

/**
 * Interface text outside a component (option lists, toasts), in the current language.
 * Inside a component use `t` from useTranslation(), so it changes as soon as the language does.
 * In a list, make it a getter: `get label() { return uiText("dock.ui.compact", "Compact"); }`.
 */
export function uiText(key: string, english: string, values: Record<string, string | number> = {}): string {
  if (i18next.isInitialized) return i18next.t(key, { defaultValue: english, ...values });
  return english.replace(/{{(\w+)}}/g, (_, name: string) => String(values[name] ?? ""));
}
