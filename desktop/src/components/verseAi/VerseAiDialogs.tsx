/** VerseAiDialogs.tsx — every dialog of the Verse AI page, on the shared ModalDialog. */
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle, Check, Clock, Copy, Download, ExternalLink, HelpCircle, Lock, MicOff, ShieldAlert, StopCircle, WifiOff, Zap,
} from "../icons/NativeIcons";
import ModalDialog, { ModalChoices, type ModalAction, type ModalTone } from "../ModalDialog";
import { ADMIN_FEATURE_OFF_MESSAGES } from "../../services/desktopConfig";
import { getDashboardUrl, openDashboardSubscriptionPlans, openExternalUrl } from "../../services/subscriptionNavigation";
import { openSupportDialog } from "../../services/supportDialog";
import { openVmixDockWindow } from "../../services/vmixDockWindow";
import { getPreferredWorkspace } from "../../services/workspacePreference";

export interface AccessDenial {
  reason: string;
  requiredPlan?: string;
  message?: string;
  /** Set when a paid/trial fair-use cap (not the free allowance) was hit. */
  paidDailyLimitMinutes?: number;
}

export function StopDialog({ onCancel, onStop }: { onCancel: () => void; onStop: () => void }) {
  const { t } = useTranslation();
  return (
    <ModalDialog
      role="alertdialog"
      tone="danger"
      icon={<StopCircle size={26} />}
      title={t("verseAi.stopListeningTitle")}
      onClose={onCancel}
      actions={[
        { label: "Keep listening", variant: "ghost", autoFocus: true, onClick: onCancel },
        { label: t("verseAi.stopListening"), variant: "danger", onClick: onStop },
      ]}
    >
      <p>Your transcript will be saved. The verse on screen stays until you clear it.</p>
    </ModalDialog>
  );
}

export function DownloadDialog({ lineCount, busy, onCancel, onDownload }: {
  lineCount: number;
  busy: boolean;
  onCancel: () => void;
  onDownload: (format: "txt" | "srt") => void;
}) {
  const { t } = useTranslation();
  const [format, setFormat] = useState<"txt" | "srt">("txt");
  return (
    <ModalDialog
      icon={<Download size={26} />}
      title={t("verseAi.downloadTranscript")}
      onClose={busy ? undefined : onCancel}
      onSubmit={() => onDownload(format)}
      actions={[
        { label: t("verseAi.cancel"), variant: "ghost", disabled: busy, onClick: onCancel },
        { label: busy ? t("verseAi.generating") : t("verseAi.download"), variant: "primary", disabled: busy || lineCount === 0, onClick: () => onDownload(format) },
      ]}
      extra={(
        <ModalChoices
          label={t("verseAi.selectFormat")}
          value={format}
          onChange={(id) => setFormat(id === "srt" ? "srt" : "txt")}
          choices={[
            { id: "txt", title: "TXT", description: t("verseAi.plainTextTranscript") },
            { id: "srt", title: "SRT", description: t("verseAi.subtitlesWithTimestamps") },
          ]}
        />
      )}
    />
  );
}

type DenialView = { tone: ModalTone; icon: ReactNode; title: string; text: string; action?: Omit<ModalAction, "variant">; second?: ModalAction };

