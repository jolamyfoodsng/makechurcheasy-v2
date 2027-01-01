import { useState } from "react";
import i18n from "../i18n";
import { LanguageDialog } from "./LanguageDialog";
import {
  applyInterfaceLanguagePreference,
  getResolvedInterfaceLanguage,
  getStoredInterfaceLanguage,
} from "../services/interfaceLanguage";

const PROMPT_SEEN_KEY = "mce_interface_language_prompt_seen";

function hasSeenPrompt(): boolean {
  try {
    return localStorage.getItem(PROMPT_SEEN_KEY) === "true";
  } catch {
    return false;
  }
}

function markPromptSeen(): void {
  try {
    localStorage.setItem(PROMPT_SEEN_KEY, "true");
  } catch {
    // ignore storage failures
  }
}

/** First launch, over the sign-in page: "Welcome, set your language". The choice shows at once and is saved for Settings. */
export function InterfaceLanguagePrompt() {
  const [visible, setVisible] = useState(() => !getStoredInterfaceLanguage() && !hasSeenPrompt());
  const [detected] = useState(() => getResolvedInterfaceLanguage(null, navigator.language));

  if (!visible) return null;

  return (
    <LanguageDialog
      welcome
      value={detected}
      zIndex={100000}
      onPreview={(code) => void i18n.changeLanguage(code)}
      onSave={(code) => {
        void applyInterfaceLanguagePreference(code, { broadcast: true }).finally(() => {
          markPromptSeen();
          setVisible(false);
        });
      }}
    />
  );
}
