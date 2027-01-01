"use client";

import { dateLocale } from "@/i18n/translate";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, ArrowRight, X } from "lucide-react";
import { useSubscription } from "@/lib/useSubscription";
import { expiryMessage, getPlanExpiryWarning, type PlanExpiryWarning } from "@/lib/planExpiryWarning";

const DISMISS_KEY = "mce.planExpiryWarning.dismissed";
const PLAN_NAMES: Record<string, string> = { basic: "Basic", growth: "Growth", pro: "Pro" };

/** The bar itself. Short and yellow; the two last stages (3 days and 1 day) are stronger and cannot be dismissed. */
export function PlanExpiryBannerView({
  planName,
  warning,
  onDismiss,
}: {
  planName: string;
  warning: Pick<PlanExpiryWarning, "daysLeft" | "endsToday" | "stage" | "expiresAt">;
  onDismiss?: () => void;
}) {
  const say = useTranslations();
  const urgent = warning.stage <= 3;
  const dateLabel = warning.expiresAt.toLocaleDateString(dateLocale(), { month: "short", day: "numeric" });
  return (
    <div
      role="status"
      className={`flex shrink-0 items-center gap-3 border-b px-4 py-2 text-sm text-amber-950 ${
        urgent ? "border-amber-400 bg-amber-200" : "border-amber-300 bg-amber-100"
      }`}
    >
      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
      <p className="min-w-0 flex-1 truncate">
        <span className="font-semibold">{expiryMessage(say, planName, warning, dateLabel)}</span>
        <span className="hidden sm:inline"> {say("ui.renewToKeepYourFeatures")}</span>
      </p>
      <Link
        href="/subscription/plans"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-amber-800 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-amber-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900"
      >
        {say("ui.renewNow")}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={say("ui.hideThisReminder")}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-amber-900 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-amber-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Automatic payment reminder for a paid plan: shows from 14 days before it ends, and again at 7, 3 and 1 day.
 * Not shown for free plans, trials, ambassadors, admin-granted access, or plans that renew by themselves.
 */
export function PlanExpiryBanner() {
  const pathname = usePathname();
  const { plan, subscription, mongoUser, isOnTrial, isFreePlan, isAmbassador, loading } = useSubscription();
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    try {
      setDismissedKey(localStorage.getItem(DISMISS_KEY));
    } catch {
      /* storage blocked: the reminder simply cannot be hidden */
    }
  }, []);

  if (loading || isFreePlan || isOnTrial || isAmbassador) return null;
  // The plans page is where they renew, so the reminder would only repeat itself there.
  if (pathname?.startsWith("/subscription/plans")) return null;

  const user = mongoUser as unknown as {
    role?: string;
    subscriptionExpiresAt?: string | null;
    adminTemporaryPlan?: { active?: boolean } | null;
    adminManagedSubscription?: { active?: boolean } | null;
  } | null;
  if (user?.role === "admin" || user?.adminTemporaryPlan?.active || user?.adminManagedSubscription?.active) return null;
  // A saved card with auto-renew on will renew by itself, so there is nothing to warn about.
  if (subscription?.autoRenew && subscription?.hasSavedCard) return null;

  const warning = getPlanExpiryWarning(user?.subscriptionExpiresAt || subscription?.currentPeriodEnd);
  if (!warning) return null;

  const key = `${warning.expiresAt.toISOString()}:${warning.stage}`;
  const canDismiss = warning.stage >= 7;
  if (canDismiss && dismissedKey === key) return null;

  return (
    <PlanExpiryBannerView
      planName={PLAN_NAMES[plan] || "paid"}
      warning={warning}
      onDismiss={
        canDismiss
          ? () => {
              setDismissedKey(key);
              try {
                localStorage.setItem(DISMISS_KEY, key);
              } catch {
                /* ignore */
              }
            }
          : undefined
      }
    />
  );
}
