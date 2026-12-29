/**
 * BroadcastHowItWorksModal.tsx — the Multi-Stream "How it works" guide.
 *
 * Built on the app's one dialog (ModalDialog) so it follows dark / light mode and the accent
 * colour like every other dialog: five numbered steps in a panel, one "Got it" button.
 */
import ModalDialog, { ModalPanel } from "./ModalDialog";
import { Radio } from "./icons/NativeIcons";
import type { MultistreamPlanAllocation } from "../services/broadcastSettingsService";
import { getMultistreamPlanAllocation } from "../services/broadcastSettingsService";
import "./BroadcastHowItWorksModal.css";

function getPlanContinuationText(allocation: MultistreamPlanAllocation): string {
  if (!allocation.allowed) {
    return "The Free Plan includes 1 channel. Upgrade to stream to several platforms at once.";
  }
  const planName = allocation.label.replace(/\s*\(.*\)$/, "");
  return `Your ${planName} includes ${allocation.hours} hours of multi-streaming a month.`;
}

const STEPS: Array<{ title: string; text: string }> = [
  { title: "Create profiles", text: "Make one for each account: Church Account, Pastor Account, Pastor’s Wife Account." },
  { title: "Add channels", text: "Save YouTube and Facebook streaming details to each profile once." },
  { title: "Choose a profile", text: "Choose which setup you want to use for the current service." },
  { title: "Send to OBS", text: "MakeChurchEazy puts that profile's streaming details into OBS for you." },
  { title: "Go live", text: "Start streaming in OBS. It goes to every channel you turned on. OBS sends one stream, so there is no extra load on your church PC." },
];

export interface BroadcastHowItWorksModalProps {
  open: boolean;
  onClose: () => void;
  allocation?: MultistreamPlanAllocation;
  onOpenUpgrade?: () => void;
}

export function BroadcastHowItWorksModal({
  open,
  onClose,
  allocation: passedAllocation,
}: BroadcastHowItWorksModalProps) {
  if (!open) return null;
  const allocation = passedAllocation || getMultistreamPlanAllocation("free");

  return (
    <ModalDialog
      tone="brand"
      icon={<Radio size={26} />}
      title="How Multi-Stream works"
      width={520}
      zIndex={10000}
      onClose={onClose}
      hint={getPlanContinuationText(allocation)}
      extra={
        <ModalPanel>
          <ol className="broadcast-how-steps">
            {STEPS.map((step, index) => (
              <li key={step.title} className="broadcast-how-steps__item">
                <span className="broadcast-how-steps__number" aria-hidden="true">{index + 1}</span>
                <span className="broadcast-how-steps__copy">
                  <strong>{step.title}</strong>
                  <span>{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </ModalPanel>
      }
      actions={[{ label: "Got it", variant: "primary", autoFocus: true, onClick: onClose }]}
    >
      Set up once, then switch without copying stream keys. Multi-Stream works with OBS; it does not control vMix.
    </ModalDialog>
  );
}

export default BroadcastHowItWorksModal;
