import { calculateUserActivityMultiPeriod, calculateUserActivityScore } from "@/lib/userActivityScore";
import type { UserDetail } from "./types";

/** Props shared by every card and dialog that changes the user. */
export interface UserActionProps {
  user: UserDetail;
  /** Merge changed fields into the loaded user so the page updates at once. */
  onPatch: (patch: Partial<UserDetail>) => void;
  /** Reload the user from the API (after a change the server may have side effects for). */
  onChanged: () => void;
  /** Show a toast. */
  notify: (tone: "success" | "error" | "info", message: string) => void;
}

export function planBadgeClasses(plan: string): string {
  const colors: Record<string, string> = {
    free: "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)",
    basic: "bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/30",
    ambassador: "bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/30",
    growth: "bg-(--mce-admin-warning)/15 text-(--mce-admin-warning) border border-(--mce-admin-warning)/30",
  };
  return colors[plan] || colors.free;
}

export function statusBadgeClasses(active: boolean, expired?: boolean): string {
  if (active) return "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/30";
  if (expired) return "bg-(--mce-admin-danger)/15 text-(--mce-admin-danger) border border-(--mce-admin-danger)/30";
  return "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)";
}

/** Trial, temporary plan and subscription expiry facts the cards need. */
export function deriveUserState(user: UserDetail) {
  const trialExpiry =
    user.trial?.endsAt || user.trial?.expiresAt ? new Date((user.trial!.endsAt || user.trial!.expiresAt)!) : null;
  const trialExpired = !!trialExpiry && trialExpiry.getTime() <= Date.now();
  const isTrialActive = !!user.trial?.active && !trialExpired;
  const temporaryPlanExpiresAt = user.adminTemporaryPlan?.expiresAt ? new Date(user.adminTemporaryPlan.expiresAt) : null;
  const isTemporaryPlanActive =
    !!user.adminTemporaryPlan?.active && !!temporaryPlanExpiresAt && temporaryPlanExpiresAt.getTime() > Date.now();
  const subscriptionExpiresAt =
    user.subscriptionExpiresAt || user.adminManagedSubscription?.expiresAt || user.subscription?.currentPeriodEnd;
  const subscriptionExpiryDate = subscriptionExpiresAt ? new Date(subscriptionExpiresAt) : null;
  const isAdminManagedSubscriptionActive =
    !!user.adminManagedSubscription?.active && !!subscriptionExpiryDate && subscriptionExpiryDate.getTime() > Date.now();
  return {
    trialExpiry,
    trialExpired,
    isTrialActive,
    temporaryPlanExpiresAt,
    isTemporaryPlanActive,
    subscriptionExpiryDate,
    isAdminManagedSubscriptionActive,
  };
}

/** Prefer the server's engagement score (real use in each window); fall back to the old client estimate. */
export function getActivityScore(user: UserDetail) {
  return user.activityScore ?? calculateUserActivityScore(user);
}

export function getMultiPeriodActivity(user: UserDetail) {
  if (user.activityScore) {
    return { daily: user.activityScore.daily, weekly: user.activityScore.weekly, monthly: user.activityScore.monthly };
  }
  return calculateUserActivityMultiPeriod(user);
}
