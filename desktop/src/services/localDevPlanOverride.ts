import type { AuthUser } from "./authService";
import type { CanonicalPlanId } from "../lib/subscriptionSourceOfTruth";

/** What the switcher can simulate. "trial" is a Growth-level account with a running free trial. */
export type LocalDevPlanId = "trial" | Extract<CanonicalPlanId, "free" | "basic" | "growth">;

/** The plan tier an app screen sees. A trial behaves like Growth. */
export type LocalDevPlanTier = Extract<CanonicalPlanId, "free" | "basic" | "growth">;

export const LOCAL_DEV_PLAN_OVERRIDE_EVENT = "mce-local-dev-plan-override";

export const LOCAL_DEV_PLAN_OPTIONS = [
  { id: "trial", label: "Free trial", description: "Growth features with a trial countdown" },
  { id: "free", label: "Free", description: "Free-tier limits" },
  { id: "basic", label: "Basic", description: "Basic plan limits" },
  { id: "growth", label: "Growth", description: "Full Growth limits" },
] as const satisfies ReadonlyArray<{
  id: LocalDevPlanId;
  label: string;
  description: string;
}>;

const LOCAL_DEV_ADMIN_EMAIL = "admin@gmail.com";
const STORAGE_KEY_PREFIX = "mce-local-dev-plan-override";
const DOCK_AUTH_USER_ID_KEY = "mce-dock-auth-user-id";

function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  return normalized === "localhost"
    || normalized === "127.0.0.1"
    || normalized === "::1"
    || normalized.endsWith(".localhost");
}

/**
 * Local means both a Vite development build and a loopback/Tauri dev origin.
 * This keeps the switcher out of production builds and hosted previews.
 *
 * The build check is what matters: packaged Tauri apps also run on a "localhost" origin,
 * so the hostname alone would not keep this out of a release. `import.meta.env.DEV` is
 * false in every `vite build`, and the check also requires PROD to be false.
 */
export function isLocalDevelopment(options: { dev?: boolean; hostname?: string } = {}): boolean {
  const isDevBuild = options.dev ?? (import.meta.env.DEV === true && import.meta.env.PROD !== true);
  if (!isDevBuild) return false;

  const hostname = options.hostname
    ?? (typeof window !== "undefined" ? window.location.hostname : "");
  return isLocalHostname(hostname);
}

/** The local test account, or any admin account, but only while running in local development. */
export function isLocalDevAdmin(
  user: Pick<AuthUser, "email"> & { role?: string | null } | null | undefined,
  options?: { dev?: boolean; hostname?: string },
): boolean {
  if (!user || !isLocalDevelopment(options)) return false;
  const email = user.email?.trim().toLowerCase();
  const role = String(user.role ?? "").trim().toLowerCase();
  return email === LOCAL_DEV_ADMIN_EMAIL || role === "admin";
}

/** Normalize the UI value without treating the legacy "pro" alias as Growth. */
export function normalizeLocalDevPlan(value: unknown): LocalDevPlanId | null {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "pro") return "basic";
  if (normalized === "trial" || normalized === "free" || normalized === "basic" || normalized === "growth") {
    return normalized;
  }
  return null;
}

function getStorageKey(userId: string | null | undefined): string | null {
  const normalized = String(userId ?? "").trim();
  return normalized ? `${STORAGE_KEY_PREFIX}:${normalized}` : null;
}

function readOverrideForUserId(userId: string | null | undefined): LocalDevPlanId | null {
  const key = getStorageKey(userId);
  if (!key || typeof window === "undefined") return null;

  try {
    return normalizeLocalDevPlan(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** What the switcher has selected (including "trial"), only for an admin in local development. */
export function getLocalDevPlanSelection(
  user: Pick<AuthUser, "id" | "email"> & { role?: string | null } | null | undefined,
  options?: { dev?: boolean; hostname?: string },
): LocalDevPlanId | null {
  if (!user || !isLocalDevAdmin(user, options)) return null;
  return readOverrideForUserId(user.id);
}

/** The plan tier to apply. A simulated trial counts as Growth. */
export function localDevPlanTier(selection: LocalDevPlanId | null): LocalDevPlanTier | null {
  if (!selection) return null;
  return selection === "trial" ? "growth" : selection;
}

/** Read the override only for an admin account in local development. */
export function getLocalDevPlanOverride(
  user: Pick<AuthUser, "id" | "email"> & { role?: string | null } | null | undefined,
  options?: { dev?: boolean; hostname?: string },
): LocalDevPlanTier | null {
  return localDevPlanTier(getLocalDevPlanSelection(user, options));
}

/**
 * Dock-only reader. The Dock has the authenticated user id but not the full
 * desktop AuthUser object, so it resolves the same user-scoped override.
 */
export function getStoredLocalDevPlanOverride(): LocalDevPlanTier | null {
  if (!isLocalDevelopment() || typeof window === "undefined") return null;

  try {
    const userId = window.localStorage.getItem(DOCK_AUTH_USER_ID_KEY);
    return localDevPlanTier(readOverrideForUserId(userId));
  } catch {
    return null;
  }
}

export function setLocalDevPlanOverride(
  user: Pick<AuthUser, "id" | "email"> & { role?: string | null } | null | undefined,
  plan: LocalDevPlanId | null,
): boolean {
  if (!user || !isLocalDevAdmin(user)) return false;

  const key = getStorageKey(user.id);
  if (!key || typeof window === "undefined") return false;

  try {
    if (plan) {
      window.localStorage.setItem(key, plan);
    } else {
      window.localStorage.removeItem(key);
    }
    window.dispatchEvent(new CustomEvent(LOCAL_DEV_PLAN_OVERRIDE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalDevPlanOverride(
  user: Pick<AuthUser, "id" | "email"> & { role?: string | null } | null | undefined,
): boolean {
  return setLocalDevPlanOverride(user, null);
}
