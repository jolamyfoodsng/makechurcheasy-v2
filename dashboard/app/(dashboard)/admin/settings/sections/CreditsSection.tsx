"use client";

import { useEffect, useState } from "react";
import { Coins, Save, Loader2 } from "lucide-react";
import { Card, CardHeader, Button, Input } from "@/components/ui";
import { useTranslations } from "next-intl";
import { AdminLoadError, AdminBanner, describeAdminError } from "@/components/admin/AdminUi";

interface PlanConfig {
  plans: Record<string, { credits: number }>;
  creditCosts: Array<{ name: string; cost: number; unit: string; description?: string }>;
}

const COST_NAME_MAP: Record<string, string> = {
  translation: "Live Translation",
  speechToScripture: "Speech-to-Scripture",
  aiSummary: "AI Summary",
};

export function CreditsSection() {
  const t = useTranslations("admin.settings.credits");
  const tc = useTranslations("common");
  const [planConfig, setPlanConfig] = useState<PlanConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    fetchPlanConfig();
  }, []);

  const fetchPlanConfig = async () => {
    try {
      const res = await fetch("/api/admin/plan-config");
      if (!res.ok) throw new Error(`Failed to load plan config (HTTP ${res.status})`);
      const data = await res.json();
      setPlanConfig(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(describeAdminError(err, undefined, "Failed to load plan config"));
    } finally {
      setLoading(false);
    }
  };

  const updatePlanCredit = (tier: string, value: number) => {
    if (!planConfig) return;
    setPlanConfig({
      ...planConfig,
      plans: {
        ...planConfig.plans,
        [tier]: { ...planConfig.plans[tier], credits: value },
      },
    });
  };

  const updateCreditCost = (key: string, value: number) => {
    if (!planConfig) return;
    const costName = COST_NAME_MAP[key];
    if (!costName) return;
    setPlanConfig({
      ...planConfig,
      creditCosts: planConfig.creditCosts.map((c) =>
        c.name === costName ? { ...c, cost: value } : c
      ),
    });
  };

  const getCost = (key: string): number => {
    if (!planConfig) return 0;
    const costName = COST_NAME_MAP[key];
    return planConfig.creditCosts.find((c) => c.name === costName)?.cost ?? 0;
  };

  const handleSave = async () => {
    if (!planConfig) return;
    setSaving(true);
    setSaveStatus(null);
    try {
      const res = await fetch("/api/admin/plan-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plans: planConfig.plans,
          creditCosts: planConfig.creditCosts,
        }),
      });
      if (!res.ok) throw Object.assign(new Error("Failed to save"), { status: res.status });
      setSaveStatus({ ok: true, message: "Credit settings saved." });
    } catch (err) {
      setSaveStatus({ ok: false, message: describeAdminError(err, (err as { status?: number }).status, "Failed to save credit settings") });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
      </div>
    );
  }

  if (loadError || !planConfig) {
    return (
      <AdminLoadError
        what="credit settings"
        message={loadError || undefined}
        onRetry={() => {
          setLoading(true);
          fetchPlanConfig();
        }}
      />
    );
  }

  const plans = planConfig.plans || {};

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">{t("title")}</h2>
        <p className="text-sm text-slate-400 mt-0.5">
          {t("description")}
        </p>
      </div>

      {saveStatus ? <AdminBanner tone={saveStatus.ok ? "success" : "danger"}>{saveStatus.message}</AdminBanner> : null}

      <Card padding="none">
        <div className="px-6 py-4 border-b border-slate-100">
          <CardHeader
            title={t("planCredits")}
            description={t("planCreditsDescription")}
            icon={<Coins className="w-4 h-4" />}
            action={
              <Button
                size="sm"
                loading={saving}
                onClick={handleSave}
                icon={<Save className="w-3.5 h-3.5" />}
              >
                {tc("save")}
              </Button>
            }
          />
        </div>
        <div className="px-6 py-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={t("freePlanCredits")}
              type="number"
              min={0}
              value={plans.free?.credits ?? 0}
              onChange={(e) => updatePlanCredit("free", Number(e.target.value))}
            />
            <Input
              label={t("trialCredits")}
              type="number"
              min={0}
              value={plans.trial?.credits ?? 0}
              onChange={(e) => updatePlanCredit("trial", Number(e.target.value))}
            />
            <Input
              label={t("basicPlanCredits")}
              type="number"
              min={0}
              value={plans.basic?.credits ?? 0}
              onChange={(e) => updatePlanCredit("basic", Number(e.target.value))}
            />
            <Input
              label={t("growthPlanCredits")}
              type="number"
              min={0}
              value={plans.growth?.credits ?? 0}
              onChange={(e) => updatePlanCredit("growth", Number(e.target.value))}
            />
          </div>
        </div>
      </Card>

      <Card padding="none">
        <div className="px-6 py-4 border-b border-slate-100">
          <CardHeader
            title={t("featureCosts")}
            description={t("featureCostsDescription")}
            icon={<Coins className="w-4 h-4" />}
          />
        </div>
        <div className="px-6 py-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={t("speechToScriptureCost")}
              type="number"
              min={0}
              value={getCost("speechToScripture")}
              onChange={(e) => updateCreditCost("speechToScripture", Number(e.target.value))}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
