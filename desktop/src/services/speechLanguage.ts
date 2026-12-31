/**
 * speechLanguage.ts — Which language Speech to Scripture listens for on this computer.
 *
 * "en" (default): the model chosen in Admin → Settings → Controls, and English references only.
 * "auto": English and French. The multilingual model works out the language by itself, sentence by sentence.
 */
import { getSettings, updateSettings } from "../multiview/mvStore";
import type { DesktopAdminControls } from "./desktopConfigTypes";

export type SpeechLanguage = "en" | "auto";
type SpeechModel = DesktopAdminControls["speech"]["model"];

export function getSpeechLanguage(): SpeechLanguage {
  return getSettings().speechLanguage === "auto" ? "auto" : "en";
}

export function setSpeechLanguage(language: SpeechLanguage): void {
  updateSettings({ speechLanguage: language });
}

/** The English-only model writes French as wrong English words, so "auto" replaces it. The others all hear French. */
export function speechModelFor(language: SpeechLanguage, adminModel: SpeechModel): SpeechModel {
  return language === "auto" && adminModel === "universal-streaming-english" ? "universal-streaming-multilingual" : adminModel;
}
