/**
 * useThemeCreateGate — "can this church create one more custom theme?"
 *
 * Free = 2 custom themes (see `themes` in subscriptionSourceOfTruth.ts). Call
 * `guard()` before opening the theme creator or saving a new / duplicated theme.
 * When the plan is full it opens the visible limit modal (-> plans page) and
 * resolves false. Render `modal` once in the component that uses the hook.
 */
import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import PlanLimitModal from "../components/PlanLimitModal";
import { useAuth } from "../contexts/AuthContext";
import { checkEntitlementSync } from "../services/entitlementClient";
import { getEffectivePlan } from "../services/licenseService";

interface Prompt {
  title?: string;
  message: string;
  requiredPlan?: string;
  reason?: string;
  usage?: { used: number; limit: number; unit?: string };
}

export function themeLimitMessage(limit: number, current: number): string {
  return limit === 0
    ? i18n.t("ui.yourPlanDoesnTIncludeCustomThemes")
    : i18n.t("ui.yourPlanIncludesUpToCustomThemes", { limit, current });
}

export function useThemeCreateGate(): {
  guard: () => Promise<boolean>;
  /** Plan's ready-made theme allowance: the first N are open (-1 = all). */
  themeLimit: number;
  /** Opens the upgrade modal for a ready-made theme the plan has locked. */
  promptLocked: (message: string) => void;
  modal: ReactNode;
} {
  const { t: tr } = useTranslation();
  const { user } = useAuth();
  const plan = getEffectivePlan(user);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const themeLimit = checkEntitlementSync("themes", plan, 0).limit;

  const guard = useCallback(async (): Promise<boolean> => {
    let count = 0;
    try {
      const { getCustomThemes } = await import("../bible/bibleDb");
      count = (await getCustomThemes()).length;
    } catch {
      // Can't count: don't block someone over a read error.
      return true;
    }
    const result = checkEntitlementSync("themes", plan, count);
    if (result.allowed) return true;
    setPrompt({
      message: themeLimitMessage(result.limit, count),
      requiredPlan: result.requiredPlan,
      usage: result.limit > 0 ? { used: count, limit: result.limit, unit: i18n.t("ui.customThemes") } : undefined,
    });
    return false;
  }, [plan]);

  const promptLocked = useCallback(
    (message: string) => {
      const next = checkEntitlementSync("themes", plan, themeLimit < 0 ? 0 : themeLimit);
      setPrompt({
        title: tr("ui.thisThemeIsLocked"),
        message,
        requiredPlan: next.requiredPlan || "basic",
        reason: "theme_locked",
      });
    },
    [plan, themeLimit],
  );

  const modal = useMemo(
    () => (
      <PlanLimitModal
        open={prompt !== null}
        onClose={() => setPrompt(null)}
        title={prompt?.title ?? tr("ui.customThemeLimitReached")}
        message={prompt?.message ?? ""}
        requiredPlan={prompt?.requiredPlan}
        reason={prompt?.reason ?? "theme_limit"}
        usage={prompt?.usage}
      />
    ),
    [prompt],
  );

  return { guard, themeLimit, promptLocked, modal };
}
