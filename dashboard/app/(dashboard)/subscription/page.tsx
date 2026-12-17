"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Brain,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  CreditCard,
  Image as ImageIcon,
  Infinity as InfinityIcon,
  Loader2,
  Minus,
  Monitor,
  Music,
  Palette,
  RefreshCw,
  Settings,
  TrendingUp,
  Type,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useSubscription } from "@/lib/useSubscription";
import { getDevices } from "@/lib/api";
import { CardSkeleton } from "@/components/ui";
import type { PlanEntitlements } from "@/lib/planConfigService";

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return iso;
  }
}

function formatCurrency(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

/** "gift_3m" → 3 */
function giftMonths(cycle?: string): number | null {
  const match = /^gift_(\d+)m$/.exec(String(cycle || ""));
  return match ? Number(match[1]) : null;
}

function paymentMethodLabel(provider?: string, cycle?: string): string {
  if (giftMonths(cycle) || /admin/i.test(String(provider || ""))) return "Collected by admin";
  switch (provider) {
    case "flutterwave": return "Card / bank (Flutterwave)";
    case "nowpayments": return "Crypto (NOWPayments)";
    case "bachs": return "Card / bank (Bachs.io)";
    case "mtn_momo": return "MTN MoMo";
    case "paystack": return "Card (Paystack)";
    case "plan_credit": return "Credit for unused time";
    default: return provider ? provider : "Not available";
  }
}

export default function SubscriptionPage() {
  const {
    plan,
    planLabel,
    planTier,
    subscription,
    mongoUser,
    maxCredits,
    isUnlimited,
    isFreePlan,
    isOnTrial,
    trialEndsAt,
    loading: subLoading,
  } = useSubscription();

  const [cancellingChange, setCancellingChange] = useState(false);
  const [autoRenewBusy, setAutoRenewBusy] = useState(false);
  const [autoRenewMessage, setAutoRenewMessage] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  const [connectedDevices, setConnectedDevices] = useState<number | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDevices()
      .then((list) => { if (!cancelled) setConnectedDevices(Array.isArray(list) ? list.length : 0); })
      .catch(() => { if (!cancelled) setConnectedDevices(null); });
    return () => { cancelled = true; };
  }, []);

  const entitlements = planTier?.entitlements as PlanEntitlements | undefined;
  const creditsLeft = Math.max(0, mongoUser?.credits ?? 0);
  const creditsUsed = isUnlimited ? 0 : Math.max(0, maxCredits - creditsLeft);
  const usedPercent = !isUnlimited && maxCredits > 0 ? Math.min(100, Math.round((creditsUsed / maxCredits) * 100)) : 0;
  const currency = subscription?.currency || "USD";
  const cycle = subscription?.billingCycle;
  const gift = giftMonths(cycle);
  const isActive = subscription?.status === "active" || (!isFreePlan && !subscription);
  const isCancelling = subscription?.status === "cancelled";
  const isPastDue = subscription?.status === "past_due";
  const isOneTimePurchase = subscription?.purchaseKind === "one_time" || cycle === "lifetime";
  const renewalDate = isOneTimePurchase ? null : subscription?.nextBillingDate || subscription?.currentPeriodEnd;

  const statusLabel = isOnTrial ? "Trial" : isPastDue ? "Past due" : isCancelling ? "Cancels" : isFreePlan ? "Free" : isActive ? "Active" : "Inactive";
  const statusClass = isOnTrial || isCancelling
    ? "border-amber-200 bg-amber-50 text-amber-700"
    : isPastDue
      ? "border-red-200 bg-red-50 text-red-700"
      : isActive && !isFreePlan
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : "border-slate-200 bg-slate-50 text-slate-600";

  const planTerm = isOnTrial
    ? "Free trial"
    : isFreePlan
      ? "Free"
      : gift
        ? `${gift}-month gift`
        : isOneTimePurchase
          ? "One-time purchase"
          : cycle === "yearly"
            ? "Yearly"
            : cycle === "monthly"
              ? "Monthly"
              : "Not available";
  const planSubtitle = isOnTrial ? "Free trial" : isFreePlan ? "Free plan" : gift ? `${gift}-month gift plan` : `${planTerm} plan`;

  const currentCharge = isFreePlan
    ? "Free"
    : subscription?.price && subscription.price > 0
      ? isOneTimePurchase
        ? `${formatCurrency(subscription.price, currency)} one-time`
        : `${formatCurrency(subscription.price, currency)}/${cycle === "yearly" ? "yr" : "mo"}`
      : "Not available";

  // The price as a big number plus its unit, e.g. "₦86,395.94" and "/ year".
  const priceAmount = !isFreePlan && !isOnTrial && subscription?.price && subscription.price > 0 ? formatCurrency(subscription.price, currency) : null;
  const priceUnit = isOneTimePurchase ? "one-time" : cycle === "yearly" ? "/ year" : "/ month";

  const deviceLimit = entitlements?.devices ?? 1;
  const cloudGb = entitlements?.cloudStorageGB ?? 0;

  if (subLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6 p-6 pb-16 md:p-8">
        <CardSkeleton />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
        <CardSkeleton />
      </div>
    );
  }

  const presentation: Array<[string, boolean]> = [
    ["Bible & Scripture", true],
    ["Worship Lyrics", true],
    ["Media", true],
    ["Tickers", Boolean(entitlements?.tickers)],
    ["Countdowns", Boolean(entitlements?.countdowns)],
    ["Multiview", Boolean(entitlements?.multiview)],
  ];
  const aiTools: Array<[string, boolean]> = [
    ["AI Model Access", Boolean(entitlements?.aiFeatures)],
    ["Speech-to-Scripture", Boolean(entitlements?.speechToScripture)],
    ["Live Translation", Boolean(entitlements?.translation)],
    ["Sermon Export", Boolean(entitlements?.sermonExport)],
  ];
  const teamWorkflow: Array<[string, boolean]> = [
    ["Cloud Sync", Boolean(entitlements?.cloudSync)],
    ["Advanced Imports", Boolean(entitlements?.massImport)],
    ["EasyWorship Import", Boolean(entitlements?.easyWorshipImport)],
    ["ProPresenter Import", Boolean(entitlements?.proPresenterImport)],
    ["Android Scene Controller", Boolean(entitlements?.mobileControl)],
    ["API Access", Boolean(entitlements?.apiAccess)],
    ["Team Management", Boolean(entitlements?.teamManagement)],
    ["Campus Management", Boolean(entitlements?.campusManagement)],
  ];
  const allFeatures = [...presentation, ...aiTools, ...teamWorkflow];
  const includedCount = allFeatures.filter(([, on]) => on).length;

  const tools: Array<{ label: string; icon: typeof Music; value: number | undefined }> = [
    { label: "Songs", icon: Music, value: entitlements?.songs },
    { label: "Images & videos", icon: ImageIcon, value: entitlements?.images },
    { label: "Themes", icon: Palette, value: entitlements?.themes },
    { label: "Lower thirds", icon: Type, value: entitlements?.lowerThirds },
    { label: "Bible versions", icon: BookOpen, value: entitlements?.bibleVersions },
  ];
  const allToolsUnlimited = tools.every((tool) => tool.value === -1);

  const groups: Array<{ key: string; icon: LucideIcon; tint: Tint; title: string; items: Array<[string, boolean]> }> = [
    { key: "presentation", icon: Monitor, tint: "blue", title: "Presentation", items: presentation },
    { key: "ai", icon: Brain, tint: "purple", title: "AI & sermon tools", items: aiTools },
    { key: "team", icon: Users, tint: "green", title: "Team & workflow", items: teamWorkflow },
  ];
  const showRenewal = !isFreePlan && !isOnTrial && !gift && !isOneTimePurchase && !isCancelling && Boolean(renewalDate);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-4 pb-16 md:p-8">
      <h1 className="text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Your subscription</h1>

      {/* Past-due banner */}
      {isPastDue && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <p className="text-base font-semibold text-amber-900">Payment failed</p>
              <p className="text-sm text-amber-800">
                We couldn&apos;t process your {formatCurrency(subscription?.price ?? 0, currency)} {planLabel} renewal.
                {subscription?.gracePeriodEndsAt && <> {planLabel} stays available until {formatDate(subscription.gracePeriodEndsAt)}.</>}
              </p>
            </div>
          </div>
          <Link href="/billing" className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100">
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Retry payment
          </Link>
        </div>
      )}

      {/* Scheduled change banner */}
      {subscription?.pendingPlan &&
        subscription?.pendingChangeType &&
        subscription.pendingPlan.toLowerCase() !== (plan || "").toLowerCase() && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Calendar className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
            <p className="text-sm text-blue-900">
              Your plan changes to <strong className="capitalize">{subscription.pendingPlan}</strong>
              {subscription.pendingChangeEffectiveAt && <> on {formatDate(subscription.pendingChangeEffectiveAt)}</>}.
              Your current plan stays active until then.
            </p>
          </div>
          <button
            disabled={cancellingChange}
            onClick={async () => {
              setCancellingChange(true);
              try {
                const res = await fetch("/api/subscriptions", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "cancelPendingChange" }),
                });
                if (res.ok) window.location.reload();
                else setCancellingChange(false);
              } catch {
                setCancellingChange(false);
              }
            }}
            className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline disabled:opacity-50"
          >
            {cancellingChange && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {cancellingChange ? "Cancelling..." : "Cancel scheduled change"}
          </button>
        </div>
      )}

      {/* Current plan, with its renewal underneath */}
      <section aria-labelledby="plan-heading" className={`${CARD} p-6`}>
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-5">
            <IconTile icon={isOnTrial ? Clock : isFreePlan ? Zap : TrendingUp} tint="blue" size="lg" />
            <span className="hidden h-20 w-px bg-border-subtle sm:block" aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h2 id="plan-heading" className="text-3xl font-bold tracking-tight text-text-primary">{planLabel}</h2>
                <span className={`rounded-full border px-3 py-0.5 text-sm font-semibold ${statusClass}`}>{statusLabel}</span>
              </div>
              <p className="text-lg text-text-secondary">{planSubtitle}</p>
              {priceAmount ? (
                <p className="mt-1 flex flex-wrap items-baseline gap-2">
                  <span className="text-3xl font-bold tracking-tight text-text-primary">{priceAmount}</span>
                  <span className="text-lg text-text-muted">{priceUnit}</span>
                </p>
              ) : isOnTrial && trialEndsAt ? (
                <p className="mt-1 text-base font-medium text-amber-700">Trial ends {formatDate(trialEndsAt.toISOString())}</p>
              ) : renewalDate && !isFreePlan ? (
                <p className="mt-1 text-base text-text-muted">{isCancelling || gift || !subscription?.autoRenew ? "Plan ends" : "Renews"} {formatDate(renewalDate)}</p>
              ) : null}
            </div>
          </div>
          <Link
            href="/subscription/plans"
            className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-blue px-6 text-lg font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          >
            {isFreePlan || isOnTrial ? "Choose a plan" : "Change plan"}
            <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>

        {/* Renewal: pay again, or opt in to automatic renewal. Turning it off is always one click. */}
        {showRenewal && renewalDate && (
          <div className="mt-5 flex flex-col justify-between gap-4 border-t border-border-subtle pt-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <RefreshCw className="h-9 w-9 shrink-0 text-brand-blue" strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden h-12 w-px bg-border-subtle sm:block" aria-hidden="true" />
              <div className="min-w-0">
                {subscription?.autoRenew ? (
                  <>
                    <h3 className="text-xl font-bold tracking-tight text-text-primary">Automatic renewal is on</h3>
                    <p className="text-base text-text-muted">Next payment {formatDate(renewalDate)}</p>
                  </>
                ) : (
                  <>
                    <h3 className="text-xl font-bold tracking-tight text-text-primary">Your plan ends on {formatDate(renewalDate)}</h3>
                    <p className="max-w-xl text-base text-text-muted">
                      Nothing is charged automatically. Renew before then to keep your plan.
                      {subscription?.hasSavedCard
                        ? " You can also let us renew it for you with your saved card."
                        : " Pay with a card on Paystack and your card is saved, so you can choose automatic renewal next time."}
                    </p>
                  </>
                )}
                {autoRenewMessage && (
                  <p role="status" className={`mt-1 text-sm font-medium ${autoRenewMessage.type === "error" ? "text-red-700" : "text-emerald-700"}`}>
                    {autoRenewMessage.text}
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              {!subscription?.autoRenew && (
                <Link
                  href={`/subscription/plans?checkout=${encodeURIComponent((plan || "").toLowerCase())}&billingCycle=${cycle === "yearly" ? "yearly" : "monthly"}&renew=1`}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-brand-blue px-5 text-base font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" /> Renew now
                </Link>
              )}
              {(subscription?.autoRenew || subscription?.hasSavedCard) && (
                <button
                  disabled={autoRenewBusy}
                  onClick={async () => {
                    setAutoRenewBusy(true);
                    setAutoRenewMessage(null);
                    try {
                      const res = await fetch("/api/subscriptions", {
                        method: "POST",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "setAutoRenew", enabled: !subscription?.autoRenew }),
                      });
                      const body = await res.json().catch(() => ({}));
                      if (res.ok) {
                        window.location.reload();
                        return;
                      }
                      setAutoRenewMessage({ type: "error", text: body.error || "Could not change automatic renewal. Please try again." });
                    } catch {
                      setAutoRenewMessage({ type: "error", text: "Could not reach the server. Please try again." });
                    }
                    setAutoRenewBusy(false);
                  }}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border-2 border-brand-blue bg-surface px-5 text-base font-semibold text-brand-blue transition-colors hover:bg-brand-blue-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:opacity-50"
                >
                  {autoRenewBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {subscription?.autoRenew ? "Turn off auto-renewal" : "Turn on auto-renewal"}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Usage */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard icon={Zap} tint="amber" title="AI credits">
          {isUnlimited ? (
            <p className="text-3xl font-bold tracking-tight text-text-primary">Unlimited</p>
          ) : (
            <>
              <p className="text-text-primary">
                <span className="text-3xl font-bold tracking-tight">{creditsLeft.toLocaleString()}</span>{" "}
                <span className="text-lg text-text-secondary">remaining</span>
              </p>
              <p className="mt-1 text-sm text-text-muted">{creditsUsed.toLocaleString()} of {maxCredits.toLocaleString()} used this month</p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-elevated" role="img" aria-label={`${usedPercent}% used`}>
                <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(usedPercent, usedPercent > 0 ? 3 : 0)}%` }} />
              </div>
            </>
          )}
          <CardLink href="/credits">View usage</CardLink>
        </StatCard>

        <StatCard icon={Monitor} tint="green" title="Devices">
          <p className="text-text-primary">
            <span className="text-3xl font-bold tracking-tight">
              {connectedDevices ?? "—"} of {deviceLimit === -1 ? "∞" : deviceLimit}
            </span>{" "}
            <span className="text-lg text-text-secondary">connected</span>
          </p>
          {deviceLimit > 0 && deviceLimit <= 20 && (
            <div className="mt-3 flex gap-1.5" aria-hidden="true">
              {Array.from({ length: deviceLimit }, (_, i) => (
                <span key={i} className={`h-4 flex-1 rounded ${i < (connectedDevices ?? 0) ? "bg-emerald-500" : "bg-elevated"}`} />
              ))}
            </div>
          )}
          <CardLink href="/devices">Manage devices</CardLink>
        </StatCard>

        <StatCard icon={Cloud} tint="blue" title="Cloud storage">
          <p className="text-3xl font-bold tracking-tight text-text-primary">
            {cloudGb === -1 ? "Unlimited" : cloudGb > 0 ? `${cloudGb} GB` : "Not included"}
          </p>
          <p className="text-lg text-text-secondary">{cloudGb !== 0 ? "Included in your plan" : "Upgrade to store media in the cloud"}</p>
        </StatCard>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          {/* Included features: one row per group, opens to list them */}
          <section aria-labelledby="included-heading" className={`${CARD} p-6`}>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 id="included-heading" className="text-2xl font-bold tracking-tight text-text-primary">Included with {planLabel}</h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-sm font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {includedCount === allFeatures.length ? "All included" : `${includedCount} of ${allFeatures.length} included`}
              </span>
            </div>
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
              {groups.map((group) => {
                const open = openGroup === group.key;
                return (
                  <li key={group.key}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenGroup(open ? null : group.key)}
                      className="flex w-full items-center gap-4 px-3 py-2.5 text-left hover:bg-elevated focus-visible:outline-2 focus-visible:outline-brand-blue"
                    >
                      <IconTile icon={group.icon} tint={group.tint} size="sm" />
                      <span className="flex-1 text-lg font-semibold text-text-primary">{group.title}</span>
                      <ChevronRight className={`h-5 w-5 text-text-secondary transition-transform ${open ? "rotate-90" : ""}`} aria-hidden="true" />
                    </button>
                    {open && (
                      <ul className="grid gap-x-6 gap-y-2 px-3 pb-4 pl-[4.5rem] sm:grid-cols-2">
                        {group.items.map(([label, included]) => (
                          <li key={label} className={`flex items-center gap-2.5 text-base ${included ? "text-text-primary" : "text-text-muted"}`}>
                            {included ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="Included" /> : <Minus className="h-5 w-5 shrink-0 text-text-muted" aria-label="Not included" />}
                            {label}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Creative tools */}
          <section aria-labelledby="tools-heading" className={`${CARD} px-6 py-5`}>
            <h2 id="tools-heading" className="mb-2 text-2xl font-bold tracking-tight text-text-primary">{allToolsUnlimited ? "Unlimited creative tools" : "Creative tools"}</h2>
            <ul className="divide-y divide-border-subtle">
              {tools.map(({ label, icon: Icon, value }) => (
                <li key={label} className="flex items-center justify-between py-3">
                  <span className="flex items-center gap-4 text-base text-text-primary">
                    <Icon className="h-6 w-6 text-text-secondary" aria-hidden="true" /> {label}
                  </span>
                  <span className="flex items-center gap-2 text-base text-text-secondary">
                    {value === -1 ? (
                      <>
                        <InfinityIcon className="h-6 w-6 text-brand-blue" aria-hidden="true" />
                        <span className="sr-only">Unlimited</span>
                      </>
                    ) : value == null ? (
                      "—"
                    ) : (
                      `Up to ${value.toLocaleString()}`
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-4">
          {/* Billing details */}
          <section aria-labelledby="billing-heading" className={CARD}>
            <div className="flex items-center gap-3 px-6 py-5">
              <CreditCard className="h-7 w-7 text-brand-blue" aria-hidden="true" />
              <h2 id="billing-heading" className="text-2xl font-bold tracking-tight text-text-primary">Billing details</h2>
            </div>
            <dl>
              <DetailRow label="Current charge" value={currentCharge} />
              <DetailRow label="Next payment" value={isFreePlan ? "None" : gift || isOneTimePurchase ? "No renewal" : renewalDate ? formatDate(renewalDate) : "Not available"} />
              <DetailRow label="Plan term" value={planTerm} />
              <DetailRow label="Payment method" value={isFreePlan ? "None" : paymentMethodLabel(subscription?.paymentProvider, cycle)} />
            </dl>
            <div className="px-6 pb-6 pt-4">
              <Link
                href="/billing"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-lg font-semibold text-text-primary transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
              >
                <Settings className="h-5 w-5" aria-hidden="true" /> Manage billing
              </Link>
            </div>
          </section>

          {/* Recent activity */}
          <section aria-labelledby="activity-heading" className={`${CARD} flex flex-col`}>
            <div className="flex items-center gap-3 px-6 pt-5">
              <Clock className="h-7 w-7 text-brand-blue" aria-hidden="true" />
              <h2 id="activity-heading" className="text-2xl font-bold tracking-tight text-text-primary">Recent activity</h2>
            </div>
            <ul className="space-y-3 px-6 py-4">
              {subscription?.previousPlan && (
                <ActivityItem title="Plan changed" detail={`${subscription.previousPlan} → ${planLabel}`} date={subscription.updatedAt ? formatDate(subscription.updatedAt) : ""} />
              )}
              {subscription?.currentPeriodStart ? (
                <ActivityItem title="Subscription activated" detail={`${planLabel} plan`} date={formatDate(subscription.currentPeriodStart)} />
              ) : (
                !subscription?.previousPlan && <li className="text-base text-text-muted">No recent activity</li>
              )}
            </ul>
            <div className="mt-auto flex items-center justify-between border-t border-border-subtle px-6 py-4 text-base">
              <span className="text-text-secondary">Need help with your plan?</span>
              <Link href="/support" className="inline-flex items-center gap-1.5 py-1 font-semibold text-brand-blue hover:underline">
                Contact support <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

const CARD = "rounded-xl border border-border-subtle bg-surface shadow-xs";

type Tint = "blue" | "purple" | "green" | "amber";
const TINT: Record<Tint, string> = {
  blue: "bg-brand-blue-tint text-brand-blue",
  purple: "bg-brand-purple/10 text-brand-purple",
  green: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
};

function IconTile({ icon: Icon, tint, size = "md" }: { icon: LucideIcon; tint: Tint; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "h-20 w-20 rounded-xl" : size === "md" ? "h-14 w-14 rounded-lg" : "h-11 w-11 rounded-lg";
  const glyph = size === "lg" ? "h-10 w-10" : size === "md" ? "h-7 w-7" : "h-6 w-6";
  return (
    <span className={`flex shrink-0 items-center justify-center ${box} ${TINT[tint]}`} aria-hidden="true">
      <Icon className={glyph} />
    </span>
  );
}

function StatCard({ icon, tint, title, children }: { icon: LucideIcon; tint: Tint; title: string; children: React.ReactNode }) {
  return (
    <section className={`${CARD} flex gap-4 p-5`}>
      <IconTile icon={icon} tint={tint} size="md" />
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="text-lg font-semibold text-text-primary">{title}</h3>
        {children}
      </div>
    </section>
  );
}

function CardLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="mt-auto inline-flex items-center gap-1.5 pt-3 text-base font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-brand-blue">
      {children} <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="mx-6 flex items-center justify-between border-t border-border-subtle py-3.5 text-base">
      <dt className="text-text-secondary">{label}</dt>
      <dd className="text-right font-semibold text-text-primary">{value}</dd>
    </div>
  );
}

function ActivityItem({ title, detail, date }: { title: string; detail: string; date: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-2 h-3 w-3 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-lg font-semibold text-text-primary">{title}</p>
        <p className="text-base capitalize text-text-secondary">{detail}</p>
      </div>
      <span className="shrink-0 text-base text-text-secondary">{date}</span>
    </li>
  );
}
