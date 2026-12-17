"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { AdminLoadError, AdminPage, AdminSkeleton, describeAdminError, formatAdminDate, useAdminToast } from "@/components/admin/AdminUi";

type Stage = {
  key: string;
  label: string;
  users: number;
  rate: number;
  dropoffFromPrevious: number;
};

type FunnelResponse = {
  generatedAt: string;
  periodDays: number;
  totalUsers: number;
  funnel: Stage[];
  cohorts: Array<{
    cohort: string;
    totalUsers: number;
    maturedFor7DayReturn: number;
    stages: Record<string, number>;
  }>;
  feedback: {
    total: number;
    options: Record<string, number>;
    recent: Array<{ id: string; userId: string; reason: string; detail: string; createdAt: string }>;
  };
  experiment: {
    settings: ExperimentSettings;
    variants: Array<{ variant: string; assigned: number; activated: number; paid: number }>;
    betaUsers: BetaUser[];
  };
};

type ExperimentSettings = {
  enabled: boolean;
  enabledAt?: string | null;
  activatedTrialDurationDays: number;
  controlTrialDurationDays: number;
  betaTrialDurationDays: number;
  activatedVariantAllocationPercent: number;
  updatedAt: string;
};

type BetaUser = { id: string; name: string; email: string; plan: string; variant: string | null; createdAt: string | null };

const DEFAULT_SETTINGS: ExperimentSettings = {
  enabled: false,
  enabledAt: null,
  activatedTrialDurationDays: 7,
  controlTrialDurationDays: 14,
  betaTrialDurationDays: 30,
  activatedVariantAllocationPercent: 50,
  updatedAt: "",
};

const REASON_LABELS: Record<string, string> = {
  could_not_connect: "Could not connect OBS",
  did_not_understand: "Did not understand the app",
  did_not_need_it_yet: "Did not need it yet",
  missing_feature: "Missing a feature",
  technical_problem: "Technical problem",
  already_use_something_else: "Already use something else",
  still_testing: "Still testing",
  other: "Other",
};

function percent(value: number): string {
  return `${Number(value || 0).toFixed(value % 1 === 0 ? 0 : 1)}%`;
}

function prettyDate(value: string | null | undefined): string {
  return formatAdminDate(value, { time: false });
}

