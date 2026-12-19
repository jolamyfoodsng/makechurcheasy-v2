import { Crown, ExternalLink } from "./icons/NativeIcons";
import { useAuth } from "../contexts/AuthContext";
import { isInTrial } from "../services/licenseService";
import { openDashboardSubscriptionPlans } from "../services/subscriptionNavigation";

/**
 * Bottom-of-dashboard banner that shows for anyone with a running free trial,
 * pointing them at the plans so they can choose before the trial ends.
 */
export default function TrialPlanBanner() {
  const { user } = useAuth();
  if (!user || !isInTrial(user)) return null;

  return (
    <section className="trial-plan-banner" aria-label="Choose a plan">
      <Crown size={28} className="trial-plan-banner__icon" aria-hidden="true" />
      <div className="trial-plan-banner__copy">
        <h2 className="trial-plan-banner__title">Choose a plan for your church</h2>
        <p className="trial-plan-banner__text">See which features and limits change when your trial ends.</p>
      </div>
      <button
        type="button"
        className="trial-plan-banner__link"
        onClick={() => void openDashboardSubscriptionPlans({ source: "dashboard-trial-banner-compare" })}
      >
        Compare plans
      </button>
      <button
        type="button"
        className="trial-plan-banner__cta"
        onClick={() => void openDashboardSubscriptionPlans({ source: "dashboard-trial-banner-upgrade" })}
      >
        <span>Upgrade plan</span>
        <ExternalLink size={14} aria-hidden="true" />
      </button>
    </section>
  );
}
