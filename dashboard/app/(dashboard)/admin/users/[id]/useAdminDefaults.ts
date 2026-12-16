"use client";

import { useCallback, useEffect, useState } from "react";
import { getPlanConfig, type PlanConfig } from "@/lib/planConfigService";

export interface AdminDefaults {
  planConfig: PlanConfig | null;
  ambassadorCredits: number | null;
  trialDays: number | null;
  /** Set when plan prices or platform settings could not be loaded, so forms can say so instead of showing blanks. */
  error: string;
  reload: () => void;
}

/** Plan prices and platform defaults the action forms depend on. Failures are reported, never swallowed. */
export function useAdminDefaults(): AdminDefaults {
  const [planConfig, setPlanConfig] = useState<PlanConfig | null>(null);
  const [ambassadorCredits, setAmbassadorCredits] = useState<number | null>(null);
  const [trialDays, setTrialDays] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const problems: string[] = [];

    const plans = fetch("/api/admin/plan-config", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .catch(() => getPlanConfig())
      .then((data) => {
        if (!cancelled) setPlanConfig(data);
      })
      .catch(() => {
        problems.push("plan prices");
      });

    const settings = fetch("/api/admin/platform-settings", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((data) => {
        if (cancelled) return;
        const credits = data?.ambassador?.creditsPerAmbassador;
        if (typeof credits === "number" && credits > 0) setAmbassadorCredits(credits);
        const configuredTrialDays = Number(data?.trial?.defaultDurationDays);
        if (Number.isInteger(configuredTrialDays) && configuredTrialDays > 0) setTrialDays(configuredTrialDays);
      })
      .catch(() => {
        problems.push("platform defaults");
      });

    void Promise.all([plans, settings]).then(() => {
      if (!cancelled) setError(problems.length ? `Could not load ${problems.join(" and ")}.` : "");
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { planConfig, ambassadorCredits, trialDays, error, reload };
}