export function AccessDialog({ denial, freeAllowance, onClose, onRetry, onSignOut }: {
  denial: AccessDenial;
  freeAllowance: string;
  onClose: () => void;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const plans = (label: string) => ({ label, onClick: () => void openDashboardSubscriptionPlans() });
  const retry = { label: t("verseAi.retry"), onClick: onRetry };

  const view = ((): DenialView => {
    switch (denial.reason) {
      case "trial_expired":
        return { tone: "warning", icon: <Zap size={26} />, title: t("verseAi.freeTrialEnded"), text: `${t("verseAi.freeTrialEndedDesc")} ${t("common.upgradePlansStartToday", { amount: "3,500" })}`, action: plans(t("verseAi.chooseAPlan")) };
      case "subscription_expired":
        return { tone: "warning", icon: <Zap size={26} />, title: t("verseAi.subscriptionRequired"), text: `${t("verseAi.subscriptionRequiredDesc")} ${t("common.upgradePlansStartToday", { amount: "3,500" })}`, action: plans(t("verseAi.manageSubscription")) };
      case "feature_not_available":
        return {
          tone: "warning", icon: <Lock size={26} />, title: t("verseAi.verseAINotAvailable"),
          text: [
            t("verseAi.featureNotAvailableDesc"),
            denial.requiredPlan ? t("verseAi.upgradeToUnlock", { plan: denial.requiredPlan.charAt(0).toUpperCase() + denial.requiredPlan.slice(1) }) : "",
          ].join(" ").trim(),
          action: plans(t("verseAi.viewPlans")),
        };
      case "insufficient_credits":
        return {
          tone: "warning", icon: <Zap size={26} />, title: "You are out of credits",
          text: "Verse AI has stopped and your transcript was saved. Add credits to start again.",
          action: { label: "Add credits", onClick: () => void openExternalUrl(getDashboardUrl("/credits")) },
          second: { ...plans(t("verseAi.viewPlans")), variant: "ghost" },
        };
      case "daily_speech_limit":
        return denial.paidDailyLimitMinutes != null
          ? { tone: "warning", icon: <Clock size={26} />, title: "Daily limit reached", text: `You've used today's ${denial.paidDailyLimitMinutes} minutes of Verse AI. It will be available again tomorrow.` }
          : { tone: "warning", icon: <Clock size={26} />, title: "Daily free allowance used", text: `${freeAllowance} Your allowance will be available again tomorrow.`, action: plans(t("verseAi.viewPlans")) };
      case "feature_disabled":
        return { tone: "warning", icon: <Clock size={26} />, title: "Paused for maintenance", text: denial.message || ADMIN_FEATURE_OFF_MESSAGES.speechToScripture };
      case "device_revoked":
        return { tone: "danger", icon: <ShieldAlert size={26} />, title: t("verseAi.deviceRemoved"), text: t("verseAi.deviceRemovedDesc"), action: { label: t("verseAi.signOut"), onClick: onSignOut } };
      case "account_suspended":
        return { tone: "danger", icon: <Lock size={26} />, title: t("verseAi.accountRestricted"), text: t("verseAi.accountRestrictedDesc"), action: { label: t("verseAi.contactSupport"), onClick: () => { onClose(); openSupportDialog(); } } };
      case "device_not_found":
        return { tone: "danger", icon: <ShieldAlert size={26} />, title: t("verseAi.deviceNotFound"), text: t("verseAi.deviceNotFoundDesc"), action: retry };
      case "internet_verification_required":
        return { tone: "warning", icon: <WifiOff size={26} />, title: t("verseAi.connectionRequired"), text: t("verseAi.connectionRequiredDesc"), action: retry };
      default:
        return { tone: "warning", icon: <AlertTriangle size={26} />, title: t("verseAi.serverError"), text: denial.message || t("verseAi.serverErrorDesc"), action: retry };
    }
  })();

  return (
    <ModalDialog
      role="alertdialog"
      tone={view.tone}
      icon={view.icon}
      title={view.title}
      onClose={onClose}
      actions={[
        view.second ?? { label: t("verseAi.close"), variant: "ghost", onClick: onClose },
        ...(view.action ? [{ ...view.action, variant: "primary" as const, autoFocus: true }] : []),
      ]}
    >
      <p>{view.text}</p>
    </ModalDialog>
  );
}

export function isMicrophoneProblem(message: string | undefined): boolean {
  return /microphone|\bmic\b|input device|input config|enumerate devices|audio (stream|capture|input)|permission/i.test(message ?? "");
}

async function openMicrophoneSettings(): Promise<void> {
  const mac = /Mac/i.test(navigator.userAgent);
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(mac ? "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone" : "ms-settings:privacy-microphone");
  } catch (err) {
    console.warn("[Verse AI] Could not open the microphone settings:", err);
  }
}

