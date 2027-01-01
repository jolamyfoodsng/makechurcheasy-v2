import i18n from "../i18n";
/**
 * dockEntitlement.ts — Entitlement guard for OBS Browser Dock tabs
 *
 * Every action that depends on plan limits should call `requireEntitlement()`
 * before proceeding. It reads the plan tier and entitlements from the overlay
 * server's /api/auth/status (which includes the full session with limits).
 * Falls back to hardcoded FALLBACK_LIMITS when the overlay server hasn't been
 * seeded yet.
 *
 * The plan tier and entitlements are bridged from the desktop app via
 * the overlay server's auth session.
 */

import { knownText } from "../i18n/knownText";
import { englishOf } from "../i18n/englishOf";
import { uiText } from "../i18n/uiText";
import {
  checkEntitlementSync,
  type EntitlementResult,
  type FeatureKey,
} from "../services/entitlementClient";
import {
  DEFAULT_PLAN_CONFIG,
  FEATURE_LABELS,
  deriveFeatureRequiredPlan,
} from "../services/planConfigTypes";
import { getUserScopedKey } from "../services/userScopedStorage";
import {
  getEffectivePlan as resolveCanonicalPlan,
  isActiveTrial,
  normalizePlanId,
} from "../lib/subscriptionSourceOfTruth";
import { getStoredLocalDevPlanOverride } from "../services/localDevPlanOverride";
import { openDashboardSubscriptionPlans } from "../services/subscriptionNavigation";

const PLAN_KEY = "ocs-dock-plan";
const ENTITLEMENTS_KEY = "ocs-dock-entitlements";
export const TRIAL_ACTIVE_KEY = "ocs-dock-trial-active";

/** Module-level callback set by DockPage to show the upgrade modal. */
let _showUpgrade: ((message: string) => void) | null = null;

/** Cached entitlements from the overlay server (server-provided limits). */
let _serverEntitlements: Record<string, number | boolean> | null = null;

/**
 * Register the upgrade modal trigger. Called once by DockPage on mount.
 */
export function registerUpgradeModal(trigger: (message: string) => void): void {
  _showUpgrade = trigger;
}

/**
 * Read whether the dock session is currently in an active trial period.
 */
export function isDockTrialActive(): boolean {
  try {
    const localDevOverride = getStoredLocalDevPlanOverride();
    if (localDevOverride) return false;
    return localStorage.getItem(getUserScopedKey(TRIAL_ACTIVE_KEY)) === "true";
  } catch {
    return false;
  }
}

/**
 * Check whether the dock user is on a Free plan and NOT on an active free trial.
 */
export function isDockFreePlan(): boolean {
  return getDockPlan() === "free" && !isDockTrialActive();
}

/**
 * Read the plan tier bridged from the main app.
 */
export function getDockPlan(): string {
  try {
    const localDevOverride = getStoredLocalDevPlanOverride();
    if (localDevOverride) return localDevOverride;
    return normalizePlanId(localStorage.getItem(getUserScopedKey(PLAN_KEY)) || "free");
  } catch {
    return "free";
  }
}

/**
 * Has the desktop app confirmed that the signed-in church is on Free, with no trial running?
 *
 * `isDockFreePlan()` also says "free" when no plan is known (signed out, still starting, storage
 * cleared). That is right for limits, but not for removing things from OBS, which cannot be undone.
 * Any missing or unclear answer here means no.
 */
export async function isDockFreePlanConfirmed(): Promise<boolean> {
  if (!isDockFreePlan()) return false;
  try {
    const res = await fetch("/api/auth/status", { cache: "no-store" });
    if (!res.ok) return false;
    const data = await res.json();
    const user = data?.user;
    if (data?.authenticated !== true || !user?.id) return false;
    // Compared as written: normalizePlanId turns a missing or unknown plan into "free".
    const reportedPlan = String(user.effectivePlan || user.plan || "").trim().toLowerCase();
    return reportedPlan === "free" && resolveCanonicalPlan(user) === "free" && !isActiveTrial(user);
  } catch {
    return false;
  }
}

/**
 * Read cached entitlements from localStorage.
 */
