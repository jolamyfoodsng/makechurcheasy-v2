/**
 * VoiceAiInactivityModal — the "Are you still using Verse AI?" prompt, shown on
 * every page of the app.
 * Yes keeps listening; No, or letting the countdown run out, stops it.
 */
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Clock } from "./icons/NativeIcons";
import ModalDialog from "./ModalDialog";

type Prompt = { active: boolean; remainingSeconds: number; intervalMinutes: number } | null;

export function VoiceAiInactivityModal() {
  const { t: tr } = useTranslation();
  const [prompt, setPrompt] = useState<Prompt>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => setPrompt((event as CustomEvent<Prompt>).detail ?? null);
    window.addEventListener("mce:voice-ai-inactivity", onPrompt);
    return () => window.removeEventListener("mce:voice-ai-inactivity", onPrompt);
  }, []);

  if (!prompt?.active) return null;

  const keepListening = async () => {
    setPrompt(null);
    const { lmDockService } = await import("../services/lmDockService");
    lmDockService.confirmStillUsing();
  };
  const stop = async () => {
    setPrompt(null);
    const { lmDockService } = await import("../services/lmDockService");
    lmDockService.stopDueToInactivity();
  };

  return (
    <ModalDialog
      role="alertdialog"
      tone="warning"
      icon={<Clock size={26} />}
      title={tr("ui.areYouStillUsingVerseAi")}
      zIndex={10000}
      actions={[
        { label: tr("ui.noStop"), variant: "ghost", onClick: () => void stop() },
        { label: tr("ui.yesKeepListening"), variant: "primary", autoFocus: true, onClick: () => void keepListening() },
      ]}
    >
      <p>
        {tr("ui.noSpeechDetectedFor")} {prompt.intervalMinutes} {tr("ui.minutesVerseAiWillStopIn")}{" "}
        <strong>{prompt.remainingSeconds}s</strong> {tr("ui.unlessYouKeepItOn")}
      </p>
    </ModalDialog>
  );
}
