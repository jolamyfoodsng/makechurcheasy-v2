"use client";

import { dateLocale } from "@/i18n/translate";
import {
  getCreditTransactions,
  getDevices,
  type CreditTransaction,
  type Device,
} from "@/lib/api";
import { useSubscription } from "@/lib/useSubscription";
import { useAuth } from "@/contexts/AuthContext";
import { getUserId } from "@/lib/userId";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Clock,
  Download,
  Laptop,
  Layers,
  Monitor,
  CirclePlay,
  Smartphone,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Badge, CardSkeleton } from "@/components/ui";
import { getAmbassadorInfo } from "@/lib/ambassadorUtils";
import { ChurchNameReminder } from "@/components/ChurchNameReminder";
import LiveHelpBanner from "@/components/LiveHelpBanner";
import { HeroLaptop } from "@/components/StudioLaptop";

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function detectDeviceIcon(platform: string) {
  const lower = (platform || "").toLowerCase();
  if (lower.includes("mac")) return Laptop;
  if (lower.includes("windows") || lower.includes("win")) return Monitor;
  if (lower.includes("android") || lower.includes("ios")) return Smartphone;
  return Monitor;
}

/* Shared looks for this page. Colours come from the theme tokens in globals.css. */
const LINK =
  "inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
const BTN_PRIMARY =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-brand-blue px-6 text-base font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
const BTN_SECONDARY =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-border bg-surface px-6 text-base font-semibold text-text-primary transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
const CARD = "rounded-xl border border-border-subtle bg-surface shadow-xs";

type Tint = "blue" | "purple" | "green";
const TINT: Record<Tint, string> = {
  blue: "bg-brand-blue-tint text-brand-blue",
  purple: "bg-brand-purple/10 text-brand-purple",
  green: "bg-emerald-50 text-emerald-600",
};

function IconTile({ icon: Icon, tint = "blue", size = "md" }: { icon: LucideIcon; tint?: Tint; size?: "md" | "sm" }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-lg ${TINT[tint]} ${size === "md" ? "h-12 w-12" : "h-10 w-10"}`}
      aria-hidden="true"
    >
      <Icon className={size === "md" ? "h-6 w-6" : "h-5 w-5"} />
    </span>
  );
}

type PillTone = "success" | "warning" | "error" | "neutral";
const PILL: Record<PillTone, string> = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  error: "bg-red-50 text-red-700 border-red-200",
  neutral: "bg-elevated text-text-secondary border-border-subtle",
};

function Stat({
  icon,
  tint,
  label,
  value,
  pill,
  note,
  progress,
  href,
  linkLabel,
}: {
  icon: LucideIcon;
  tint: Tint;
  label: string;
  value: string;
  pill?: { text: string; tone: PillTone };
  note?: string;
  progress?: number;
  href: string;
  linkLabel: string;
}) {
  return (
    <div className={`${CARD} flex flex-col justify-between gap-3 p-5`}>
      <div className="flex items-center gap-4">
        <IconTile icon={icon} tint={tint} />
        <div className="min-w-0 flex-1">
          <dt className="text-sm text-text-muted">{label}</dt>
          <dd className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-2xl font-bold tracking-tight text-text-primary">{value}</span>
            {pill && (
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${PILL[pill.tone]}`}>
                {pill.tone === "success" && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />}
                {pill.text}
              </span>
            )}
          </dd>
          {note && <dd className="text-sm text-text-muted">{note}</dd>}
        </div>
      </div>
      {typeof progress === "number" && (
        <div className="flex items-center gap-3" aria-hidden="true">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-elevated">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.max(progress, 4))}%` }} />
          </div>
          <span className="text-sm text-text-muted">{Math.round(progress)}%</span>
        </div>
      )}
      <Link href={href} className={`${LINK} self-start`}>
        {linkLabel}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