export default function AdminActivationPage() {
  const { toasts, notify } = useAdminToast();
  const [period, setPeriod] = useState(30);
  const [data, setData] = useState<FunnelResponse | null>(null);
  const [settings, setSettings] = useState<ExperimentSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [betaEmail, setBetaEmail] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const [funnelResponse, experimentResponse] = await Promise.all([
        fetch(`/api/admin/activation-funnel?days=${period}`, { credentials: "include", cache: "no-store" }),
        fetch("/api/admin/activation-experiment", { credentials: "include", cache: "no-store" }),
      ]);
      const funnelBody = await funnelResponse.json().catch(() => ({}));
      const experimentBody = await experimentResponse.json().catch(() => ({}));
      if (!funnelResponse.ok) throw new Error(describeAdminError(funnelBody.error, funnelResponse.status, "Could not load the activation funnel"));
      if (!experimentResponse.ok) throw new Error(describeAdminError(experimentBody.error, experimentResponse.status, "Could not load experiment settings"));
      setData(funnelBody);
      setSettings(experimentBody.settings || DEFAULT_SETTINGS);
    } catch (err) {
      setLoadError(describeAdminError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period]);

  async function saveExperiment() {
    setSaving(true);
    try {
      const response = await fetch("/api/admin/activation-experiment", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(describeAdminError(body.error, response.status, "Could not save the experiment"));
      setSettings(body.settings);
      notify("success", "Experiment settings saved. Existing trials were not changed.");
      void load();
    } catch (err) {
      notify("error", describeAdminError(err));
    } finally {
      setSaving(false);
    }
  }

  async function updateBeta(action: "add_beta" | "remove_beta", email: string) {
    try {
      const response = await fetch("/api/admin/activation-experiment", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, email }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(describeAdminError(body.error, response.status, "Could not update the beta cohort"));
      setBetaEmail("");
      notify("success", body.note || "Beta cohort updated.");
      void load();
    } catch (err) {
      notify("error", describeAdminError(err));
    }
  }

  const maxFeedback = useMemo(() => Math.max(1, ...Object.values(data?.feedback.options || {})), [data?.feedback.options]);

  const numberField = (label: string, key: keyof ExperimentSettings, min: number, max: number) => (
    <label>
      <span className="adm-label">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={Number(settings[key])}
        onChange={(event) => setSettings({ ...settings, [key]: Number(event.target.value) })}
        className="adm-input"
      />
    </label>
  );

  return (
    <AdminPage
      wide
      title="Activation"
      description="Distinct users from signup to first useful result, return, upgrade prompt, checkout, and payment. Use this before changing pricing or buying more traffic."
      actions={
        <>
          <label className="adm-label" htmlFor="activation-period" style={{ margin: 0 }}>
            Cohort window
          </label>
          <select id="activation-period" value={period} onChange={(event) => setPeriod(Number(event.target.value))} className="adm-input" style={{ width: "auto" }}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={180}>Last 180 days</option>
          </select>
          <button type="button" onClick={() => void load()} className="adm-btn" disabled={loading}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
          </button>
        </>
      }
    >
      {loadError ? (
        <AdminLoadError what="activation data" message={loadError} onRetry={() => void load()} />
      ) : loading ? (
        <div className="adm-card" style={{ padding: 20, display: "grid", gap: 12 }} role="status" aria-label="Loading">
          <AdminSkeleton height={24} width="30%" />
          <AdminSkeleton height={96} />
          <AdminSkeleton height={160} />
        </div>
      ) : (
        <div style={{ display: "grid", gap: 24 }}>
          <section className="adm-card" style={{ padding: 20 }}>
            <h2 className="adm-card__title">Activation funnel</h2>
            <p className="adm-hint" style={{ marginBottom: 16 }}>
              {data?.totalUsers.toLocaleString() || 0} users in this cohort window
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
              {(data?.funnel || []).map((stage, index) => (
                <div key={stage.key} className="adm-card" style={{ padding: 12, background: "var(--mce-admin-surface-raised)" }}>
                  <p className="adm-stat__label" style={{ minHeight: 32 }}>
                    {stage.label}
                  </p>
                  <p className="adm-stat__value">{stage.users.toLocaleString()}</p>
                  <p className="adm-hint">{percent(stage.rate)} of signups</p>
                  {index > 0 && stage.dropoffFromPrevious > 0 ? <p className="adm-hint">-{stage.dropoffFromPrevious} from prior step</p> : null}
                </div>
              ))}
            </div>
          </section>

          <div style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))" }}>
            <section className="adm-card" style={{ padding: 20, gridColumn: "span 2" }}>
              <h2 className="adm-card__title">Weekly cohorts</h2>
              <p className="adm-hint">Return and paid stages are most useful once a cohort has had enough time to mature.</p>
              <div className="adm-tablewrap" style={{ marginTop: 12 }}>
                <table className="adm-table" style={{ minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th scope="col">Cohort</th>
                      <th scope="col">Users</th>
                      <th scope="col">Setup</th>
                      <th scope="col">OBS</th>
                      <th scope="col">First result</th>
                      <th scope="col">Return 7d</th>
                      <th scope="col">Paywall</th>
                      <th scope="col">Paid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.cohorts || []).map((cohort) => (
                      <tr key={cohort.cohort}>
                        <td style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{prettyDate(cohort.cohort)}</td>
                        <td>{cohort.totalUsers}</td>
                        <td>{cohort.stages.onboardingCompleted || 0}</td>
                        <td>{cohort.stages.obsConnected || 0}</td>
                        <td>{cohort.stages.firstUsefulUse || 0}</td>
                        <td>
                          {cohort.stages.returnedWithin7d || 0}
                          <span className="adm-hint"> ({cohort.maturedFor7DayReturn} mature)</span>
                        </td>
                        <td>{cohort.stages.paywallSeen || 0}</td>
                        <td style={{ color: "var(--mce-admin-success)", fontWeight: 600 }}>{cohort.stages.paid || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data?.cohorts.length ? <p className="adm-empty">No users in this period.</p> : null}
              </div>
            </section>

            <section className="adm-card" style={{ padding: 20 }}>
              <h2 className="adm-card__title">Why users stop</h2>
              <p className="adm-hint">Short exit survey responses</p>
              <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
                {Object.entries(data?.feedback.options || {}).map(([reason, count]) => (
                  <div key={reason}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12, marginBottom: 4 }}>
                      <span style={{ color: "var(--mce-admin-text-secondary)" }}>{REASON_LABELS[reason] || reason}</span>
                      <span style={{ color: "var(--mce-admin-text)", fontWeight: 600 }}>{count}</span>
                    </div>
                    <div style={{ height: 8, borderRadius: 999, background: "var(--mce-admin-surface-raised)", overflow: "hidden" }}>
                      <div style={{ height: "100%", borderRadius: 999, background: "var(--mce-admin-accent)", width: `${(count / maxFeedback) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="adm-hint" style={{ marginTop: 16 }}>
                {data?.feedback.total || 0} responses received
              </p>
              {data?.feedback.recent.length ? (
                <div style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--mce-admin-border)", display: "grid", gap: 10 }}>
                  {data.feedback.recent.slice(0, 4).map((item) => (
                    <div key={item.id} style={{ fontSize: 12 }}>
                      <p style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{REASON_LABELS[item.reason] || item.reason}</p>
                      {item.detail ? <p className="adm-hint">{item.detail}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          </div>

          <section className="adm-card" style={{ padding: 20 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h2 className="adm-card__title">Activated 7-day trial experiment</h2>
                <p className="adm-subtitle" style={{ maxWidth: 720 }}>
                  Because many signups never reach the product, this test starts the trial after OBS connection or the first useful result. It only affects accounts created after you enable it; existing users and trials keep their current access.
                </p>
              </div>
              <span className={`adm-badge ${settings.enabled ? "adm-badge--success" : ""}`}>{settings.enabled ? "Running for new claims" : "Off"}</span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 16, marginTop: 20, alignItems: "end" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--mce-admin-text)" }}>
                <input type="checkbox" checked={settings.enabled} onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })} />
                Enable test
              </label>
              {numberField("Activated days", "activatedTrialDurationDays", 1, 90)}
              {numberField("Control days", "controlTrialDurationDays", 1, 90)}
              {numberField("Beta days", "betaTrialDurationDays", 1, 180)}
              {numberField("Activated share (%)", "activatedVariantAllocationPercent", 0, 100)}
            </div>
            <button type="button" onClick={() => void saveExperiment()} disabled={saving} className="adm-btn adm-btn--primary" style={{ marginTop: 16 }}>
              {saving ? "Saving…" : "Save experiment settings"}
            </button>

            <div style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", marginTop: 28 }}>
              <div>
                <h3 className="adm-card__title">Variant outcomes</h3>
                <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
                  {(data?.experiment.variants || []).map((variant) => (
                    <div key={variant.variant} className="adm-card" style={{ padding: "10px 12px", display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12 }}>
                      <span style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{variant.variant}</span>
                      <span style={{ color: "var(--mce-admin-text-secondary)" }}>
                        {variant.assigned} assigned · {variant.activated} activated · {variant.paid} paid
                      </span>
                    </div>
                  ))}
                  {!data?.experiment.variants.length ? <p className="adm-hint">No assignments yet.</p> : null}
                </div>
              </div>
              <div>
                <h3 className="adm-card__title">Beta cohort</h3>
                <p className="adm-hint">Mark existing users for extended beta access. This does not alter an existing trial.</p>
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <input type="email" value={betaEmail} onChange={(event) => setBetaEmail(event.target.value)} placeholder="user@example.com" aria-label="Beta user email" className="adm-input" />
                  <button type="button" disabled={!betaEmail.trim()} onClick={() => void updateBeta("add_beta", betaEmail)} className="adm-btn">
                    Add
                  </button>
                </div>
                <ul className="adm-card" style={{ margin: "12px 0 0", padding: 0, listStyle: "none" }}>
                  {(data?.experiment.betaUsers || []).map((user) => (
                    <li key={user.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 12px", borderBottom: "1px solid var(--mce-admin-border)", fontSize: 12 }}>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", color: "var(--mce-admin-text)", fontWeight: 500 }}>{user.name || user.email}</span>
                        <span className="adm-hint">{user.email}</span>
                      </span>
                      <button type="button" className="adm-btn adm-btn--sm adm-btn--danger" onClick={() => void updateBeta("remove_beta", user.email)} aria-label={`Remove ${user.email} from the beta cohort`}>
                        <X className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                      </button>
                    </li>
                  ))}
                  {!data?.experiment.betaUsers.length ? <li className="adm-hint" style={{ padding: 12 }}>No beta users marked.</li> : null}
                </ul>
              </div>
            </div>
          </section>

          <p className="adm-hint">Data generated {formatAdminDate(data?.generatedAt)}. Counts are distinct users, not raw events.</p>
        </div>
      )}
      {toasts}
    </AdminPage>
  );
}
