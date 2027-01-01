import i18n from "../i18n";
import { dockBridge } from "./dockBridge";
import { readNativeDockSetting, writeNativeDockSetting } from "./localDockSettings";
import {
  getInterfaceLocaleByCode,
  resolveInterfaceLocale,
} from "../i18n/localeCatalog";

const STORAGE_KEY = "mce_interface_language";
/** The church profile language this computer last saw. */
const PROFILE_KEY = "mce_profile_interface_language";

export function getStoredInterfaceLanguage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getResolvedInterfaceLanguage(country?: string | null, browserLocale?: string | null): string {
  return resolveInterfaceLocale(getStoredInterfaceLanguage(), country, browserLocale);
}

export function getInterfaceLanguageLabel(code: string): string {
  return getInterfaceLocaleByCode(code)?.nativeName || getInterfaceLocaleByCode(code)?.name || code;
}

export async function applyInterfaceLanguagePreference(
  localeInput: string,
  options: { country?: string | null; broadcast?: boolean } = {},
): Promise<string> {
  const resolved = resolveInterfaceLocale(localeInput, options.country, typeof navigator !== "undefined" ? navigator.language : "");

  try {
    localStorage.setItem(STORAGE_KEY, resolved);
  } catch {
    // ignore storage failures
  }

  // The Dock has its own browser storage in OBS, so it reads the language from the shared settings.
  void writeNativeDockSetting(STORAGE_KEY, resolved);

  await i18n.changeLanguage(resolved);

  if (options.broadcast !== false) {
    dockBridge.sendLanguageChanged(resolved);
  }

  return resolved;
}

/**
 * Brings the saved language back after the shared settings have loaded. The Dock always uses the
 * shared one. The app keeps the one on its page and fills in whichever copy is missing: moving old
 * settings into the shared database removes the page's copy.
 */
export async function restoreSavedInterfaceLanguage(target: "app" | "dock"): Promise<void> {
  const shared = readNativeDockSetting<unknown>(STORAGE_KEY);
  const saved = typeof shared === "string" && shared.trim() ? resolveInterfaceLocale(shared) : "";
  if (target === "app") {
    const stored = getStoredInterfaceLanguage();
    if (stored) {
      if (!saved) void writeNativeDockSetting(STORAGE_KEY, resolveInterfaceLocale(stored));
      return;
    }
  }
  if (!saved) return;
  if (target === "app") {
    try {
      localStorage.setItem(STORAGE_KEY, saved);
    } catch {
      // ignore storage failures
    }
  }
  if (i18n.language !== saved) await i18n.changeLanguage(saved);
}

/**
 * The church profile syncs on every start. Its language applies when this computer has none yet,
 * or when it was changed on the profile since the last sync; otherwise the language chosen in
 * the app stays.
 */
export async function applyProfileLanguage(profileLanguage: string, country?: string | null): Promise<void> {
  const stored = getStoredInterfaceLanguage();
  let lastSeen: string | null = null;
  try {
    lastSeen = localStorage.getItem(PROFILE_KEY);
    localStorage.setItem(PROFILE_KEY, profileLanguage);
  } catch {
    // ignore storage failures
  }
  const changedOnProfile = lastSeen !== null && lastSeen !== profileLanguage;
  if (stored && !changedOnProfile) return;
  await applyInterfaceLanguagePreference(profileLanguage, { country, broadcast: true });
}
