"use client";

import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Clock, Tag, X } from "lucide-react";

interface PersonalDiscount {
  code: string;
  percentOff: number;
  durationMonths: number;
  payMonths?: number;
  getMonths?: number;
  price?: string;
  wasPrice?: string;
  plan: string | null;
  billingCycle: string | null;
  expiresAt: string | null;
  claimPath: string;
}

const HIDDEN_KEY = "mce.discountBanner.hidden";
const PLAN_NAMES: Record<string, string> = { basic: "Basic", growth: "Growth", pro: "Pro" };

const monthsText = (say: Translate, n: number) => say("ui.month", { n });

function describe(say: Translate, d: PersonalDiscount): string {
  const plan = d.plan ? PLAN_NAMES[d.plan] || d.plan : say("ui.yourPlanLower");
  if (d.getMonths) return say("ui.payForGetOf", { value: monthsText(say, d.payMonths || 0), value2: monthsText(say, d.getMonths), plan });
  return d.billingCycle === "yearly"
    ? say("ui.offPlan", { percentOff: d.percentOff, plan })
    : say("ui.offPlanMonths", { percentOff: d.percentOff, plan, months: d.durationMonths });
}

function splitRemaining(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 };
}

/** Live "Ends in 2d 04:12:33" timer (Udemy style). Starts empty so server and browser markup match, then ticks every second. */
function Countdown({ expiresAt }: { expiresAt: string }) {
  const say = useTranslations();
  const end = new Date(expiresAt).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (now === null || Number.isNaN(end) || end <= now) return null;
  const { days, hours, minutes, seconds } = splitRemaining(end - now);
  const two = (n: number) => String(n).padStart(2, "0");
  const clock = `${two(hours)}:${two(minutes)}:${two(seconds)}`;
  const label = days > 0 ? `${days}d ${clock}` : clock;
  const urgent = end - now < 24 * 3600 * 1000;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-sm font-semibold ${urgent ? "bg-brand-blue text-white" : "bg-surface text-brand-blue"}`}
      title={say("ui.offerEnds", { value: new Date(end).toLocaleString() })}
    >
      <Clock className="h-4 w-4" aria-hidden="true" />
      <span>{urgent ? say("ui.endsSoon") : say("ui.endsIn2")}</span>
      <span className="font-mono tabular-nums" role="timer" aria-live="off">{label}</span>
    </span>
  );
}

/** The bar itself: a friendly note that this person has been given a discount, with the way to use it. */
export function DiscountBannerView({ discount, onHide }: { discount: PersonalDiscount; onHide?: () => void }) {
  const say = useTranslations();
  return (
    <div className="shrink-0 px-4 pt-3 md:px-8">
      <div
        role="status"
        className="mx-auto flex max-w-6xl items-center gap-3 rounded-xl border border-brand-blue/20 bg-brand-blue-tint px-4 py-2.5 text-text-primary sm:gap-4"
      >
        <Tag className="h-6 w-6 shrink-0 text-brand-blue" aria-hidden="true" />
        <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="sr-only">{say("ui.youVeBeenGivenADiscount")} </span>
          <span className="text-base font-bold sm:text-lg">{describe(say, discount)}</span>
          {discount.price && (
            <span className="text-base sm:text-lg">
              <s className="mr-2 text-text-secondary">{discount.wasPrice}</s>
              <strong>{discount.price}</strong>
            </span>
          )}
          <span className="flex items-center gap-2 text-base text-text-secondary">
            {say.rich("ui.code", { code: discount.code, c1: (chunks) => <span className="rounded-md border border-dashed border-brand-blue/60 bg-surface px-3 py-0.5 font-mono font-semibold text-text-primary">{chunks}</span> })}
          </span>
          {discount.expiresAt && <Countdown expiresAt={discount.expiresAt} />}
        </p>
        <Link
          href={discount.claimPath}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg bg-brand-blue px-4 text-base font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
        >
          {say("ui.useDiscount")}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        {onHide && (
          <button
            type="button"
            onClick={onHide}
            aria-label={say("ui.hideThisForNow")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-text-secondary hover:bg-surface focus-visible:outline-2 focus-visible:outline-brand-blue"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Loads the discount this person has been given (if any) and keeps it fresh: on first load, when they move to
 * another page, and when they come back to the tab. It stays null once the discount is used, expires, or is
 * used up (the server stops returning it). `hide` hides it for the rest of this browser session.
 */
function usePersonalDiscount() {
  const pathname = usePathname();
  const [discount, setDiscount] = useState<PersonalDiscount | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/user/discounts", { credentials: "include", cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { discounts?: PersonalDiscount[] };
      setDiscount(Array.isArray(body.discounts) && body.discounts.length > 0 ? body.discounts[0] : null);
    } catch {
      /* offline or signed out: no banner */
    }
  }, []);

  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem(HIDDEN_KEY));
    } catch {
      /* storage blocked */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, pathname]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const visible = discount && hidden !== discount.code ? discount : null;
  const hide = () => {
    if (!discount) return;
    setHidden(discount.code);
    try {
      sessionStorage.setItem(HIDDEN_KEY, discount.code);
    } catch {
      /* ignore */
    }
  };
  return { discount: visible, hide, pathname };
}

/** The thin bar pinned under the top bar on every page (the Referrals page shows its own strip instead). */
export function DiscountBanner() {
  const { discount, hide, pathname } = usePersonalDiscount();
  if (!discount || pathname?.startsWith("/referrals")) return null;
  return <DiscountBannerView discount={discount} onHide={hide} />;
}

/** The same discount as a card strip, for the bottom of the Referrals page. */
export function DiscountStrip() {
  const say = useTranslations();
  const { discount, hide } = usePersonalDiscount();
  if (!discount) return null;
  const plan = discount.plan ? PLAN_NAMES[discount.plan] || discount.plan : say("ui.anyPlanLower");
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border-subtle bg-surface px-5 py-4 shadow-xs">
      <Tag className="h-6 w-6 shrink-0 text-brand-blue" aria-hidden="true" />
      <p className="text-lg font-semibold text-text-primary">{discount.getMonths ? describe(say, discount) : discount.billingCycle === "yearly"
    ? say("ui.offPlan", { percentOff: discount.percentOff, plan })
    : say("ui.offPlanMonths", { percentOff: discount.percentOff, plan, months: discount.durationMonths })}</p>
      <p className="flex items-center gap-2 text-base text-text-secondary">
        {say.rich("ui.code", { code: discount.code, c1: (chunks) => <span className="rounded-md border border-dashed border-brand-blue/50 bg-brand-blue-tint px-3 py-1 font-mono text-base font-semibold text-text-primary">{chunks}</span> })}
      </p>
      <div className="ml-auto flex items-center gap-3">
        <Link href={discount.claimPath} className="inline-flex items-center gap-2 py-2 text-lg font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-brand-blue">
          {say("ui.useDiscount")}
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={hide}
          aria-label={say("ui.hideThisForNow")}
          className="flex h-9 w-9 items-center justify-center rounded-md text-text-secondary hover:bg-elevated focus-visible:outline-2 focus-visible:outline-brand-blue"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
