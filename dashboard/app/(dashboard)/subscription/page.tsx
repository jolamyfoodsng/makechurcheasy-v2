"use client";

import { dateLocale } from "@/i18n/translate";
import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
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
    return new Date(iso).toLocaleDateString(dateLocale(), { month: "short", day: "numeric", year: "numeric" });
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

function paymentMethodLabel(say: Translate, provider?: string, cycle?: string): string {
  if (giftMonths(cycle) || /admin/i.test(String(provider || ""))) return say("ui.collectedByAdmin");
  switch (provider) {
    case "flutterwave": return say("ui.cardBankFlutterwave");
    case "nowpayments": return say("ui.cryptoNowpayments");
    case "bachs": return say("ui.cardBankBachsIo");
    case "mtn_momo": return say("ui.mtnMomo");
    case "paystack": return say("ui.cardPaystack");
    case "plan_credit": return say("ui.creditForUnusedTime");
    default: return provider ? provider : say("ui.notAvailable");
  }
}

export default function SubscriptionPage() {
  const say = useTranslations();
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

  const statusLabel = isOnTrial ? say("ui.trial2") : isPastDue ? say("ui.pastDue") : isCancelling ? say("ui.cancels") : isFreePlan ? say("ui.free") : isActive ? say("ui.active") : say("ui.inactive");
  const statusClass = isOnTrial || isCancelling
    ? "border-amber-200 bg-amber-50 text-amber-700"
    : isPastDue
      ? "border-red-200 bg-red-50 text-red-700"
      : isActive && !isFreePlan
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : "border-slate-200 bg-slate-50 text-slate-600";

  const planTerm = isOnTrial
    ? say("ui.freeTrial2")
    : isFreePlan
      ? say("ui.free")
      : gift
        ? say("ui.monthGift", { gift })
        : isOneTimePurchase
          ? say("ui.oneTimePurchase")
          : cycle === "yearly"
            ? say("ui.yearly")
            : cycle === "monthly"
              ? say("ui.monthly")
              : say("ui.notAvailable");
  const planSubtitle = isOnTrial ? say("ui.freeTrial2") : isFreePlan ? say("ui.freePlan2") : gift ? say("ui.monthGiftPlan", { gift }) : say("ui.plan6", { planTerm });

  const currentCharge = isFreePlan
    ? say("ui.free")
    : subscription?.price && subscription.price > 0
      ? isOneTimePurchase
        ? say("ui.oneTime", { value: formatCurrency(subscription.price, currency) })
        : `${formatCurrency(subscription.price, currency)}/${cycle === "yearly" ? "yr" : "mo"}`
      : say("ui.notAvailable");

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
    [say("ui.bibleScripture"), true],
    [say("ui.worshipLyrics"), true],
    [say("ui.media"), true],
    [say("ui.tickersTool"), Boolean(entitlements?.tickers)],
    [say("ui.countdowns"), Boolean(entitlements?.countdowns)],
    ["Multi-View", true],
  ];
  const aiTools: Array<[string, boolean]> = [
    [say("ui.aiModelAccess"), Boolean(entitlements?.aiFeatures)],
    ["Speech-to-Scripture", Boolean(entitlements?.speechToScripture)],
    [say("ui.liveTranslation"), Boolean(entitlements?.translation)],
    [say("ui.sermonExport"), Boolean(entitlements?.sermonExport)],
  ];
  const teamWorkflow: Array<[string, boolean]> = [
    [say("ui.cloudSync"), Boolean(entitlements?.cloudSync)],
    [say("ui.advancedImports"), Boolean(entitlements?.massImport)],
    [say("ui.easyworshipImport2"), Boolean(entitlements?.easyWorshipImport)],
    [say("ui.propresenterImport"), Boolean(entitlements?.proPresenterImport)],
    [say("ui.androidSceneController"), Boolean(entitlements?.mobileControl)],
    [say("ui.apiAccess"), Boolean(entitlements?.apiAccess)],
    [say("ui.teamManagement"), Boolean(entitlements?.teamManagement)],
    [say("ui.campusManagement"), Boolean(entitlements?.campusManagement)],
  ];
  const allFeatures = [...presentation, ...aiTools, ...teamWorkflow];
  const includedCount = allFeatures.filter(([, on]) => on).length;

  const tools: Array<{ label: string; icon: typeof Music; value: number | undefined }> = [
    { label: say("ui.songs2"), icon: Music, value: entitlements?.songs },
    { label: say("ui.imagesVideos"), icon: ImageIcon, value: entitlements?.images },
    { label: say("ui.themes2"), icon: Palette, value: entitlements?.themes },
    { label: say("ui.lowerThirds"), icon: Type, value: entitlements?.lowerThirds },
    { label: say("ui.bibleVersions"), icon: BookOpen, value: entitlements?.bibleVersions },
  ];
  const allToolsUnlimited = tools.every((tool) => tool.value === -1);

  const groups: Array<{ key: string; icon: LucideIcon; tint: Tint; title: string; items: Array<[string, boolean]> }> = [
    { key: "presentation", icon: Monitor, tint: "blue", title: say("ui.presentation"), items: presentation },
    { key: "ai", icon: Brain, tint: "purple", title: say("ui.aiSermonTools"), items: aiTools },
    { key: "team", icon: Users, tint: "green", title: say("ui.teamWorkflow"), items: teamWorkflow },
  ];
  const showRenewal = !isFreePlan && !isOnTrial && !gift && !isOneTimePurchase && !isCancelling && Boolean(renewalDate);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-4 pb-16 md:p-8">
      <h1 className="text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">{say("ui.yourSubscription")}</h1>

      {/* Past-due banner */}
      {isPastDue && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <p className="text-base font-semibold text-amber-900">{say("ui.paymentFailed")}</p>
              <p className="text-sm text-amber-800">
                {say("ui.weCouldnTProcessYourRenewal", { value: formatCurrency(subscription?.price ?? 0, currency), planLabel })}
                {subscription?.gracePeriodEndsAt && <> {say("ui.staysAvailableUntil", { planLabel, value: formatDate(subscription.gracePeriodEndsAt) })}</>}
              </p>
            </div>
          </div>
          <Link href="/billing" className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100">
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> {say("ui.retryPayment2")}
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
              {say.rich("ui.yourPlanChangesTo", { pendingPlan: subscription.pendingPlan, c1: (chunks) => <strong className="capitalize">{chunks}</strong> })}
              {subscription.pendingChangeEffectiveAt && <> {say("ui.on2", { value: formatDate(subscription.pendingChangeEffectiveAt) })}</>}{say("ui.yourCurrentPlanStaysActiveUntilThen")}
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
            {cancellingChange ? "Cancelling..." : say("ui.cancelScheduledChange")}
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
                <p className="mt-1 text-base font-medium text-amber-700">{say("ui.trialEnds", { value: formatDate(trialEndsAt.toISOString()) })}</p>
              ) : renewalDate && !isFreePlan ? (
                <p className="mt-1 text-base text-text-muted">{isCancelling || gift || !subscription?.autoRenew ? say("ui.planEnds") : say("ui.renews")} {formatDate(renewalDate)}</p>
              ) : null}
            </div>
          </div>
          <Link
            href="/subscription/plans"
            className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-blue px-6 text-lg font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          >
            {isFreePlan || isOnTrial ? say("ui.chooseAPlan") : say("ui.changePlan")}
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
                    <h3 className="text-xl font-bold tracking-tight text-text-primary">{say("ui.automaticRenewalIsOn")}</h3>
                    <p className="text-base text-text-muted">{say("ui.nextPayment", { renewalDate: formatDate(renewalDate) })}</p>
                  </>
                ) : (
                  <>
                    <h3 className="text-xl font-bold tracking-tight text-text-primary">{say("ui.yourPlanEndsOn", { renewalDate: formatDate(renewalDate) })}</h3>
                    <p className="max-w-xl text-base text-text-muted">
                      {say("ui.nothingIsChargedAutomaticallyRenewBeforeThen", { value: subscription?.hasSavedCard
                        ? ` ${say("ui.youCanAlsoLetUsRenewIt")}`
                        : ` ${say("ui.payWithACardOnPaystackAnd")}` })}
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
                  <RefreshCw className="h-4 w-4" aria-hidden="true" /> {say("ui.renewNow")}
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
                      setAutoRenewMessage({ type: "error", text: body.error || say("ui.couldNotChangeAutomaticRenewalPleaseTry") });
                    } catch {
                      setAutoRenewMessage({ type: "error", text: say("ui.couldNotReachTheServerPleaseTry") });
                    }
                    setAutoRenewBusy(false);
                  }}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border-2 border-brand-blue bg-surface px-5 text-base font-semibold text-brand-blue transition-colors hover:bg-brand-blue-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:opacity-50"
                >
                  {autoRenewBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {subscription?.autoRenew ? say("ui.turnOffAutoRenewal") : say("ui.turnOnAutoRenewal")}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Usage */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard icon={Zap} tint="amber" title={say("ui.aiCredits")}>
          {isUnlimited ? (
            <p className="text-3xl font-bold tracking-tight text-text-primary">{say("ui.unlimited")}</p>
          ) : (
            <>
              <p className="text-text-primary">
                <span className="text-3xl font-bold tracking-tight">{creditsLeft.toLocaleString()}</span>{" "}
                <span className="text-lg text-text-secondary">{say("ui.remaining")}</span>
              </p>
              <p className="mt-1 text-sm text-text-muted">{say("ui.ofUsedThisMonth", { value: creditsUsed.toLocaleString(), value2: maxCredits.toLocaleString() })}</p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-elevated" role="img" aria-label={`${usedPercent}% used`}>
                <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(usedPercent, usedPercent > 0 ? 3 : 0)}%` }} />
              </div>
            </>
          )}
          <CardLink href="/credits">{say("ui.viewUsage")}</CardLink>
        </StatCard>

        <StatCard icon={Monitor} tint="green" title={say("ui.devices")}>
          <p className="text-text-primary">
            <span className="text-3xl font-bold tracking-tight">
              {say("ui.of2", { value: connectedDevices ?? "—", value2: deviceLimit === -1 ? "∞" : deviceLimit })}
            </span>{" "}
            <span className="text-lg text-text-secondary">{say("ui.connected2")}</span>
          </p>
          {deviceLimit > 0 && deviceLimit <= 20 && (
            <div className="mt-3 flex gap-1.5" aria-hidden="true">
              {Array.from({ length: deviceLimit }, (_, i) => (
                <span key={i} className={`h-4 flex-1 rounded ${i < (connectedDevices ?? 0) ? "bg-emerald-500" : "bg-elevated"}`} />
              ))}
            </div>
          )}
          <CardLink href="/devices">{say("ui.manageDevices")}</CardLink>
        </StatCard>

        <StatCard icon={Cloud} tint="blue" title={say("ui.cloudStorage")}>
          <p className="text-3xl font-bold tracking-tight text-text-primary">
            {cloudGb === -1 ? say("ui.unlimited") : cloudGb > 0 ? `${cloudGb} GB` : say("ui.notIncluded")}
          </p>
          <p className="text-lg text-text-secondary">{cloudGb !== 0 ? say("ui.includedInYourPlan") : say("ui.upgradeToStoreMediaInTheCloud")}</p>
        </StatCard>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          {/* Included features: one row per group, opens to list them */}
          <section aria-labelledby="included-heading" className={`${CARD} p-6`}>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 id="included-heading" className="text-2xl font-bold tracking-tight text-text-primary">{say("ui.includedWith", { planLabel })}</h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-sm font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {includedCount === allFeatures.length ? say("ui.allIncluded") : say("ui.ofIncluded", { includedCount, count: allFeatures.length })}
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
                            {included ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label={say("ui.included")} /> : <Minus className="h-5 w-5 shrink-0 text-text-muted" aria-label={say("ui.notIncluded")} />}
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
            <h2 id="tools-heading" className="mb-2 text-2xl font-bold tracking-tight text-text-primary">{allToolsUnlimited ? say("ui.unlimitedCreativeTools") : say("ui.creativeTools")}</h2>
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
                        <span className="sr-only">{say("ui.unlimited")}</span>
                      </>
                    ) : value == null ? (
                      "—"
                    ) : (
                      say("ui.upTo", { value: value.toLocaleString() })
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
              <h2 id="billing-heading" className="text-2xl font-bold tracking-tight text-text-primary">{say("ui.billingDetails")}</h2>
            </div>
            <dl>
              <DetailRow label={say("ui.currentCharge")} value={currentCharge} />
              <DetailRow label={say("ui.nextPayment2")} value={isFreePlan ? say("ui.none") : gift || isOneTimePurchase ? say("ui.noRenewal") : renewalDate ? formatDate(renewalDate) : say("ui.notAvailable")} />
              <DetailRow label={say("ui.planTerm")} value={planTerm} />
              <DetailRow label={say("ui.paymentMethod2")} value={isFreePlan ? say("ui.none") : paymentMethodLabel(say, subscription?.paymentProvider, cycle)} />
            </dl>
            <div className="px-6 pb-6 pt-4">
              <Link
                href="/billing"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-lg font-semibold text-text-primary transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
              >
                <Settings className="h-5 w-5" aria-hidden="true" /> {say("ui.manageBilling")}
              </Link>
            </div>
          </section>

          {/* Recent activity */}
          <section aria-labelledby="activity-heading" className={`${CARD} flex flex-col`}>
            <div className="flex items-center gap-3 px-6 pt-5">
              <Clock className="h-7 w-7 text-brand-blue" aria-hidden="true" />
              <h2 id="activity-heading" className="text-2xl font-bold tracking-tight text-text-primary">{say("ui.recentActivity")}</h2>
            </div>
            <ul className="space-y-3 px-6 py-4">
              {subscription?.previousPlan && (
                <ActivityItem title={say("ui.planChanged")} detail={`${subscription.previousPlan} → ${planLabel}`} date={subscription.updatedAt ? formatDate(subscription.updatedAt) : ""} />
              )}
              {subscription?.currentPeriodStart ? (
                <ActivityItem title={say("ui.subscriptionActivated")} detail={say("ui.plan5", { planLabel })} date={formatDate(subscription.currentPeriodStart)} />
              ) : (
                !subscription?.previousPlan && <li className="text-base text-text-muted">{say("ui.noRecentActivity")}</li>
              )}
            </ul>
            <div className="mt-auto flex items-center justify-between border-t border-border-subtle px-6 py-4 text-base">
              <span className="text-text-secondary">{say("ui.needHelpWithYourPlan")}</span>
              <Link href="/support" className="inline-flex items-center gap-1.5 py-1 font-semibold text-brand-blue hover:underline">
                {say("ui.contactSupport")} <ArrowRight className="h-4 w-4" aria-hidden="true" />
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
