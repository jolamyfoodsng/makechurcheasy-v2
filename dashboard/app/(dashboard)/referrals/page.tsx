"use client";

import { dateLocale } from "@/i18n/translate";
import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Gift,
  Loader2,
  Mail,
  MessageCircle,
  Percent,
  Send,
  UserPlus,
  Users,
} from "lucide-react";
import { Button, CardSkeleton, EmptyState } from "@/components/ui";
import { DiscountStrip } from "@/components/DiscountBanner";
import {
  getReferrals,
  applyReferralCode as apiApplyReferralCode,
  type ReferralDashboardData,
  type ReferralListItem,
} from "@/lib/api";

/* Shared looks for this page. Colours come from the theme tokens in globals.css. */
const CARD = "rounded-xl border border-border-subtle bg-surface shadow-xs";
const BTN_PRIMARY =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-brand-blue px-5 text-base font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
const BTN_OUTLINE =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-border bg-surface px-5 text-base font-semibold text-text-primary transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";

function formatDate(value: string | null): string {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleDateString(dateLocale(), {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return value;
  }
}

function referralName(say: Translate, referral: ReferralListItem): string {
  return (
    referral.referredUser?.name ||
    referral.referredUser?.churchName ||
    referral.referredUser?.email ||
    say("ui.churchPartner")
  );
}

export default function ReferralsPage() {
  const say = useTranslations();
  const [data, setData] = useState<ReferralDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [showSponsor, setShowSponsor] = useState(false);

  // New User referral code redemption state
  const [inputCode, setInputCode] = useState("");
  const [applyingCode, setApplyingCode] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [applySuccess, setApplySuccess] = useState("");

  const loadData = async () => {
    try {
      setError("");
      const result = await getReferrals();
      setData(result);
    } catch (err: any) {
      setError(err?.message || say("ui.failedToLoadReferrals"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const shareLink = useMemo(() => {
    if (!data?.code) return "";
    const origin = typeof window !== "undefined" ? window.location.origin : "https://makechurcheazy.com";
    return `${origin}/signup?ref=${encodeURIComponent(data.code)}`;
  }, [data?.code]);

  async function copyValue(value: string, kind: "code" | "link") {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError(say("ui.couldNotCopyAutomaticallyPleaseSelectAnd"));
    }
  }

  async function handleApplyCode(e: React.FormEvent) {
    e.preventDefault();
    const clean = inputCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!clean) return;

    setApplyingCode(true);
    setApplyError("");
    setApplySuccess("");

    try {
      const res = await apiApplyReferralCode(clean);
      if (res.alreadyApplied) {
        setApplySuccess(say("ui.referralCodeWasAlreadyAppliedToYour"));
      } else {
        setApplySuccess(say("ui.referralCodeAppliedSuccessfullyBonusCreditsHave", { clean }));
      }
      setInputCode("");
      await loadData();
    } catch (err: any) {
      setApplyError(err?.message || say("ui.couldNotApplyReferralCodePleaseCheck"));
    } finally {
      setApplyingCode(false);
    }
  }

  const shareMessage = useMemo(() => {
    return say("ui.weUseMakechurcheazyForSundayServicePresentation", { shareLink });
  }, [shareLink]);

  const whatsappUrl = useMemo(() => {
    return `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
  }, [shareMessage]);

  const mailtoUrl = useMemo(() => {
    return `mailto:?subject=${encodeURIComponent(say("ui.joinMakechurcheazyForChurchPresentations"))}&body=${encodeURIComponent(shareMessage)}`;
  }, [shareMessage]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6 p-6 pb-16 md:p-8">
        <CardSkeleton />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <CardSkeleton />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="mx-auto w-full max-w-4xl p-6 md:p-8">
        <EmptyState
          icon={<Gift className="h-10 w-10 text-slate-400" />}
          title={say("ui.referralsCouldNotLoad")}
          description={error}
          action={
            <Button onClick={() => loadData()} variant="secondary">
              {say("ui.tryAgain2")}
            </Button>
          }
        />
      </div>
    );
  }

  const stats = [
    { label: say("ui.totalSignups"), value: String(data?.stats.totalSignups ?? 0), icon: Users, tile: "bg-brand-blue-tint text-brand-blue", number: "text-text-primary" },
    { label: say("ui.paidReferrals"), value: String(data?.stats.paidSignups ?? 0), icon: CheckCircle2, tile: "bg-emerald-50 text-emerald-600", number: "text-emerald-700" },
    { label: say("ui.pending"), value: String(data?.stats.pendingSignups ?? 0), icon: Clock, tile: "bg-amber-50 text-amber-600", number: "text-amber-600" },
    { label: say("ui.conversion"), value: `${data?.stats.conversionRate ?? 0}%`, icon: Percent, tile: "bg-brand-purple/10 text-brand-purple", number: "text-brand-purple" },
  ];
  const steps = [say("ui.shareYourLink"), say("ui.aChurchSignsUp"), say("ui.earnCreditsWhenTheyUpgrade")];
  const recordCount = data?.referrals.length || 0;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 pb-16 md:p-8">
      <header>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">{say("ui.referralsInvitations")}</h1>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {say("ui.partnerProgramActive")}
          </span>
        </div>
        <p className="mt-1 text-base text-text-muted">{say("ui.earnBonusAiCreditsWhenAChurch")}</p>
      </header>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      {/* Invite a church */}
      <section aria-labelledby="invite-heading" className="relative overflow-hidden rounded-2xl border border-brand-blue/15 bg-brand-blue-tint p-6 sm:p-8">
        <div className="relative max-w-xl">
          <h2 id="invite-heading" className="text-3xl font-bold tracking-tight text-text-primary">{say("ui.inviteAChurch")}</h2>
          <p className="mt-4 text-base text-text-secondary">{say("ui.yourReferralCode")}</p>
          <div className="mt-2 inline-flex min-h-[56px] items-center justify-between gap-6 rounded-lg border border-border-subtle bg-surface px-5">
            <span className="font-mono text-2xl font-bold tracking-widest text-text-primary">{data?.code}</span>
            <button
              type="button"
              onClick={() => data?.code && copyValue(data.code, "code")}
              aria-label={say("ui.copyReferralCode")}
              className="flex h-9 w-9 items-center justify-center rounded-md text-text-secondary hover:bg-elevated focus-visible:outline-2 focus-visible:outline-brand-blue"
            >
              {copied === "code" ? <Check className="h-5 w-5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={() => shareLink && copyValue(shareLink, "link")} className={BTN_PRIMARY}>
              {copied === "link" ? <Check className="h-5 w-5" aria-hidden="true" /> : <Copy className="h-5 w-5" aria-hidden="true" />}
              {copied === "link" ? say("ui.linkCopied") : say("ui.copyInviteLink")}
            </button>
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={BTN_OUTLINE}>
              <MessageCircle className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              WhatsApp
            </a>
            <a href={mailtoUrl} className={BTN_OUTLINE}>
              <Mail className="h-5 w-5" aria-hidden="true" />
              {say("ui.email")}
            </a>
          </div>
        </div>

        {/* The gift picture on the right. Decorative only. */}
        <div className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 lg:block" aria-hidden="true">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/referrals/gift.webp"
              alt=""
              width={224}
              height={224}
              loading="lazy"
              className="h-44 w-44 object-contain drop-shadow-lg xl:h-56 xl:w-56"
            />
            <Send className="absolute -right-4 -top-6 h-10 w-10 -rotate-12 text-brand-blue/60" strokeWidth={1.25} />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-heading" className={`${CARD} p-5 sm:p-6`}>
        <h2 id="how-heading" className="text-xl font-bold tracking-tight text-text-primary">{say("ui.howItWorks")}</h2>
        <ol className="mt-4 flex flex-col gap-4 md:flex-row md:items-center">
          {steps.map((step, index) => (
            <li key={step} className="flex items-center gap-3 md:flex-1 md:last:flex-none">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-blue text-base font-bold text-white">{index + 1}</span>
              <span className="text-lg text-text-primary">{step}</span>
              {index < steps.length - 1 && <span className="mx-3 hidden h-px flex-1 bg-border md:block" aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </section>

      {/* Numbers */}
      <section aria-label={say("ui.referralNumbers")}>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map(({ label, value, icon: Icon, tile, number }) => (
            <div key={label} className={`${CARD} flex items-center gap-4 p-5`}>
              <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-lg ${tile}`} aria-hidden="true">
                <Icon className="h-7 w-7" />
              </span>
              <div className="min-w-0">
                <dt className="text-base text-text-secondary">{label}</dt>
                <dd className={`text-4xl font-bold tracking-tight ${number}`}>{value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      {/* Referral activity */}
      <section aria-labelledby="activity-heading" className={`${CARD} overflow-hidden`}>
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle p-5 sm:px-6">
          <div>
            <h2 id="activity-heading" className="text-xl font-bold tracking-tight text-text-primary">{say("ui.referralActivity")}</h2>
            <p className="mt-0.5 text-base text-text-muted">{say("ui.liveStatusOfChurchesThatJoinedThrough")}</p>
          </div>
          <span className="shrink-0 rounded-full bg-elevated px-3 py-1 text-sm font-medium text-text-secondary">
            {recordCount} {recordCount === 1 ? "record" : "records"}
          </span>
        </div>

        {recordCount > 0 && data ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-elevated/60 text-sm font-semibold text-text-secondary">
                <tr>
                  <th scope="col" className="px-6 py-3">{say("ui.church")}</th>
                  <th scope="col" className="px-4 py-3">{say("ui.status")}</th>
                  <th scope="col" className="px-4 py-3">{say("ui.signedUp")}</th>
                  <th scope="col" className="px-4 py-3">{say("ui.paid")}</th>
                  <th scope="col" className="px-6 py-3 text-right">{say("ui.plan4")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-text-secondary">
                {data.referrals.map((referral) => (
                  <tr key={referral.id} className="hover:bg-elevated/50">
                    <td className="px-6 py-3.5">
                      <div className="text-base font-semibold text-text-primary">{referralName(say, referral)}</div>
                      <div className="text-sm text-text-muted">
                        {referral.referredUser?.churchName
                          ? `${referral.referredUser.churchName} • ${referral.referredUser.email || ""}`
                          : referral.referredUser?.email || say("ui.accountCreated")}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {referral.status === "paid" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          {say("ui.paid")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-700">{say("ui.signedUp")}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">{formatDate(referral.createdAt)}</td>
                    <td className="whitespace-nowrap px-4 py-3.5">{referral.paidAt ? formatDate(referral.paidAt) : "—"}</td>
                    <td className="whitespace-nowrap px-6 py-3.5 text-right">
                      <span className="inline-flex items-center rounded bg-elevated px-2 py-0.5 text-sm font-semibold capitalize text-text-primary">
                        {referral.paidPlan || referral.referredUser?.plan || say("ui.free")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-10 text-center">
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-lg bg-elevated text-text-secondary" aria-hidden="true">
              <UserPlus className="h-7 w-7" />
            </span>
            <h3 className="text-xl font-bold text-text-primary">{say("ui.noReferralsYet")}</h3>
            <p className="mt-1 text-base text-text-muted">{say("ui.newSignupsWillAppearHere")}</p>
          </div>
        )}
      </section>

      {/* Who invited you */}
      {data?.referredBy ? (
        <section className={`${CARD} px-5 py-4`}>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="inline-flex items-center gap-3 text-lg font-semibold text-text-primary">
              <CheckCircle2 className="h-7 w-7 text-emerald-600" aria-hidden="true" />
              {say("ui.linkedToSponsor")}
            </span>
            <span className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
            <span className="text-base text-text-secondary">{say("ui.invitedOn", { value: formatDate(data.referredBy.appliedAt) })}</span>
            <button
              type="button"
              onClick={() => setShowSponsor((v) => !v)}
              aria-expanded={showSponsor}
              className="ml-auto inline-flex items-center gap-1 py-2 text-lg font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-brand-blue"
            >
              {say("ui.viewDetails")}
              <ChevronRight className={`h-5 w-5 transition-transform ${showSponsor ? "rotate-90" : ""}`} aria-hidden="true" />
            </button>
          </div>
          {showSponsor && (
            <p className="mt-2 border-t border-border-subtle pt-3 text-base text-text-secondary">
              {say.rich("ui.youWereInvitedToMakechurcheazyThroughA", { code: data.referredBy.code, c1: (chunks) => <span className="font-mono font-semibold text-text-primary">{chunks}</span> })}
            </p>
          )}
        </section>
      ) : (
        <section className={`${CARD} p-5`}>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="text-lg font-bold text-text-primary">{say("ui.wereYouInvitedByAnotherMinistry")}</h2>
              <p className="mt-1 text-base text-text-muted">
                {say("ui.ifAChurchRecommendedMakechurcheazyToYou")}
              </p>
            </div>
            <form onSubmit={handleApplyCode} className="flex w-full items-center gap-2 md:w-auto">
              <input
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                placeholder="e.g. MCEABC12"
                maxLength={16}
                aria-label={say("ui.referralCode")}
                className="h-12 w-full rounded-lg border border-border bg-surface px-3.5 font-mono text-base font-semibold uppercase tracking-wider text-text-primary outline-none placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-text-muted focus-visible:border-brand-blue focus-visible:ring-2 focus-visible:ring-brand-blue/30 sm:w-52"
              />
              <button type="submit" disabled={applyingCode || !inputCode.trim()} className={`${BTN_PRIMARY} shrink-0 disabled:cursor-not-allowed disabled:opacity-50`}>
                {applyingCode ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-5 w-5" aria-hidden="true" />}
                {say("ui.applyCode")}
              </button>
            </form>
          </div>
          {applyError && (
            <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {applyError}
            </p>
          )}
          {applySuccess && (
            <p role="status" className="mt-3 flex items-center gap-2 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {applySuccess}
            </p>
          )}
        </section>
      )}

      {/* A discount given to this person, if any */}
      <DiscountStrip />
    </div>
  );
}
