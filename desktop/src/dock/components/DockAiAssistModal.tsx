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
  const [state, setState] = useState<"ask" | "busy" | "done" | "error">("ask");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [creditsLeft, setCreditsLeft] = useState<number | null>(null);
  const aliveRef = useRef(true);
  useEffect(() => () => { aliveRef.current = false; }, []);

  const noun = task === "summarize-song" ? "song" : "note";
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
      setError(err instanceof AiAssistError ? err.message : "Something went wrong. Nothing was charged.");
      setState("error");
    }
  }, [task, title, text]);

  const creditWord = AI_ASSIST_CREDITS === 1 ? "credit" : "credits";

  if (state === "done") {
    return (
      <ModalDialog
        tone="brand"
        icon={<Wand2 size={26} />}
        eyebrow="AI summary"
        title={title || `Your ${noun}`}
        width={480}
        extra={<div className="dock-ai-assist__answer">{answer}</div>}
        hint={creditsLeft === null ? `Used ${AI_ASSIST_CREDITS} Verse AI ${creditWord}.` : `Used ${AI_ASSIST_CREDITS} Verse AI ${creditWord}. ${creditsLeft} left.`}
        actions={[
          { label: "Copy", variant: "ghost", onClick: () => { void navigator.clipboard?.writeText(answer).catch(() => undefined); } },
          { label: "Done", variant: "primary", autoFocus: true, onClick: onClose },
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
      title={state === "busy" ? "Reading your " + noun + "…" : `Summarize this ${noun}?`}
      actions={
        state === "busy"
          ? [{ label: "Working…", variant: "primary", disabled: true, onClick: () => undefined }]
          : [
              { label: "Cancel", variant: "ghost", onClick: onClose },
              {
                label: state === "error" ? "Try again" : "Summarize",
                variant: "primary",
                autoFocus: true,
                disabled: tooShort,
                onClick: () => void run(),
              },
            ]
      }
      hint={`Uses ${AI_ASSIST_CREDITS} Verse AI ${creditWord} (the same time as Verse AI listening).`}
      onClose={state === "busy" ? undefined : onClose}
      closeOnBackdrop={state !== "busy"}
      zIndex={10002}
    >
      <p>
        {state === "error"
          ? error
          : tooShort
            ? `This ${noun} is too short to summarize.`
            : `Get a short summary of "${title || `this ${noun}`}", its key points and Bible references.`}
      </p>
    </ModalDialog>
  );
}
