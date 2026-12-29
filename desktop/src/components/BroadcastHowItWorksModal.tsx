/**
 * BroadcastHowItWorksModal.tsx — the Multi-Stream "How it works" guide.
 *
 * Built on the app's one dialog (ModalDialog) so it follows dark / light mode and the accent
 * colour like every other dialog: five numbered steps in a panel, one "Got it" button.
 */
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import ModalDialog, { ModalPanel } from "./ModalDialog";
import { Radio } from "./icons/NativeIcons";
import type { MultistreamPlanAllocation } from "../services/broadcastSettingsService";
import { getMultistreamPlanAllocation } from "../services/broadcastSettingsService";
import "./BroadcastHowItWorksModal.css";

function getPlanContinuationText(allocation: MultistreamPlanAllocation, t: TFunction): string {
  if (!allocation.allowed) return t("home.how.freeHint");
  const plan = allocation.label.replace(/\s*\(.*\)$/, "");
  return t("home.how.planHint", { plan, hours: allocation.hours });
}

const STEPS = ["profiles", "channels", "choose", "send", "live"] as const;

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
  const { t } = useTranslation();
  if (!open) return null;
  const allocation = passedAllocation || getMultistreamPlanAllocation("free");

  return (
    <ModalDialog
      tone="brand"
      icon={<Radio size={26} />}
      title={t("home.how.title")}
      width={520}
      zIndex={10000}
      onClose={onClose}
      hint={getPlanContinuationText(allocation, t)}
      extra={
        <ModalPanel>
          <ol className="broadcast-how-steps">
            {STEPS.map((step, index) => (
              <li key={step} className="broadcast-how-steps__item">
                <span className="broadcast-how-steps__number" aria-hidden="true">{index + 1}</span>
                <span className="broadcast-how-steps__copy">
                  <strong>{t(`home.how.${step}Title`)}</strong>
                  <span>{t(`home.how.${step}Text`)}</span>
                </span>
              </li>
            ))}
          </ol>
        </ModalPanel>
      }
      actions={[{ label: t("home.how.gotIt"), variant: "primary", autoFocus: true, onClick: onClose }]}
    >
      {t("home.how.intro")}
    </ModalDialog>
  );
}

export default BroadcastHowItWorksModal;
