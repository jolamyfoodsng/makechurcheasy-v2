import { useTranslation } from "react-i18next";
import { openDashboardSubscriptionPlans } from "../../services/subscriptionNavigation";
import "./DockFreePlanBadge.css";

interface DockFreePlanBadgeProps {
  /** "pill" is the small tag used inside a bar; "strip" is a full-width line of its own. */
  variant?: "pill" | "strip";
}

/** Tells someone on the Free plan which plan they are on, and opens the plans page to upgrade. */
export default function DockFreePlanBadge({ variant = "pill" }: DockFreePlanBadgeProps) {
  const { t } = useTranslation();
  const label = t("dock.freePlanBadge", "Free");
  const upgrade = t("dock.freePlanUpgrade", "Upgrade");

  if (variant === "strip") {
    return (
      <div className="dock-free-plan dock-free-plan--strip" role="status">
        <span className="dock-free-plan__tag">{label}</span>
        <span className="dock-free-plan__text">{t("dock.freePlanNotice", "You are on the Free plan")}</span>
        <button type="button" className="dock-free-plan__link" onClick={() => void openDashboardSubscriptionPlans()}>
          {upgrade}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      className="dock-free-plan dock-free-plan--pill"
      onClick={() => void openDashboardSubscriptionPlans()}
      title={t("dock.freePlanTitle", "You are on the Free plan. Click to see upgrade options.")}
      aria-label={t("dock.freePlanTitle", "You are on the Free plan. Click to see upgrade options.")}
    >
      <span className="dock-free-plan__tag">{label}</span>
      <span className="dock-free-plan__link-text">{upgrade}</span>
    </button>
  );
}
