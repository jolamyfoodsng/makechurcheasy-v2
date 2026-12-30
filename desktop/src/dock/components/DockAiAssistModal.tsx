import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useRef, useState } from "react";
import { Wand2 } from "../../components/icons/NativeIcons";
import ModalDialog from "../../components/ModalDialog";
import { AI_ASSIST_CREDITS, AiAssistError, runAiAssist, type AiAssistTask } from "../../services/aiAssistService";

interface DockAiAssistModalProps {
  task: AiAssistTask;
  /** The song or note title. */
  title: string;
  /** The lyrics or note text to summarize. */
  text: string;
  onClose: () => void;
}

/**
 * Asks first (it costs Verse AI time), then shows the summary. Opening it costs nothing.
 */
export default function DockAiAssistModal({ task, title, text, onClose }: DockAiAssistModalProps) {
  const { t } = useTranslation();
  const [state, setState] = useState<"ask" | "busy" | "done" | "error">("ask");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [creditsLeft, setCreditsLeft] = useState<number | null>(null);
  const aliveRef = useRef(true);
  useEffect(() => () => { aliveRef.current = false; }, []);

  const isSong = task === "summarize-song";
  const tooShort = text.trim().length < 20;

  const run = useCallback(async () => {
    setState("busy");
    setError("");
    try {
      const result = await runAiAssist(task, title, text);
      if (!aliveRef.current) return;
      setAnswer(result.answer);
      setCreditsLeft(result.creditsLeft);
      setState("done");
    } catch (err) {
      if (!aliveRef.current) return;
      setError(err instanceof AiAssistError ? err.message : t("dock.ui.somethingWentWrongNothingWasCharged", "Something went wrong. Nothing was charged."));
      setState("error");
    }
  }, [task, title, text, t]);

  if (state === "done") {
    return (
      <ModalDialog
        tone="brand"
        icon={<Wand2 size={26} />}
        eyebrow={t("dock.ui.aiSummary", "AI summary")}
        title={title || (isSong ? t("dock.ui.yourSong", "Your song") : t("dock.ui.yourNote", "Your note"))}
        width={480}
        extra={<div className="dock-ai-assist__answer">{answer}</div>}
        hint={creditsLeft === null ? t("dock.ui.usedVerseAiCredits", "Verse AI credits used: {{used}}.", { used: AI_ASSIST_CREDITS }) : t("dock.ui.usedVerseAiCreditsLeft", "Verse AI credits used: {{used}}. Left: {{creditsLeft}}.", { used: AI_ASSIST_CREDITS, creditsLeft })}
        actions={[
          { label: t("dock.ui.copy", "Copy"), variant: "ghost", onClick: () => { void navigator.clipboard?.writeText(answer).catch(() => undefined); } },
          { label: t("dock.ui.done", "Done"), variant: "primary", autoFocus: true, onClick: onClose },
        ]}
        onClose={onClose}
        zIndex={10002}
      />
    );
  }

  return (
    <ModalDialog
      tone={state === "error" ? "warning" : "brand"}
      icon={<Wand2 size={26} />}
      iconBusy={state === "busy"}
      eyebrow="AI"
      title={state === "busy" ? (isSong ? t("dock.ui.readingYourSong", "Reading your song…") : t("dock.ui.readingYourNote", "Reading your note…")) : (isSong ? t("dock.ui.summarizeThisSong", "Summarize this song?") : t("dock.ui.summarizeThisNote", "Summarize this note?"))}
      actions={
        state === "busy"
          ? [{ label: t("dock.ui.working", "Working…"), variant: "primary", disabled: true, onClick: () => undefined }]
          : [
              { label: t("dock.ui.cancel", "Cancel"), variant: "ghost", onClick: onClose },
              {
                label: state === "error" ? t("dock.ui.tryAgain", "Try again") : t("dock.ui.summarize", "Summarize"),
                variant: "primary",
                autoFocus: true,
                disabled: tooShort,
                onClick: () => void run(),
              },
            ]
      }
      hint={t("dock.ui.usesVerseAiCredits", "Verse AI credits this will use: {{used}} (the same time as Verse AI listening).", { used: AI_ASSIST_CREDITS })}
      onClose={state === "busy" ? undefined : onClose}
      closeOnBackdrop={state !== "busy"}
      zIndex={10002}
    >
      <p>
        {state === "error"
          ? error
          : tooShort
            ? (isSong ? t("dock.ui.songTooShortToSummarize", "This song is too short to summarize.") : t("dock.ui.noteTooShortToSummarize", "This note is too short to summarize."))
            : title
              ? t("dock.ui.getSummaryOf", "Get a short summary of \"{{title}}\", its key points and Bible references.", { title })
              : t("dock.ui.getSummary", "Get a short summary, its key points and Bible references.")}
      </p>
    </ModalDialog>
  );
}
