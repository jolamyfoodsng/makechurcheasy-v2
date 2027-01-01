/**
 * OfflineSyncPrompt — asks a church to bring this computer online.
 *
 * Churches often keep the streaming laptop offline. The app keeps working, but
 * every 14 days it needs one sync with makechurcheazy.com to confirm the plan:
 *   - 14+ days: this pop-up asks them to connect (can be put off for a day).
 *   - 21+ days: paid features are paused (the app runs as Free) until it syncs.
 *   - A paid plan whose end date passed while offline shows the same pop-up.
 * The pop-up closes by itself once a sync succeeds.
 */
import { uiLocale } from "../i18n/uiLocale";
import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { WifiOff, CalendarX, LogIn } from "./icons/NativeIcons";
import { useAuth } from "@/contexts/AuthContext";
import ModalDialog from "./ModalDialog";
import { retryVerification, useLicenseGuardState } from "@/services/licenseGuard";
import { isSyncPromptSnoozed, snoozeSyncPrompt } from "@/services/offlineEntitlement";
import { openDashboardSubscriptionPlans } from "@/services/subscriptionNavigation";

const ENDED_DISMISS_KEY = "mce-entitlement-ended-dismissed";

function readDismissedEnd(): number {
  try {
    return Number(localStorage.getItem(ENDED_DISMISS_KEY)) || 0;
  } catch {
    return 0;
  }
}

export default function OfflineSyncPrompt() {
  const { t: tr } = useTranslation();
  const { unlocked, verifying, daysOffline, offlineWarning, paidPausedOffline, entitlementEnded, entitledUntilMs, offlineDaysRemaining, signInRequired } =
    useLicenseGuardState();
  const { logout } = useAuth();
  const [snoozed, setSnoozed] = useState(isSyncPromptSnoozed);
  const [dismissedEnd, setDismissedEnd] = useState(readDismissedEnd);
  const [result, setResult] = useState<"" | "failed">("");

  // A new day can end the snooze while the app stays open.
  useEffect(() => {
    const id = window.setInterval(() => setSnoozed(isSyncPromptSnoozed()), 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!offlineWarning) setResult("");
  }, [offlineWarning]);

  if (!unlocked) return null;

  const syncNow = async () => {
    setResult("");
    const ok = await retryVerification();
    if (!ok) setResult("failed");
  };

  const failedHint = result === "failed" && !signInRequired
    ? i18n.t("ui.stillCanTReachMakechurcheazyComCheck")
    : undefined;

  // 0) Online, but the server keeps refusing this computer's sign-in.
  if (offlineWarning && signInRequired && !snoozed) {
    return (
      <ModalDialog
        tone="warning"
        icon={<LogIn size={26} />}
        title={tr("ui.signInAgainToSync")}
        onClose={() => { snoozeSyncPrompt(24); setSnoozed(true); }}
        actions={[
          { label: tr("ui.remindMeTomorrow"), variant: "ghost", onClick: () => { snoozeSyncPrompt(24); setSnoozed(true); } },
          { label: verifying ? tr("ui.syncing") : tr("ui.tryAgain"), variant: "ghost", disabled: verifying, onClick: () => void syncNow() },
          { label: tr("ui.signInAgain"), variant: "primary", onClick: () => void logout() },
        ]}
      >
        {`${tr("ui.computerNotRecognisedDays", { daysOffline })} ${paidPausedOffline ? tr("ui.paidPausedUntilThen") : tr("ui.daysUntilPaidPause", { daysLeft: offlineDaysRemaining })}`}
      </ModalDialog>
    );
  }

  // 1) Offline 14+ days (21+ = paid features paused).
  if (offlineWarning && !snoozed) {
    return (
      <ModalDialog
        tone="warning"
        icon={<WifiOff size={26} />}
        title={paidPausedOffline ? tr("ui.paidFeaturesArePaused") : tr("ui.timeToSyncMakechurcheazy")}
        hint={failedHint}
        onClose={() => { snoozeSyncPrompt(24); setSnoozed(true); }}
        actions={[
          { label: tr("ui.remindMeTomorrow"), variant: "ghost", onClick: () => { snoozeSyncPrompt(24); setSnoozed(true); } },
          { label: verifying ? tr("ui.syncing") : tr("ui.syncNow"), variant: "primary", disabled: verifying, onClick: () => void syncNow() },
        ]}
      >
        {paidPausedOffline
          ? tr("ui.thisComputerHasnTBeenOnlineFor", { daysOffline })
          : `${tr("ui.offlineNeedsSync", { daysOffline })} ${tr("ui.daysUntilPaidPause", { daysLeft: offlineDaysRemaining })}`}
      </ModalDialog>
    );
  }

  // 2) The paid period ended (noticed offline, against this computer's trusted clock).
  if (entitlementEnded && entitledUntilMs && dismissedEnd !== entitledUntilMs) {
    const endDate = new Date(entitledUntilMs).toLocaleDateString(uiLocale(), { day: "numeric", month: "long", year: "numeric" });
    const dismiss = () => {
      try { localStorage.setItem(ENDED_DISMISS_KEY, String(entitledUntilMs)); } catch { /* ignore */ }
      setDismissedEnd(entitledUntilMs);
    };
    return (
      <ModalDialog
        tone="warning"
        icon={<CalendarX size={26} />}
        title={tr("ui.yourPlanHasEnded")}
        hint={failedHint}
        onClose={dismiss}
        actions={[
          { label: tr("ui.notNow"), variant: "ghost", onClick: dismiss },
          { label: tr("ui.renew"), variant: "ghost", onClick: () => void openDashboardSubscriptionPlans({ reason: "plan_ended_offline" }) },
          { label: verifying ? tr("ui.syncing") : tr("ui.syncNow"), variant: "primary", disabled: verifying, onClick: () => void syncNow() },
        ]}
      >
        {tr("ui.yourPaidPlanRanUntilSoThe", { endDate })}
      </ModalDialog>
    );
  }

  return null;
}
