/**
 * PlanLimitModal.tsx — "you reached your plan's limit" dialog.
 *
 * Used when a Free church tries to go past a plan limit (a 4th broadcast graphic,
 * a 3rd custom theme). It says what the limit is and sends the person to the
 * subscription plans page (makechurcheazy.com/subscription/plans) only when they
 * press the button. Built on the shared ModalDialog so it matches every other dialog.
 * (`UpgradeModal` opens the plans page straight away and shows nothing.)
 */
import { Check, Lock } from "./icons/NativeIcons";
import ModalDialog, { ModalPanel, ModalProgress } from "./ModalDialog";
import { useCountryPricing } from "../hooks/useCountryPricing";
import { openDashboardSubscriptionPlans } from "../services/subscriptionNavigation";
import "./PlanLimitModal.css";

/** What each paid plan adds, in a few plain lines (matches the pricing page). */
const PLAN_HIGHLIGHTS: Record<string, string[]> = {
  basic: ["Unlimited songs, lyrics and media", "All Bible versions", "Automatic OBS scenes and sources"],
  growth: ["Cloud sync across operators", "Mobile control app", "20 GB cloud storage"],
};

export interface PlanLimitModalProps {
  open: boolean;
  onClose: () => void;
  /** Short heading, e.g. "Broadcast graphics limit reached". */
  title: string;
  /** One or two sentences: what the plan includes and what the person can do. */
  message: string;
  /** Plan name for the button, e.g. "Basic". Defaults to a plain "See plans". */
  requiredPlan?: string;
  /** Why the plans page was opened (kept in the link for analytics). */
  reason?: string;
  /** What the plan gives for the thing that ran out, e.g. "15 broadcast graphics". Listed first. */
  benefit?: string;
  /** How much of the limit is used, e.g. 3 of 3. Shows a small meter above the plan details. */
  usage?: { used: number; limit: number; unit?: string };
}

export default function PlanLimitModal({ open, onClose, title, message, requiredPlan, reason, benefit, usage }: PlanLimitModalProps) {
  const planLabel = requiredPlan ? requiredPlan.charAt(0).toUpperCase() + requiredPlan.slice(1) : "";
  const { pricing, getFormattedPlanPrice } = useCountryPricing();
  const planKey = (requiredPlan || "").toLowerCase();
  const highlights = PLAN_HIGHLIGHTS[planKey] && [...(benefit ? [benefit] : []), ...PLAN_HIGHLIGHTS[planKey]];
  // Only show a price once the local price is known; never a placeholder.
  const price = pricing && (planKey === "basic" || planKey === "growth") ? getFormattedPlanPrice(planKey, "monthly") : "";
  const showPlan = Boolean(highlights && planLabel);

  return (
    <ModalDialog
      open={open}
      tone="warning"
      icon={<Lock size={24} />}
      title={title}
      onClose={onClose}
      zIndex={20000}
      width={usage || showPlan ? 480 : undefined}
      extra={
        usage || showPlan ? (
          <div className="plan-limit__extra">
            {usage ? (
              <ModalProgress
                label={usage.unit ? `${usage.unit} used` : "Used on your plan"}
                value={`${usage.used} of ${usage.limit}`}
                percent={usage.limit > 0 ? (usage.used / usage.limit) * 100 : 100}
              />
            ) : null}
            {showPlan ? (
              <ModalPanel heading={price ? `${planLabel} · ${price} / month` : planLabel}>
                <ul className="plan-limit__list">
                  {highlights!.map((line) => (
                    <li key={line}>
                      <Check size={14} />
                      {line}
                    </li>
                  ))}
                </ul>
              </ModalPanel>
            ) : null}
          </div>
        ) : undefined
      }
      actions={[
        { label: "Not now", variant: "ghost", onClick: onClose },
        {
          label: planLabel ? `Upgrade to ${planLabel}` : "See plans",
          variant: "primary",
          autoFocus: true,
          onClick: () => {
            void openDashboardSubscriptionPlans(reason ? { reason } : undefined);
            onClose();
          },
        },
      ]}
    >
      {message}
    </ModalDialog>
  );
}
