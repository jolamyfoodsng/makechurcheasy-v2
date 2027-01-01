/**
 * premiumActionGuard.ts — Centralized premium action validation.
 *
 * Every premium action in the desktop app MUST call checkPremiumAccess()
 * before executing. The backend is the single source of truth.
 *
 * On network failure, falls back to the cached license from licenseGuard
 * within the offline verification window.
 */

import i18n from "../i18n";
import { getDeviceId, getDeviceSecret } from "./authService";
import { getEffectiveLicensePlan, getLicensePayload, isUnlocked } from "./licenseGuard";
import { checkEntitlementSync } from "./entitlementClient";
import { normalizePlanId } from "../lib/subscriptionSourceOfTruth";

const API_BASE =
  import.meta.env.VITE_AUTH_API_URL ||
  "https://api.makechurcheazy.com";

const APP_VERSION: string =
  typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.0.0";

// ── Types ──────────────────────────────────────────────────────────────────

export type PremiumFeature =
  | "translation"
  | "transcriptExport"
  | "translationExport"
  | "speechToScripture"
  | "aiSummary"
  | "sermonNotes";

export interface AccessCheckResult {
  allowed: boolean;
  reason?:
  | "feature_not_available"
  | "insufficient_credits"
  | "daily_speech_limit"
  | "subscription_expired"
  | "trial_expired"
  | "account_suspended"
  | "device_revoked"
  | "maintenance"
  | "internet_required"
  | "server_error"
  | "device_not_found";
  credits?: number;
  plan?: string;
  requiredPlan?: string;
  requiredCredits?: number;
  trialActive?: boolean;
  trialEndsAt?: string | null;
  isAdmin?: boolean;
  unlimited?: boolean;
}

export interface AccessDeniedMessage {
  title: string;
  description: string;
  action: "upgrade" | "reconnect" | "contact";
}

// ── Core check ─────────────────────────────────────────────────────────────

/**
 * Verify with the backend that the user is allowed to perform a premium
 * action. MUST be called before every premium operation.
 *
 * On network failure, falls back to the locally cached license state.
 * If the offline window has also expired, returns denied.
 */
export async function checkPremiumAccess(
  feature: PremiumFeature,
  options?: { requiredCredits?: number },
): Promise<AccessCheckResult> {
  const deviceId = getDeviceId();
  if (!deviceId) {
    return { allowed: false, reason: "device_not_found" };
  }

  try {
    const res = await fetch(
      `${API_BASE}/api/device/check-access?deviceId=${encodeURIComponent(deviceId)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-App-Version": APP_VERSION,
          "X-Device-Secret": getDeviceSecret() || "",
        },
        body: JSON.stringify({
          feature,
          requiredCredits: options?.requiredCredits,
        }),
      },
    );

    if (!res.ok) {
      // Server returned an error — treat as denied but not expired
      const data = await res.json().catch(() => ({}));
      return {
        allowed: false,
        reason: data.reason || "server_error",
      };
    }

    return (await res.json()) as AccessCheckResult;
  } catch (err) {
    // Network failure — fall back to cached license
    console.warn(
      `[premiumActionGuard] Network error checking ${feature}:`,
      err,
    );
    return fallbackToCachedLicense(feature);
  }
}

/**
 * When the backend is unreachable, check if the locally cached license
 * is still within the offline verification window. If so, allow the
 * action. If not, deny with internet_required.
 */
function fallbackToCachedLicense(feature: PremiumFeature): AccessCheckResult {
  // If the app-level license guard still considers us unlocked,
  // the cached license is within the offline grace period.
  if (isUnlocked()) {
    const payload = getLicensePayload();
    // Offline: the plan turns Free when it ended or the computer is 21+ days without a sync.
    const plan = normalizePlanId(getEffectiveLicensePlan());
    const mappedFeature = mapPremiumFeature(feature);
    const entitlement = checkEntitlementSync(mappedFeature, plan);

    if (!entitlement.allowed) {
      return {
        allowed: false,
        reason: "feature_not_available",
        plan,
        requiredPlan: entitlement.requiredPlan,
      };
    }

    return {
      allowed: true,
      plan,
      trialActive: payload?.trialActive || undefined,
      trialEndsAt: payload?.trialEndsAt || undefined,
    };
  }

  // License guard says we're locked — determine the specific reason
  const payload = getLicensePayload();
  const lockReason = payload?.lockReason;

  if (lockReason === "maintenance") {
    return { allowed: false, reason: "maintenance" };
  }
  if (lockReason === "account_suspended") {
    return { allowed: false, reason: "account_suspended" };
  }
  if (lockReason === "license_revoked" || lockReason === "device_removed") {
    return { allowed: false, reason: "device_revoked" };
  }

  return { allowed: false, reason: "internet_required" };
}

function mapPremiumFeature(feature: PremiumFeature) {
  switch (feature) {
    case "transcriptExport":
    case "translationExport":
      return "sermonExport" as const;
    case "aiSummary":
    case "sermonNotes":
      return "aiFeatures" as const;
    default:
      return feature;
  }
}

// ── UI message helper ──────────────────────────────────────────────────────

/**
 * Map a denial reason to a user-friendly message for the AccessDeniedDialog.
 */
export function getPremiumAccessDeniedMessage(
  reason: string,
): AccessDeniedMessage {
  switch (reason) {
    case "subscription_expired":
      return {
        title: i18n.t("ui.subscriptionRequired"),
        description:
          i18n.t("ui.yourSubscriptionHasExpiredRenewYourPlan"),
        action: "upgrade",
      };
    case "trial_expired":
      return {
        title: i18n.t("ui.freeTrialEnded"),
        description:
          i18n.t("ui.yourFreeTrialHasEndedUpgradeTo"),
        action: "upgrade",
      };
    case "feature_not_available":
      return {
        title: i18n.t("ui.upgradeRequired"),
        description:
          i18n.t("ui.thisFeatureRequiresAHigherPlanUpgrade"),
        action: "upgrade",
      };
    case "insufficient_credits":
      return {
        title: i18n.t("ui.notEnoughCredits"),
        description:
          i18n.t("ui.youDonTHaveEnoughCreditsFor"),
        action: "upgrade",
      };
    case "account_suspended":
      return {
        title: i18n.t("ui.accountSuspended"),
        description:
          i18n.t("ui.yourAccountHasBeenSuspendedPleaseContact"),
        action: "contact",
      };
    case "device_revoked":
      return {
        title: i18n.t("ui.deviceRemoved"),
        description:
          i18n.t("ui.thisDeviceHasBeenRemovedFromYour"),
        action: "contact",
      };
    case "maintenance":
      return {
        title: i18n.t("ui.systemMaintenance"),
        description:
          getLicensePayload()?.maintenanceMessage?.trim() ||
          i18n.t("ui.thePlatformIsCurrentlyUnderMaintenancePlease"),
        action: "reconnect",
      };
    case "internet_required":
    case "device_not_found":
    case "server_error":
      return {
        title: i18n.t("ui.connectionRequired"),
        description:
          i18n.t("ui.anInternetConnectionIsNeededToVerify"),
        action: "reconnect",
      };
    default:
      return {
        title: i18n.t("ui.accessDenied"),
        description: i18n.t("ui.youDonTHavePermissionToPerform"),
        action: "upgrade",
      };
  }
}
