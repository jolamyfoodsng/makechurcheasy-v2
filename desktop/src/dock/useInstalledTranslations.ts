import { useEffect, useState } from "react";
import { buildInstalledTranslationOptions, type BibleTranslationOption } from "./bibleTranslationAvailability";

/**
 * The Bible versions the church has actually downloaded (plus the built-in KJV),
 * read from the same local database the Bible tab uses. Shows the last known list
 * straight away, then refreshes it.
 */
export function useInstalledTranslations(): BibleTranslationOption[] {
  const [options, setOptions] = useState<BibleTranslationOption[]>(() => {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem("__mce_dock_cached_translations_v1") : null;
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as BibleTranslationOption[];
    } catch {
      // fall through to the built-in default
    }
    return buildInstalledTranslationOptions([]);
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { getInstalledTranslations } = await import("../bible/bibleDb");
        const installed = await getInstalledTranslations();
        if (cancelled || installed.length === 0) return;
        setOptions(buildInstalledTranslationOptions(installed));
      } catch {
        // keep the cached list
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return options;
}
