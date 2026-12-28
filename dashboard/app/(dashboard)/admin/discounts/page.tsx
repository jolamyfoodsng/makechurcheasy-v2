"use client";

import { useEffect, useState, useCallback } from "react";
import { Plus, Copy, Check, Mail, Pencil } from "lucide-react";
import {
  AdminPage,
  AdminModal,
  AdminConfirm,
  AdminLoadError,
  AdminTableSkeleton,
  useAdminToast,
  describeAdminError,
  formatAdminDate,
} from "@/components/admin/AdminUi";
import EditDiscountModal from "./EditDiscountModal";
import { AUDIENCES, isWinBack, type DiscountItem } from "./discountTypes";

interface RedemptionItem {
  _id: string;
  code: string;
  userId: string;
  plan: string;
  billingCycle: string;
  percentOff: number;
  durationMonths: number;
  discountAmount: number;
  finalAmount: number;
  paystackReference: string;
  createdAt: string;
}

export default function AdminDiscountsPage() {
  const [discounts, setDiscounts] = useState<DiscountItem[]>([]);
  const [redemptions, setRedemptions] = useState<RedemptionItem[]>([]);
  const [stats, setStats] = useState({ totalDiscounts: 0, activeDiscounts: 0, totalRedemptions: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { toasts, notify } = useAdminToast();
  const [revokeTarget, setRevokeTarget] = useState<{ item: DiscountItem; action: "revoke" | "restore" } | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState("");
  const [editTarget, setEditTarget] = useState<DiscountItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create Modal State
  const [showModal, setShowModal] = useState(false);
  const [preset, setPreset] = useState<string>("half_off_2m");
  const [code, setCode] = useState("SAVE50-2M");
  const [discountPercent, setDiscountPercent] = useState(50);
  const [durationMonths, setDurationMonths] = useState(2);
  const [plan, setPlan] = useState("growth");
  const [billingCycle, setBillingCycle] = useState("monthly");
  const [expiresInDays, setExpiresInDays] = useState(14);
  const [audience, setAudience] = useState("all_users");
  const [targetEmails, setTargetEmails] = useState("");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createdClaimUrl, setCreatedClaimUrl] = useState<string | null>(null);
  const [sendEmail, setSendEmail] = useState(false);

  const fetchDiscounts = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/admin/discounts", { credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDiscounts(data.discounts || []);
      setRedemptions(data.redemptions || []);
      setStats(data.stats || { totalDiscounts: 0, activeDiscounts: 0, totalRedemptions: 0 });
    } catch (err: any) {
      setError(describeAdminError(err, undefined, "Failed to load discounts"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDiscounts();
  }, [fetchDiscounts]);

  const handleCopyLink = (url: string, id: string) => {
    navigator.clipboard
      .writeText(url)
      .then(() => {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
      })
      .catch(() => notify("error", "Could not copy the link. Select it and copy it by hand."));
  };

  const handlePresetSelect = (selectedPreset: string) => {
    setPreset(selectedPreset);
    if (selectedPreset === "half_off_1m") {
      setCode("SAVE50-1M");
      setDiscountPercent(50);
      setDurationMonths(1);
      setBillingCycle("monthly");
    } else if (selectedPreset === "half_off_2m") {
      setCode("SAVE50-2M");
      setDiscountPercent(50);
      setDurationMonths(2);
      setBillingCycle("monthly");
    } else if (selectedPreset === "intro_90_off_15d") {
      setCode("INTRO90");
      setDiscountPercent(90);
      setDurationMonths(1);
      setBillingCycle("monthly");
      setExpiresInDays(15);
    } else if (selectedPreset === "annual_20_off") {
      setCode("ANNUAL20");
      setDiscountPercent(20);
      setDurationMonths(12);
      setBillingCycle("yearly");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setCreateError("");
    setCreatedClaimUrl(null);

    try {
      const payload = {
        code,
        discountPercent: Number(discountPercent),
        durationMonths: Number(durationMonths),
        applicablePlans: [plan],
        applicableBillingCycles: [billingCycle],
        expiresInDays: Number(expiresInDays) || 14,
        audience,
        targetEmails: targetEmails ? targetEmails.split(",").map((e) => e.trim()).filter(Boolean) : [],
        maxRedemptions: maxRedemptions ? Number(maxRedemptions) : null,
        sendEmail,
      };

      const res = await fetch("/api/admin/discounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create discount");

      setCreatedClaimUrl(data.discount?.claimUrl || "");
      fetchDiscounts();
    } catch (err: any) {
      setCreateError(describeAdminError(err, undefined, "Failed to create discount"));
    } finally {
      setSubmitting(false);
    }
  };

  const statusOf = (d: DiscountItem): { label: string; badge: string; note?: string } => {
    if (d.status === "archived") return { label: "Revoked", badge: "adm-badge--danger" };
    if (d.status === "draft") return { label: "Draft", badge: "" };
    if (d.expiresAt && new Date(d.expiresAt).getTime() < Date.now()) return { label: "Expired", badge: "adm-badge--warning" };
    if (d.offerMaxRedemptions && (d.offerRedemptionCount || 0) >= d.offerMaxRedemptions) return { label: "Used up", badge: "adm-badge--warning" };
    return { label: "Active", badge: "adm-badge--success" };
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    setRevokeError("");
    try {
      const res = await fetch("/api/admin/discounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id: revokeTarget.item._id, action: revokeTarget.action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), { status: res.status });
      notify("success", `${revokeTarget.item.offerCode} ${revokeTarget.action === "revoke" ? "revoked" : "restored"}.`);
      setRevokeTarget(null);
      await fetchDiscounts();
    } catch (err) {
      setRevokeError(describeAdminError(err, (err as { status?: number }).status, "Could not update the code"));
    } finally {
      setRevoking(false);
    }
  };

  const closeModal = () => setShowModal(false);
  const fieldClass = "adm-input";
  const labelClass = "adm-label";

  return (
    <AdminPage
      title="Discounts and promotions"
      description="Create discount campaigns, generate direct claim links, edit an offer, and revoke a code that should stop working."
      actions={
        <button
          type="button"
          className="adm-btn adm-btn--primary"
          onClick={() => {
            setShowModal(true);
            setCreatedClaimUrl(null);
            setCreateError("");
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create discount
        </button>
      }
    >
      {toasts}

      {error ? (
        <AdminLoadError what="discounts" message={error} onRetry={fetchDiscounts} />
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 16 }}>
            {[
              ["Total campaigns", stats.totalDiscounts],
              ["Active discounts", stats.activeDiscounts],
              ["Total redemptions", stats.totalRedemptions],
            ].map(([label, value]) => (
              <div key={label as string} className="adm-card" style={{ padding: 16 }}>
                <span className="adm-stat__label">{label}</span>
                <p className="adm-stat__value">{value}</p>
              </div>
            ))}
          </div>

          <section className="adm-card" aria-labelledby="discounts-campaigns">
            <div className="adm-card__head">
              <h2 id="discounts-campaigns" className="adm-card__title">
                Promotional campaigns
              </h2>
              <span className="adm-stat__label">{discounts.length} campaigns</span>
            </div>

            {loading ? (
              <AdminTableSkeleton rows={5} columns={6} />
            ) : discounts.length === 0 ? (
              <div className="adm-empty">No discount campaigns yet. Use Create discount to add the first one.</div>
            ) : (
              <div className="adm-tablewrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Status</th>
                      <th scope="col">Offer</th>
                      <th scope="col">Plans and billing</th>
                      <th scope="col">Audience</th>
                      <th scope="col">Redemptions</th>
                      <th scope="col">Expires</th>
                      <th scope="col" style={{ textAlign: "right" }}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {discounts.map((d) => {
                      const status = statusOf(d);
                      const revoked = d.status === "archived";
                      return (
                        <tr key={d._id}>
                          <td style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{d.offerCode}</td>
                          <td>
                            <span className={`adm-badge ${status.badge}`}>{status.label}</span>
                          </td>
                          <td>
                            <strong>{d.offerDiscountPercent}% off</strong> for {d.offerDurationMonths} mo
                          </td>
                          <td style={{ textTransform: "capitalize" }}>
                            {(d.offerApplicablePlans || ["all"]).join(", ")} &middot; {(d.offerApplicableBillingCycles || ["monthly"]).join(", ")}
                          </td>
                          <td>
                            {d.targetEmails && d.targetEmails.length > 0
                              ? `${d.targetEmails.length} user(s)`
                              : d.audience?.replace(/_/g, " ") || "All users"}
                          </td>
                          <td className="adm-num">
                            {d.offerRedemptionCount || 0}
                            {d.offerMaxRedemptions ? ` / ${d.offerMaxRedemptions}` : ""}
                          </td>
                          <td>
                            {d.expiresAt ? (
                              <>
                                {formatAdminDate(d.expiresAt, { time: false })}
                                {status.label === "Expired" ? <span className="adm-badge adm-badge--warning" style={{ marginLeft: 6 }}>Expired</span> : null}
                              </>
                            ) : (
                              "Never"
                            )}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: 6 }}>
                              <button
                                type="button"
                                className="adm-btn adm-btn--sm"
                                onClick={() => handleCopyLink(d.claimUrl, d._id)}
                                aria-label={`Copy claim link for ${d.offerCode}`}
                              >
                                {copiedId === d._id ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                                {copiedId === d._id ? "Copied" : "Copy link"}
                              </button>
                              {!isWinBack(d) ? (
                                <button type="button" className="adm-btn adm-btn--sm" onClick={() => setEditTarget(d)} aria-label={`Edit code ${d.offerCode}`}>
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  Edit
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className={`adm-btn adm-btn--sm ${revoked ? "" : "adm-btn--danger"}`}
                                onClick={() => {
                                  setRevokeError("");
                                  setRevokeTarget({ item: d, action: revoked ? "restore" : "revoke" });
                                }}
                                aria-label={`${revoked ? "Restore" : "Revoke"} code ${d.offerCode}`}
                              >
                                {revoked ? "Restore" : "Revoke"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {redemptions.length > 0 && (
            <section className="adm-card" aria-labelledby="discounts-redemptions" style={{ marginTop: 16 }}>
              <div className="adm-card__head">
                <h2 id="discounts-redemptions" className="adm-card__title">
                  Recent discount redemptions
                </h2>
              </div>
              <div className="adm-tablewrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Plan</th>
                      <th scope="col">Savings</th>
                      <th scope="col">Final paid</th>
                      <th scope="col">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {redemptions.map((r) => (
                      <tr key={r._id}>
                        <td style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{r.code}</td>
                        <td style={{ textTransform: "capitalize" }}>
                          {r.plan} ({r.billingCycle})
                        </td>
                        <td>
                          {r.percentOff}% off (-{r.discountAmount})
                        </td>
                        <td>
                          <strong>{r.finalAmount}</strong>
                        </td>
                        <td>{formatAdminDate(r.createdAt, { time: false })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      <AdminConfirm
        open={Boolean(revokeTarget)}
        title={revokeTarget?.action === "restore" ? "Restore discount code" : "Revoke discount code"}
        consequences={
          revokeTarget?.action === "restore"
            ? ["The code works again at checkout, subject to its expiry date and redemption limit."]
            : ["The code stops working at once. Nobody can redeem it, including people who already have the claim link.", "Redemptions already made are not affected. You can restore the code later."]
        }
        target={revokeTarget?.item.offerCode}
        tone={revokeTarget?.action === "restore" ? "default" : "danger"}
        confirmLabel={revokeTarget?.action === "restore" ? "Restore code" : "Revoke code"}
        busy={revoking}
        error={revokeError || null}
        onConfirm={confirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />

      {editTarget ? (
        <EditDiscountModal
          key={editTarget._id}
          discount={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={() => {
            notify("success", `${editTarget.offerCode} updated.`);
            setEditTarget(null);
            void fetchDiscounts();
          }}
        />
      ) : null}

      <AdminModal
        open={showModal}
        title="Create discount campaign"
        size="wide"
        dirty={!createdClaimUrl}
        onClose={closeModal}
        footer={
          createdClaimUrl ? (
            <button type="button" className="adm-btn adm-btn--primary" onClick={closeModal}>
              Done
            </button>
          ) : (
            <>
              <button type="button" className="adm-btn" onClick={closeModal}>
                Cancel
              </button>
              <button type="submit" form="create-discount-form" className="adm-btn adm-btn--primary" disabled={submitting}>
                {submitting ? "Creating…" : "Create campaign"}
              </button>
            </>
          )
        }
      >
        {createdClaimUrl ? (
          <div style={{ display: "grid", gap: 16 }}>
            <div className="adm-banner adm-banner--success" role="status">
              <div>
                <strong>Discount campaign created.</strong> The code <strong>{code}</strong> is active and ready to use.
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="created-claim-url">
                Direct claim link
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <input id="created-claim-url" readOnly value={createdClaimUrl} className={fieldClass} style={{ fontVariantNumeric: "tabular-nums" }} />
                <button type="button" className="adm-btn adm-btn--primary" onClick={() => handleCopyLink(createdClaimUrl, "created")}>
                  {copiedId === "created" ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copiedId === "created" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form id="create-discount-form" onSubmit={handleCreate} style={{ display: "grid", gap: 14 }}>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className={labelClass}>Popular presets</legend>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {[
                  ["half_off_2m", "50% off for 2 months", "Standard save offer"],
                  ["half_off_1m", "50% off for 1 month", "Half price first month"],
                  ["intro_90_off_15d", "10% of price for 15 days", "90% off introductory price"],
                  ["annual_20_off", "20% off annual plan", "Yearly billing incentive"],
                ].map(([id, title, desc]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handlePresetSelect(id)}
                    aria-pressed={preset === id}
                    className="adm-btn"
                    style={{
                      height: "auto",
                      padding: 10,
                      flexDirection: "column",
                      alignItems: "flex-start",
                      whiteSpace: "normal",
                      textAlign: "left",
                      borderColor: preset === id ? "var(--mce-admin-accent)" : undefined,
                    }}
                  >
                    <strong>
                      {preset === id ? "Selected: " : ""}
                      {title}
                    </strong>
                    <span style={{ fontSize: 12, color: "var(--mce-admin-text-muted)" }}>{desc}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label>
                <span className={labelClass}>Promo code</span>
                <input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                  className={fieldClass}
                  style={{ fontVariantNumeric: "tabular-nums", textTransform: "uppercase" }}
                />
              </label>
              <label>
                <span className={labelClass}>Discount %</span>
                <input type="number" min={1} max={95} required value={discountPercent} onChange={(e) => setDiscountPercent(Number(e.target.value))} className={fieldClass} />
              </label>
              <label>
                <span className={labelClass}>Duration (months)</span>
                <input type="number" min={1} max={60} required value={durationMonths} onChange={(e) => setDurationMonths(Number(e.target.value))} className={fieldClass} />
              </label>
              <label>
                <span className={labelClass}>Expires in (days)</span>
                <input type="number" min={1} max={365} value={expiresInDays} onChange={(e) => setExpiresInDays(Number(e.target.value))} className={fieldClass} />
              </label>
              <label>
                <span className={labelClass}>Applicable plan</span>
                <select value={plan} onChange={(e) => setPlan(e.target.value)} className={fieldClass}>
                  <option value="growth">Growth plan</option>
                  <option value="basic">Basic plan</option>
                </select>
              </label>
              <label>
                <span className={labelClass}>Billing cycle</span>
                <select value={billingCycle} onChange={(e) => setBillingCycle(e.target.value)} className={fieldClass}>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly (annual)</option>
                </select>
              </label>
            </div>

            <label>
              <span className={labelClass}>Target audience</span>
              <select value={audience} onChange={(e) => setAudience(e.target.value)} className={fieldClass}>
                {AUDIENCES.map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </label>

            <label>
              <span className={labelClass}>Target emails (optional, comma-separated)</span>
              <input value={targetEmails} onChange={(e) => setTargetEmails(e.target.value)} placeholder="pastor@church.org, media@church.org" className={fieldClass} />
            </label>

            <label className="adm-card" style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: 12, cursor: "pointer" }}>
              <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} style={{ marginTop: 3 }} />
              <span>
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  Send promotional email to targeted users
                </span>
                <span className="adm-stat__label" style={{ display: "block", marginTop: 2 }}>
                  Every user matching the selected audience receives an email with the promo code and claim link.
                </span>
              </span>
            </label>

            {createError ? (
              <div className="adm-banner adm-banner--danger" role="alert">
                {createError}
              </div>
            ) : null}
          </form>
        )}
      </AdminModal>
    </AdminPage>
  );
}
