import { uiLocale } from "../i18n/uiLocale";
import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { CheckCircle } from "./icons/NativeIcons";
import ModalDialog, { ModalFacts, ModalPanel } from "./ModalDialog";

const TRIAL_WELCOME_KEY = "mce_trial_welcome_shown";

interface TrialModalProps {
  trialDays: number;
  trialEndsAt: string;
  isExistingUser: boolean;
  onDismiss: () => void;
}

const TRIAL_FEATURES = () => [
  i18n.t("ui.translation"),
  i18n.t("ui.multiview"),
  i18n.t("ui.massSongImport"),
  i18n.t("ui.easyworshipImport"),
  i18n.t("ui.propresenterImport"),
  i18n.t("ui.premiumThemes"),
  "Verse AI",
  i18n.t("ui.unlimitedSongs"),
  i18n.t("ui.unlimitedMedia"),
];

export default function TrialModal({
  trialDays,
  trialEndsAt,
  isExistingUser,
  onDismiss,
}: TrialModalProps) {
  const { t: tr } = useTranslation();
  function handleDismiss() {
    localStorage.setItem(TRIAL_WELCOME_KEY, "true");
    onDismiss();
  }

  const endDate = new Date(trialEndsAt).toLocaleDateString(uiLocale(), {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <ModalDialog
      tone="success"
      icon={<CheckCircle size={26} />}
      eyebrow={tr("ui.dayGrowthTrial", { trialDays })}
      title={isExistingUser ? tr("ui.welcomeBack") : tr("ui.welcomeToMakechurcheazy")}
      onClose={handleDismiss}
      showClose={false}
      zIndex={9999}
      width={420}
      extra={
        <>
          <ModalPanel heading={isExistingUser ? tr("ui.yourTrialIncludes") : tr("ui.includedInYourTrial")} maxHeight={220}>
            <ul>
              {TRIAL_FEATURES().map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          </ModalPanel>
          <ModalFacts rows={[{ label: tr("ui.trialEnds"), value: endDate }]} />
        </>
      }
      actions={[
        {
          label: isExistingUser ? tr("ui.startExploring2") : tr("ui.getStarted"),
          variant: "primary",
          autoFocus: true,
          onClick: handleDismiss,
          title: tr("ui.start"),
        },
      ]}
    >
      {isExistingUser
        ? tr("ui.asAnEarlyAdopterOfMakechurcheazyWe", { trialDays })
        : tr("ui.welcomeToMakechurcheazyYouNowHaveFull", { trialDays })}
    </ModalDialog>
  );
}

/**
 * Check if the trial welcome modal has been shown before.
 * Uses localStorage to persist across page reloads.
 */
export function hasTrialWelcomeBeenShown(): boolean {
  return localStorage.getItem(TRIAL_WELCOME_KEY) === "true";
}

/**
 * Mark the trial welcome modal as shown.
 */
export function markTrialWelcomeAsShown(): void {
  localStorage.setItem(TRIAL_WELCOME_KEY, "true");
}
