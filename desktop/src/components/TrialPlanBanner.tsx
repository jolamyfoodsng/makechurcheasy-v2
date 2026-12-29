import { useTranslation } from "react-i18next";
import { Crown, ExternalLink } from "./icons/NativeIcons";
import { useAuth } from "../contexts/AuthContext";
import { isInTrial } from "../services/licenseService";
import { openDashboardSubscriptionPlans } from "../services/subscriptionNavigation";

/**
 * Bottom-of-dashboard banner that shows for anyone with a running free trial,
 * pointing them at the plans so they can choose before the trial ends.
 */
export default function TrialPlanBanner() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user || !isInTrial(user)) return null;

  return (
    <section className="trial-plan-banner" aria-label={t("home.trial.title")}>
      <Crown size={28} className="trial-plan-banner__icon" aria-hidden="true" />
      <div className="trial-plan-banner__copy">
        <h2 className="trial-plan-banner__title">{t("home.trial.title")}</h2>
        <p className="trial-plan-banner__text">{t("home.trial.text")}</p>
      </div>
      <button
        type="button"
        className="trial-plan-banner__link"
        onClick={() => void openDashboardSubscriptionPlans({ source: "dashboard-trial-banner-compare" })}
      >
        {t("home.trial.comparePlans")}
      </button>
      <button
        type="button"
        className="trial-plan-banner__cta"
        onClick={() => void openDashboardSubscriptionPlans({ source: "dashboard-trial-banner-upgrade" })}
      >
        <span>{t("sidebar.upgradePlan")}</span>
        <ExternalLink size={14} aria-hidden="true" />
      </button>
    </section>
  );
}