export default function Overview() {
  const say = useTranslations();
  const t = useTranslations();
  const {
    planLabel,
    planTier,
    subscription,
    user,
    mongoUser,
    maxCredits,
    isUnlimited,
    isOnTrial,
    isFreePlan,
    trialDaysLeft,
    trialEndsAt,
    loading: subLoading,
  } = useSubscription();
  const { mongoUser: account, refreshMongoUser } = useAuth();

  const [recentTx, setRecentTx] = useState<CreditTransaction[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const userId = getUserId();
    if (!userId) { setLoading(false); return; }
    Promise.all([
      getCreditTransactions(userId, { limit: 5 }),
      getDevices(),
    ])
      .then(([tx, devs]) => {
        setRecentTx(tx.transactions);
        setDevices(devs);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const credits = mongoUser?.credits ?? 0;
  const creditLimit = mongoUser?.totalAvailable ?? maxCredits;
  const isCreditUnlimited = creditLimit === -1 || isUnlimited;
  const creditsUsed = isCreditUnlimited
    ? mongoUser?.totalConsumed ?? 0
    : Math.max(0, creditLimit - credits);

  const totalDevices = devices.length;
  const deviceLimit = planTier?.entitlements?.devices ?? 1;
  const isDeviceUnlimited = deviceLimit === -1 || isUnlimited;
  const hasDownloadedStudio = mongoUser?.onboarding?.downloadedStudio || false;
  const isPastDue = subscription?.status === "past_due";
  const isCancelling = subscription?.status === "cancelled";

  if (subLoading || loading) {
    return (
      <div className="p-4 md:p-8 max-w-6xl mx-auto w-full space-y-6 pb-16">
        <div className="h-8 w-48 bg-elevated rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <CardSkeleton /><CardSkeleton /><CardSkeleton />
        </div>
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const trialEligibility = !isOnTrial && !mongoUser?.trial?.endsAt
    ? mongoUser?.trialEligibility ?? null
    : null;
  const firstName = user?.name?.split(" ")[0] || "there";
  const churchName = account?.churchName || user?.churchName || "";
  const ambassadorInfo = getAmbassadorInfo(say, mongoUser?.ambassador || (user as any)?.ambassador, mongoUser?.role || user?.role);
  const now = Date.now();
  const onlineDevicesCount = devices.filter((d) => now - new Date(d.lastSeen).getTime() < 5 * 60 * 1000).length;

  // The one thing to do next. Once Studio is installed and a computer is paired, this goes away.
  const nextStep: "download" | "pair" | null = !hasDownloadedStudio ? "download" : totalDevices === 0 ? "pair" : null;

  // One notice at a time, most specific first.
  const notice = ambassadorInfo.isAmbassador
    ? {
        tone: "info" as const,
        icon: Sparkles,
        title: say("ui.welcomeAsAMakechurcheazyAmbassador"),
        text: say("ui.thankYouForChampioningMakechurcheazyInYour", { value: ambassadorInfo.creditsGranted > 0 ? say("ui.monthlyAiCredits", { value: ambassadorInfo.creditsGranted.toLocaleString() }) : say("ui.monthlyAiCreditsPlain") }),
        href: "/credits",
        label: say("ui.checkAiCredits"),
      }
    : isFreePlan && trialEligibility
      ? trialEligibility.status === "used_on_device"
        ? { tone: "warning" as const, icon: AlertTriangle, title: say("ui.freeTrialAlreadyUsedOnThisComputer"), text: trialEligibility.message, href: "/subscription/plans", label: say("ui.seePlans") }
        : { tone: "info" as const, icon: Sparkles, title: say("ui.startYourFreeTrialOnTheDesktop"), text: trialEligibility.message, href: "/downloads", label: say("ui.downloadTheApp") }
      : isFreePlan && !isOnTrial
        ? {
            tone: "info" as const,
            icon: Sparkles,
            title: say("ui.unlockFullChurchPresentationFeatures"),
            text: say("ui.subscribeNowToUnlockAutomatedObsLower"),
            href: "/subscription/plans",
            label: say("ui.comparePlans"),
          }
        : null;

  // Subscription card wording
  const planValue = ambassadorInfo.isAmbassador ? say("ui.growthPlan") : isOnTrial ? say("ui.trial", { planLabel }) : say("ui.plan5", { planLabel });
  const planPill: { text: string; tone: PillTone } = ambassadorInfo.isAmbassador
    ? { text: ambassadorInfo.remainingLabel, tone: "neutral" }
    : isOnTrial && trialEndsAt
      ? { text: say("ui.ends", { value: new Date(trialEndsAt).toLocaleDateString(dateLocale(), { month: "short", day: "numeric" }) }), tone: "warning" }
      : isPastDue
        ? { text: say("ui.pastDue"), tone: "error" }
        : isCancelling
          ? { text: say("ui.cancelling"), tone: "warning" }
          : subscription?.status === "active"
            ? { text: say("ui.active"), tone: "success" }
            : { text: say("ui.free"), tone: "neutral" };

  // Devices card: "1 of 10 paired" and how full the slots are.
  const deviceValue = isDeviceUnlimited ? say("ui.paired", { totalDevices }) : say("ui.ofPaired", { totalDevices, deviceLimit });
  const deviceProgress = isDeviceUnlimited || deviceLimit <= 0 ? undefined : (totalDevices / deviceLimit) * 100;

  // Activity: only what is recent, so months-old lines do not take up the page.
  const recentActivity = recentTx
    .filter((tx) => now - new Date(tx.createdAt).getTime() < 45 * 24 * 60 * 60 * 1000)
    .slice(0, 3);

  return (
    <div className="@container p-4 md:p-8 max-w-6xl mx-auto w-full space-y-6 pb-16">
      {/* Columns follow the room the cards have (@), not the window: the sidebar takes 280px of it. */}
      <header className="pb-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-text-primary">{say("ui.welcomeBack", { firstName })}</h1>
          {ambassadorInfo.isAmbassador ? (
            <Badge variant="purple" size="md" dot>{say("ui.ambassador")}</Badge>
          ) : ambassadorInfo.isAdmin ? (
            <Badge variant="default" size="md">{say("ui.systemAdmin")}</Badge>
          ) : isOnTrial ? (
            <Badge variant="warning" size="md">{say("ui.freeTrial")}</Badge>
          ) : null}
        </div>
        <p className="mt-1 text-base text-text-muted">
          {say("ui.presentationMediaHub", { value: churchName && churchName !== "Your Church" ? `${churchName} · ` : "" })}
          <Link href="/church-profile" className="inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline">
            {say("ui.churchProfile2")}
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </p>
      </header>

      {nextStep && (
        <section
          aria-labelledby="next-step-heading"
          className="relative overflow-hidden rounded-2xl border border-brand-blue/15 bg-brand-blue-tint p-6 sm:p-8"
        >
          <HeroLaptop />
          <div className="relative max-w-lg lg:max-w-[54%]">
            <h2 id="next-step-heading" className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
              {nextStep === "download" ? say("ui.downloadMakechurcheazyStudio") : say("ui.pairYourComputer")}
            </h2>
            <p className="mt-2 text-base sm:text-lg text-text-secondary">
              {nextStep === "download"
                ? say("ui.projectScriptureAndLyricsWithVerseAi")
                : say("ui.openMakechurcheazyStudioOnYourAvDesktop")}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {nextStep === "download" ? (
                <>
                  <Link href="/downloads" className={BTN_PRIMARY}>
                    <Download className="h-5 w-5" aria-hidden="true" />
                    {say("ui.downloadStudio")}
                  </Link>
                  <a href="https://www.youtube.com/watch?v=xaxjdEGEr0o" target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>
                    <CirclePlay className="h-5 w-5" aria-hidden="true" />
                    {say("ui.watch2MinDemo")}
                  </a>
                </>
              ) : (
                <Link href="/devices" className={BTN_PRIMARY}>
                  <Monitor className="h-5 w-5" aria-hidden="true" />
                  {say("ui.pairComputer")}
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {account?._id && (
        <ChurchNameReminder userId={String(account._id)} churchName={account.churchName} onSaved={refreshMongoUser} />
      )}

      {notice && (
        <div
          role="status"
          className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
            notice.tone === "warning" ? "border-amber-300 bg-amber-50" : "border-border-subtle bg-surface"
          }`}
        >
          <div className="flex items-start gap-3">
            <notice.icon className={`mt-0.5 h-5 w-5 shrink-0 ${notice.tone === "warning" ? "text-amber-700" : "text-brand-blue"}`} aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-text-primary">{notice.title}</p>
              <p className="mt-0.5 text-sm text-text-secondary">{notice.text}</p>
            </div>
          </div>
          <Link href={notice.href} className={`${LINK} shrink-0 self-start sm:self-center`}>
            {notice.label}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      <section aria-labelledby="account-heading">
        <h2 id="account-heading" className="sr-only">{say("ui.accountSummary")}</h2>
        <dl className="grid gap-4 @3xl:grid-cols-3">
          <Stat
            icon={Layers}
            tint="blue"
            label={say("ui.subscription2")}
            value={planValue}
            pill={planPill}
            href={ambassadorInfo.isAmbassador ? "/credits" : "/subscription"}
            linkLabel={ambassadorInfo.isAmbassador ? say("ui.ambassadorCredits") : say("ui.manageSubscription")}
          />
          <Stat
            icon={AudioLines}
            tint="purple"
            label={say("ui.aiSermonCredits")}
            value={isCreditUnlimited ? say("ui.unlimited") : credits.toLocaleString()}
            note={isCreditUnlimited ? undefined : say("ui.ofMonthlyAiCredits", { value: creditLimit.toLocaleString() })}
            href="/credits"
            linkLabel={say("ui.viewUsage")}
          />
          <Stat
            icon={Monitor}
            tint="green"
            label={say("ui.devices")}
            value={deviceValue}
            progress={deviceProgress}
            href="/devices"
            linkLabel={say("ui.manageDevices")}
          />
        </dl>
      </section>

      {/* Help: support on the left, live class on the right */}
      <LiveHelpBanner />

      <div className="grid gap-4 @3xl:grid-cols-2">
        <section aria-labelledby="devices-heading" className={`${CARD} min-w-0 p-5`}>
          <div className="mb-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <IconTile icon={Laptop} tint="blue" size="sm" />
              <h2 id="devices-heading" className="text-lg font-semibold text-text-primary">{say("ui.connectedDevices")}</h2>
            </div>
            <Link href="/devices" className={`${LINK} shrink-0`}>
              {say("ui.manageAll")}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {devices.length === 0 ? (
            <p className="rounded-lg border border-border-subtle px-4 py-3 text-sm text-text-muted">{say("ui.noComputerLinkedYet")}</p>
          ) : (
            <ul className="space-y-2">
              {devices.slice(0, 3).map((dev) => {
                const DevIcon = detectDeviceIcon(dev.deviceName);
                const isOnline = now - new Date(dev.lastSeen).getTime() < 5 * 60 * 1000;
                return (
                  <li key={dev.id} className="flex items-center gap-3 rounded-lg border border-border-subtle px-4 py-3">
                    <DevIcon className="h-5 w-5 shrink-0 text-text-secondary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-base font-medium text-text-primary">{dev.deviceName || say("ui.device")}</span>
                    <span className={`inline-flex shrink-0 items-center gap-2 text-sm font-medium ${isOnline ? "text-emerald-700" : "text-text-muted"}`}>
                      <span className={`h-2 w-2 rounded-full ${isOnline ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden="true" />
                      {isOnline ? say("ui.online") : say("ui.active2", { value: timeAgo(dev.lastSeen) })}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="activity-heading" className={`${CARD} min-w-0 p-5`}>
          <div className="mb-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <IconTile icon={Clock} tint="blue" size="sm" />
              <h2 id="activity-heading" className="text-lg font-semibold text-text-primary">{say("ui.recentActivity")}</h2>
            </div>
            <Link href="/credits/history" className={`${LINK} shrink-0`}>
              {say("ui.viewHistory")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {recentActivity.length === 0 ? (
            <p className="rounded-lg border border-border-subtle px-4 py-3 text-sm text-text-muted">{say("ui.noCreditActivityInTheLast45")}</p>
          ) : (
            <ul className="space-y-2">
              {recentActivity.map((tx, i) => (
                <li key={tx._id || i} className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text-primary">{tx.description || say("ui.servicePresentationSession")}</p>
                    <p className="text-sm text-text-muted">{timeAgo(tx.createdAt)}</p>
                  </div>
                  <span className={`shrink-0 text-sm font-medium tabular-nums ${tx.amount > 0 ? "text-emerald-700" : "text-text-secondary"}`}>
                    {say("ui.credits8", { value: tx.amount > 0 ? "+" : "", value2: tx.amount.toLocaleString() })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
