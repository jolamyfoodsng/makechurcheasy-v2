import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Clock, Coins, Plus } from "./icons/NativeIcons";
import {
  fetchCreditDetails,
  getTRANSCRIPTION_CREDITS_PER_MINUTE,
  onCreditChange,
} from "../services/credits";
import { getDashboardUrl, openExternalUrl } from "../services/subscriptionNavigation";
import { creditsToMinutes, formatAiTime } from "../utils/aiTime";

interface Usage {
  unlimited: boolean;
  credits: number;
  minutesLeft: number;
  minutesTotal: number;
}

/** Reads the credit balance once, and again whenever it changes. Quiet until it has real numbers. */
function useAiUsage(): Usage | null {
  const [usage, setUsage] = useState<Usage | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const [details, perMinute] = await Promise.all([
        fetchCreditDetails(),
        getTRANSCRIPTION_CREDITS_PER_MINUTE().catch(() => 1),
      ]);
      if (cancelled || !details) return;
      const unlimited = details.unlimited === true || details.isAdmin === true;
      const total = details.totalAvailable ?? details.planAllocation + details.adminGranted;
      setUsage({
        unlimited,
        credits: Math.max(0, details.credits),
        minutesLeft: creditsToMinutes(details.credits, perMinute),
        minutesTotal: creditsToMinutes(total, perMinute),
      });
    };
    void load();
    const unsubscribe = onCreditChange(() => void load());
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return usage;
}

/** The AI time and credits strip at the bottom of the Verse AI card on the dashboard. */
export default function DeckAiUsage() {
  const { t, i18n } = useTranslation();
  const usage = useAiUsage();
  if (!usage) return null;

  const share = usage.minutesTotal > 0 ? Math.min(1, usage.minutesLeft / usage.minutesTotal) : 0;

  return (
    <div className={`deck-usage${usage.unlimited ? " deck-usage--unlimited" : ""}`}>
      <Clock size={26} className="deck-usage__icon" aria-hidden="true" />
      <div className="deck-usage__time">
        <div className="deck-usage__row">
          <span className="deck-usage__label">{t("home.usage.timeRemaining")}</span>
          {usage.unlimited ? (
            <span className="deck-usage__value">{t("home.usage.unlimited")}</span>
          ) : (
            <span className="deck-usage__value">
              {formatAiTime(usage.minutesLeft)}
              {usage.minutesTotal > 0 && <span className="deck-usage__of"> {t("home.usage.ofTotal", { total: formatAiTime(usage.minutesTotal) })}</span>}
            </span>
          )}
        </div>
        {!usage.unlimited && usage.minutesTotal > 0 && (
          <div
            className="deck-usage__bar"
            role="progressbar"
            aria-label={t("home.usage.timeRemaining")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(share * 100)}
          >
            <div className="deck-usage__fill" style={{ width: `${Math.round(share * 100)}%` }} />
          </div>
        )}
      </div>

      <span className="deck-usage__divider" aria-hidden="true" />

      <Coins size={26} className="deck-usage__icon" aria-hidden="true" />
      <div className="deck-usage__credits">
        <span className="deck-usage__label">{t("home.usage.availableCredits")}</span>
        <span className="deck-usage__credit-value">
          {usage.unlimited ? t("home.usage.unlimited") : t("home.usage.creditAmount", { amount: usage.credits.toLocaleString(i18n.language) })}
        </span>
      </div>

      {!usage.unlimited && (
        <button
          type="button"
          className="deck-usage__add"
          onClick={() => void openExternalUrl(getDashboardUrl("/credits"))}
        >
          <Plus size={14} aria-hidden="true" />
          <span>{t("home.usage.addCredits")}</span>
        </button>
      )}
    </div>
  );
}
