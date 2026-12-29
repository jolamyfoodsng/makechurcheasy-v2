import { useAuth } from "../contexts/AuthContext";
import { getFeatureLimit } from "../services/entitlementClient";
import { getEffectivePlan } from "../services/licenseService";
import { isProUnlocked } from "../services/proLicense";

/** How many ready-made countdown and clock designs the church's plan opens (-1 = all). */
export function useTimeDesignLimit(): number {
  const { user } = useAuth();
  return isProUnlocked() ? -1 : getFeatureLimit("countdownTemplates", getEffectivePlan(user));
}
