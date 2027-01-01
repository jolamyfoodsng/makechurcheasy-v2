/**
 * speechLanguage.ts — Which language Speech to Scripture listens for on this computer.
 *
 * "en" (default): English references only. "auto": English and French, worked out sentence by sentence.
 * The admin can set it for every church (Admin → Settings → Controls); otherwise each church picks on the
 * Verse AI page. The speech model is always the admin's.
 */
import { getSettings, updateSettings } from "../multiview/mvStore";
import { getAdminControls } from "./desktopConfig";
import type { DesktopAdminControls } from "./desktopConfigTypes";

export type SpeechLanguage = "en" | "auto";
type SpeechModel = DesktopAdminControls["speech"]["model"];

/** The language the admin set for everyone, or null when each church chooses. */
export function getAdminSpeechLanguage(): SpeechLanguage | null {
  const { language } = getAdminControls().speech;
  return language === "en" || language === "auto" ? language : null;
}

export function getSpeechLanguage(): SpeechLanguage {
  return getAdminSpeechLanguage() ?? (getSettings().speechLanguage === "auto" ? "auto" : "en");
}

export function setSpeechLanguage(language: SpeechLanguage): void {
  updateSettings({ speechLanguage: language });
}

/** The old English-only model writes French as wrong English words, so "auto" replaces it. The others all hear French. */
export function speechModelFor(language: SpeechLanguage, adminModel: SpeechModel): SpeechModel {
  return language === "auto" && adminModel === "universal-streaming-english" ? "universal-streaming-multilingual" : adminModel;
}

/** The newer models end every unfinished line with a full stop and may still rewrite it ("aux Romains." → "chapitre 8."). */
export function rewritesUnfinishedLines(model: SpeechModel): boolean {
  return !model.startsWith("universal-streaming-");
}

/** The newer models know 32 languages; naming ours stops an accent being written in another one. */
export function speechLanguageCodes(language: SpeechLanguage): string[] {
  return language === "auto" ? ["en", "fr"] : ["en"];
}