function getStoredEntitlements(): Record<string, number | boolean> | null {
  try {
    const raw = localStorage.getItem(getUserScopedKey(ENTITLEMENTS_KEY));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Check entitlement using server-provided limits when available,
 * falling back to the hardcoded FALLBACK_LIMITS.
 */
function checkWithServerLimits(
  feature: FeatureKey,
  plan: string,
  currentCount: number,
): EntitlementResult {
  const localDevOverride = getStoredLocalDevPlanOverride();
  const storedEntitlements = getStoredEntitlements();
  const localDevEntitlements = localDevOverride
    ? DEFAULT_PLAN_CONFIG.plans[normalizePlanId(plan)]?.entitlements as unknown as Record<string, number | boolean> | undefined
    : null;
  // If we have server-provided entitlements, use them directly
  // A local plan override must win over the admin account's server entitlements
  // so switching to Free actually exercises Free limits in the Dock too.
  const serverLimits = localDevEntitlements || _serverEntitlements || storedEntitlements;
  const source = localDevEntitlements
    ? "localDevOverride"
    : _serverEntitlements
      ? "server"
      : storedEntitlements
        ? "localStorage"
        : "defaultConfig";

  if (serverLimits) {
    const limit = serverLimits[feature];
    if (limit !== undefined) {
      // Boolean feature
      if (typeof limit === "boolean") {
        const requiredPlan = getRequiredPlan(feature, currentCount);
        const result: EntitlementResult = {
          allowed: limit,
          limit: limit ? -1 : 0,
          reason: limit ? undefined : i18n.t("ui.requiresPlanOrHigher", { label: getFeatureLabel(feature), value: capitalize(requiredPlan) }),
          requiredPlan: limit ? undefined : requiredPlan,
        };
        console.log("[Dock Entitlements]", { feature, current: currentCount, limit, allowed: limit, source, plan, result });
        return result;
      }
      // Numeric resource feature
      if (typeof limit === "number") {
        const isUnlimited = limit === -1 || limit === Infinity;
        const allowed = isUnlimited || currentCount < limit;
        const remaining = isUnlimited ? -1 : Math.max(0, limit - currentCount);
        const requiredPlan = getRequiredPlan(feature, currentCount);
        const result: EntitlementResult = {
          allowed,
          limit,
          current: currentCount,
          remaining,
          reason: allowed ? undefined : i18n.t("ui.limitReachedUpgradeToForMore", { label: getFeatureLabel(feature), currentCount, limit, value: capitalize(requiredPlan) }),
          requiredPlan: allowed ? undefined : requiredPlan,
        };
        console.log("[Dock Entitlements]", { feature, current: currentCount, limit, allowed, source, plan, remaining, result });
        return result;
      }
    }
  }
  // Fall back to the client-side check (uses FALLBACK_LIMITS)
  const result = checkEntitlementSync(feature, plan, currentCount);
  console.log("[Dock Entitlements]", { feature, current: currentCount, limit: result.limit, allowed: result.allowed, source: "fallback", plan, result });
  return result;
}

/**
 * Read a resource limit for UI visibility without requiring an AuthProvider.
 * Dock surfaces can mount in detached roots, so they must use the same cached
 * server entitlements as the action guards instead of React auth context.
 */
export function getDockEntitlementLimit(feature: FeatureKey): number {
  const plan = getDockPlan();
  const localDevOverride = getStoredLocalDevPlanOverride();
  const storedEntitlements = getStoredEntitlements();
  const localDevEntitlements = localDevOverride
    ? DEFAULT_PLAN_CONFIG.plans[normalizePlanId(plan)]?.entitlements as unknown as Record<string, number | boolean> | undefined
    : null;
  const limits = localDevEntitlements || _serverEntitlements || storedEntitlements;
  const limit = limits?.[feature];

  if (typeof limit === "number") return limit;
  if (typeof limit === "boolean") return limit ? -1 : 0;
  return checkEntitlementSync(feature, plan).limit;
}

// ── Feature metadata ─────────────────────────────────────────────────────────

// FEATURE_LABELS imported from planConfigTypes.ts (single source of truth)

// Derive feature→tier mapping from the default config (runtime, not hardcoded).
const _featureRequiredPlan = deriveFeatureRequiredPlan(DEFAULT_PLAN_CONFIG);
const PURCHASED_PLAN_HIERARCHY = ["free", "basic", "growth"] as const;

function getFeatureLabel(feature: string): string {
  return knownText(FEATURE_LABELS[feature] || feature);
}

function getRequiredPlan(feature: string, currentCount: number = 0): string {
  for (const tier of PURCHASED_PLAN_HIERARCHY) {
    const value = DEFAULT_PLAN_CONFIG.plans[tier]?.entitlements?.[feature as FeatureKey];
    if (typeof value === "boolean" && value) return tier;
    if (typeof value === "number" && (value === -1 || currentCount < value)) return tier;
  }
  return _featureRequiredPlan[feature] || "growth";
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── Plan refresh from overlay server ─────────────────────────────────────────

/**
 * Poll the overlay server for plan and entitlements updates.
 * Called on a 60-second interval so plan upgrades on the web
 * are reflected in the dock without requiring a page reload.
 */
async function refreshPlanFromOverlayServer(): Promise<void> {
  try {
    const res = await fetch("/api/auth/status", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data.authenticated === false) {
        _serverEntitlements = null;
        return;
      }
      const trialActive = Boolean(data.user && isActiveTrial(data.user as any));
      try {
        localStorage.setItem(getUserScopedKey(TRIAL_ACTIVE_KEY), trialActive ? "true" : "false");
      } catch { /* storage full */ }

      if (data.user?.plan) {
        const effectivePlan = normalizePlanId(
          data.user.effectivePlan || resolveCanonicalPlan(data.user as any)
        );
        const effectiveEntitlements =
          data.user?.entitlements
          || (DEFAULT_PLAN_CONFIG.plans[effectivePlan]?.entitlements as unknown as Record<string, number | boolean> | null);
        const current = getDockPlan();
        if (effectivePlan !== current) {
          localStorage.setItem(getUserScopedKey(PLAN_KEY), effectivePlan);
        }
        // Store server-provided entitlements (upgraded for trial users)
        if (effectiveEntitlements) {
          _serverEntitlements = effectiveEntitlements;
          console.log("[Dock Entitlements] Loaded from /api/auth/status:", { plan: effectivePlan, entitlements: effectiveEntitlements });
          try {
            localStorage.setItem(getUserScopedKey(ENTITLEMENTS_KEY), JSON.stringify(effectiveEntitlements));
          } catch { /* storage full */ }
        }
      }

      // If on Free plan (not free trial), clean up MCE-created sources from OBS
      if (isDockFreePlan()) {
        void import("./dockObsClient").then(({ dockObsClient }) => {
          if (dockObsClient.isConnected) {
            void dockObsClient.clearMCESourcesForFreePlan();
          }
        }).catch(() => { /* ignore */ });
      }
    }
  } catch {
    // Overlay server not reachable — not critical
  }
}

/**
 * Re-read the plan from the overlay server right now (instead of waiting for the
 * 60s poll) and return what the dock should treat as the current plan.
 * Used when the user opens a locked tab, so a stale plan never keeps them locked out.
 */
export async function refreshDockPlanNow(): Promise<string> {
  await refreshPlanFromOverlayServer();
  return getDockPlan();
}

// Start periodic plan refresh when module loads
let _refreshInterval: ReturnType<typeof setInterval> | null = null;
export function startPlanRefresh(): void {
  if (_refreshInterval) return;
  // Initial fetch
  void refreshPlanFromOverlayServer();
  // Poll every 60 seconds
  _refreshInterval = setInterval(() => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    void refreshPlanFromOverlayServer();
  }, 60_000);
}

/**
 * Check whether an action is allowed under the current plan.
 *
 * Uses the overlay server's /api/auth/status to get the plan and entitlements.
 * Returns the full EntitlementResult including `remaining` counts.
 *
 * @param feature      - The feature key (e.g. "songs", "images", "tickers")
 * @param currentCount - How many items the user currently has (caller provides this)
 * @returns EntitlementResult — check `.allowed` before proceeding
 */
export async function dockEntitlementGuard(
  feature: FeatureKey,
  currentCount: number = 0,
): Promise<EntitlementResult> {
  const plan = getDockPlan();
  // Use server-provided limits when available
  return checkWithServerLimits(feature, plan, currentCount);
}

/**
 * Convenience: check entitlement and block with upgrade modal if not allowed.
 * Returns true if allowed, false if blocked (modal shown automatically).
 *
 * Usage in action handlers:
 *   if (!(await requireEntitlement("songs", songs.length))) return;
 */
export async function requireEntitlement(
  feature: FeatureKey,
  currentCount: number = 0,
): Promise<boolean> {
  const result = await dockEntitlementGuard(feature, currentCount);
  if (result.allowed) return true;

  const msg = result.reason || uiText("dock.ui.upgradeToAccessThisFeature", "Upgrade to access this feature.");
  showUpgradeModal(msg, result.reason ? undefined : true);
  return false;
}

/**
 * Show the upgrade modal directly with a custom message.
 * Use this when you need to show an upgrade prompt without going through
 * the standard entitlement check (e.g., per-file-type quota rejection).
 *
 * `opensPlans` sends them to the plans page instead. Without it, that is
 * guessed from the English wording of the message.
 */
export function showUpgradeModal(message: string, opensPlans = /\b(upgrade|plan|premium|entitlement|limit)\b/i.test(englishOf(message))): void {
  if (opensPlans) {
    void openDashboardSubscriptionPlans();
    return;
  }
  _showUpgrade?.(message);
}