export function StartProblemDialog({ message, onClose, onChooseMic, onRetry }: {
  message?: string;
  onClose: () => void;
  onChooseMic: () => void;
  onRetry: () => void;
}) {
  const mic = isMicrophoneProblem(message);
  return (
    <ModalDialog
      role="alertdialog"
      tone="danger"
      icon={mic ? <MicOff size={26} /> : <AlertTriangle size={26} />}
      title={mic ? "Verse AI can't hear your microphone" : "Verse AI couldn't start"}
      onClose={onClose}
      hint={message}
      actions={mic ? [
        { label: "Choose another mic", variant: "ghost", onClick: onChooseMic },
        { label: "Try again", variant: "primary", autoFocus: true, onClick: onRetry },
      ] : [
        { label: "Close", variant: "ghost", onClick: onClose },
        { label: "Try again", variant: "primary", autoFocus: true, onClick: onRetry },
      ]}
      extra={mic ? (
        <button type="button" className="app-btn vai-wide" onClick={() => void openMicrophoneSettings()}>
          Open microphone settings <ExternalLink size={14} />
        </button>
      ) : undefined}
    >
      <p>{mic
        ? "Check that it is plugged in and that MakeChurchEazy is allowed to use the microphone."
        : "Check your internet connection, then try again."}
      </p>
    </ModalDialog>
  );
}

export function OutputGuideDialog({ dockUrl, tutorialUrl, showNdi, copied, onCopy, onClose, onOpenVideo }: {
  dockUrl: string;
  tutorialUrl: string;
  /** NDI from this page works on Mac for now. */
  showNdi: boolean;
  copied: boolean;
  onCopy: () => void;
  onClose: () => void;
  onOpenVideo: () => void;
}) {
  const [app, setApp] = useState<"obs" | "vmix">(() => (getPreferredWorkspace() === "vmix" ? "vmix" : "obs"));
  const [problem, setProblem] = useState("");
  return (
    <ModalDialog
      width={560}
      icon={<HelpCircle size={26} />}
      title="Show verses on screen"
      onClose={onClose}
      actions={[{ label: "Done", variant: "primary", onClick: onClose }]}
      extra={(
        <div className="vai-guide">
          <div className="vao__seg" role="group" aria-label="Which app do you use?">
            <button type="button" aria-pressed={app === "obs"} onClick={() => setApp("obs")}>OBS</button>
            <button type="button" aria-pressed={app === "vmix"} onClick={() => setApp("vmix")}>vMix</button>
          </div>

          <section>
            <h3>From the Dock</h3>
            <p>Best for most churches. Heard verses appear in the Dock, and you click one to show it.</p>
            {app === "obs" ? (
              <ol>
                <li>In OBS, open <strong>Docks &gt; Custom Browser Docks</strong>.</li>
                <li>
                  Name it <strong>Live Scripture</strong> and paste this link:
                  <span className="vai-guide__link">
                    <code>{dockUrl}</code>
                    <button type="button" className="app-btn" onClick={onCopy}>{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}</button>
                  </span>
                </li>
                <li>Click <strong>Apply</strong>.</li>
              </ol>
            ) : (
              <ol>
                <li>
                  Open the Dock beside vMix.{" "}
                  <button type="button" className="app-btn" onClick={() => {
                    setProblem("");
                    openVmixDockWindow().catch((err) => setProblem(err instanceof Error ? err.message : String(err)));
                  }}>Open vMix Dock</button>
                  {problem && <span className="vai-note vai-note--error" role="alert">{problem}</span>}
                </li>
                <li>Follow the vMix setup steps in the Dock. You only do this once.</li>
                <li>In the Dock, open <strong>Verse AI</strong> in the Bible tab.</li>
              </ol>
            )}
            {app === "obs" && tutorialUrl && (
              <button type="button" className="app-btn" onClick={onOpenVideo}>Watch the video <ExternalLink size={14} /></button>
            )}
          </section>

          {showNdi && (
            <section>
              <h3>From this page, over NDI</h3>
              <p>Sends verses straight from here with their own theme.</p>
              <ol>
                <li>Install the free NDI Tools from ndi.video{app === "obs" ? ", and the DistroAV plugin in OBS" : ""}.</li>
                <li>On this page, open <strong>Setup</strong> and click <strong>Connect with NDI</strong>.</li>
                <li>In {app === "obs" ? "OBS, add an NDI source" : "vMix, add an NDI input"} and choose <strong>MakeChurchEazy – Verse AI</strong>.</li>
                <li>Pick a verse here and click <strong>Project</strong>.</li>
              </ol>
            </section>
          )}
        </div>
      )}
    />
  );
}
