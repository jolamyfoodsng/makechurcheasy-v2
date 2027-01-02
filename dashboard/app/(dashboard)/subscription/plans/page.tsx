"use client";

import { dateLocale } from "@/i18n/translate";
import { listText } from "@/i18n/translate";
import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUpRight,
  Box,
  Building2,
  CheckCircle2,
  CircleCheck,
  Clock3,
  Gift,
  Loader2,
  Tag,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { useSubscription } from "@/lib/useSubscription";
import { useLocalizedPricing } from "@/lib/useLocalizedPricing";
import { Card, Badge } from "@/components/ui";
import { trackProductEvent } from "@/lib/productTracking";
import { requestCountrySelection } from "@/components/ProfileCompletionModal";
import { PlansErrorBanner, PlansFloatingHelp, PlansHelpStrip, PlansPaymentHelp, contactAdminHref } from "./PlansSupport";
import { PaymentMethodChoice, resolvePaymentMethod, preferredFirst, type PaymentMethod } from "./PaymentMethodChoice";
import { PlanCheckoutModal } from "./PlanCheckoutModal";

type BillingCycle = "monthly" | "yearly";
type PublicPlan = "free" | "basic" | "growth" | "pro";
type PaidPlan = Exclude<PublicPlan, "free">;

/** How each provider is named mid-sentence, e.g. "Pay ₦2,295 with Paystack". */
const PAY_WITH_LABEL: Record<PaymentMethod, string> = {
  flutterwave: "Flutterwave",
  paystack: "Paystack",
  nowpayments: "Crypto",
  bachs: "Bachs.io",
};

/** What changing plan / billing cycle costs now, with the unused time of the current plan credited. */
type PlanChangeQuote = {
  eligible: boolean;
  reason?: string;
  currentPlan?: "basic" | "growth";
  currentCycle?: BillingCycle;
  newPlan: "basic" | "growth";
  newCycle: BillingCycle;
  currency: string;
  currencySymbol?: string;
  daysLeft: number;
  newPrice: number;
  creditValue: number;
  creditApplied: number;
  amountDue: number;
  coversAll: boolean;
  extraDays: number;
  newExpiresAt: string;
};

type AppliedDiscountView = {
  code: string;
  percentOff: number;
  durationMonths: number;
  discountAmount: number;
  finalAmount: number;
  originalAmount: number;
};

type EligibleSpecialOffer = {
  id: string;
  name: string;
  description: string;
  badgeText: string;
  ctaText: string;
  kind: "one_time" | "discounted_subscription";
  plan: PaidPlan;
  billingCycle: "monthly" | "yearly" | "lifetime";
  purchaseKind: "subscription" | "one_time";
  price: number;
  originalPrice: number;
  discountPercent: number | null;
  discountDurationMonths: number | null;
  discountAmount: number;
  currency: string;
  currencySymbol: string;
  endsAt: string | null;
  accountAgeDays: number | null;
};

const PLAN_NAMES: Record<PublicPlan, string> = {
  free: "Free",
  basic: "Basic",
  growth: "Growth",
  pro: "Pro",
};

const PLAN_RANK: Record<PublicPlan, number> = { free: 0, basic: 1, growth: 2, pro: 3 };
const PLAN_ICON: Record<PublicPlan, LucideIcon> = { free: Gift, basic: Box, growth: TrendingUp, pro: Building2 };
const PLAN_TINT: Record<PublicPlan, string> = {
  free: "bg-elevated text-text-secondary",
  basic: "bg-brand-blue-tint text-brand-blue",
  growth: "bg-brand-purple/10 text-brand-purple",
  pro: "bg-emerald-50 text-emerald-600",
};

// Features synchronized word-for-word from /pricing
const PLAN_COPY = (say: Translate): Record<PublicPlan, { subtitle: string; badge?: string; inherits?: string; features: string[] }> => ({
  free: {
    subtitle: say("ui.exploreTheEssentialsForYourNextService"),
    features: [
      say("ui.upTo10SongsLyricsMedia"),
      "5 Bible versions",
      "30-minute speech-to-scripture trial",
      say("ui.freeEwPropresenterImport"),
    ],
  },
  basic: {
    subtitle: say("ui.aSimplerSetupForYourWeeklyServices"),
    features: [
      say("ui.unlimitedLocalSongsLyricsMedia"),
      say("ui.unlimitedLowerThirds"),
      "5 GB cloud storage",
      say("ui.allBibleVersions"),
      say("ui.automaticObsScenesSources"),
      say("ui.obsMultistream10HrsMoNoExtra"),
      "4 speech-to-scripture hours / month",
      say("ui.multiView5LayoutsReadyMade"),
      say("ui.freeEwPropresenterImport"),
    ],
  },
  growth: {
    subtitle: say("ui.keepYourOperatorsAndContentConnected"),
    badge: say("ui.forGrowingTeams"),
    inherits: say("ui.everythingInBasicPlus"),
    features: [
      say("ui.obsMultistream20HrsMoYoutubeFacebook"),
      "20 GB cloud storage for songs, lyrics & media",
      say("ui.cloudSyncAcrossOperators"),
      say("ui.mobileControlApp"),
      say("ui.sermonNotesExport"),
      "10 speech-to-scripture hours / month",
      say("ui.multiViewAllLayoutsDrawYourOwn"),
      say("ui.prioritySupport"),
    ],
  },
  pro: {
    subtitle: say("ui.oneConnectedWorkflowAcrossYourCampuses"),
    badge: "Multi-Campus",
    inherits: say("ui.everythingInGrowthPlus"),
    features: [
      say("ui.obsMultistream40HrsMoMultiPlatform"),
      "50 GB cloud storage",
      say("ui.unlimitedMultiCampusContentSync"),
      "20 speech-to-scripture hours / month",
      say("ui.fullPhoneSupportDirectLine"),
      say("ui.onlineRemoteLaptopControlComingSoon"),
    ],
  },
});

function normalizePublicPlan(plan?: string | null): PublicPlan {
  const value = String(plan || "free").toLowerCase();
  if (value === "basic") return "basic";
  if (value === "growth") return "growth";
  if (value === "pro") return "pro";
  return "free";
}

function formatOfferAmount(amount: number, currency: string, symbol: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${symbol}${amount.toLocaleString()}`;
  }
}

function getLocalPaymentMethods(say: Translate, countryCode?: string, currency?: string) {
  const country = String(countryCode || "").toUpperCase();
  const code = String(currency || "").toUpperCase();
  if (country === "NG" || code === "NGN") return say("ui.cardsBankTransferUssd");
  if (country === "GH" || code === "GHS") return say("ui.cardsBankTransferMobileMoneyMtnTelecel");
  if (country === "KE" || code === "KES") return say("ui.cardsBankTransferMPesa");
  if (country === "ZA" || code === "ZAR") return say("ui.cardsInstantEft");
  if (country === "EG" || code === "EGP") return say("ui.cardsFawry");
  if (country === "ET" || code === "ETB") return say("ui.cardsAmoleMoney");
  if (country === "RW" || code === "RWF") return say("ui.cardsMobileMoneyMtnMPesa");
  if (country === "UG" || code === "UGX") return say("ui.cardsBankTransferMobileMoneyMtnAirtel");
  if (country === "TZ" || code === "TZS") return say("ui.cardsBankTransferMobileMoney");
  if (country === "ZM" || code === "ZMW") return say("ui.cardsBankTransferMPesa");
  if (country === "CM" || code === "XAF") return say("ui.cardsMobileMoneyMtnOrange");
  if (country === "CI" || code === "XOF") return say("ui.cardsMobileMoneyOrangeWaveMtn");
  if (country === "SN" || code === "XOF") return say("ui.cardsMobileMoneyOrangeWave");
  if (country === "GB" || code === "GBP") return say("ui.cardsApplePayGooglePay");
  if (country === "CA" || code === "CAD") return say("ui.cardsApplePayGooglePay");
  if (country === "US") return say("ui.cardsApplePayGooglePay");
  if (code === "EUR") return say("ui.cardsSepaTransfer");
  if (code === "USD") return say("ui.internationalCardsUsd");
  return say("ui.cardsLocalBankTransfer");
}

export default function ComparePlansPage() {
  const say = useTranslations();
  const pricing = useLocalizedPricing();
  const { plan: currentPlan, isOnTrial, trialDaysLeft, subscription } = useSubscription();
  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const [promoCode, setPromoCode] = useState("");
  // Which plan card has its "how to pay" choices open. They stay folded until a plan button is pressed.
  const [payOpenPlan, setPayOpenPlan] = useState<PaidPlan | null>(null);
  const [upgradingState, setUpgradingState] = useState<{
    plan: PaidPlan;
    method: PaymentMethod;
  } | null>(null);
  const [offerCheckout, setOfferCheckout] = useState<{
    offerId: string;
    method: PaymentMethod;
  } | null>(null);
  const [offers, setOffers] = useState<EligibleSpecialOffer[]>([]);
  const [offersLoading, setOffersLoading] = useState(true);
  const [error, setError] = useState("");
  const [quotes, setQuotes] = useState<Record<string, PlanChangeQuote | null>>({});
  const [flutterwaveEnabled, setFlutterwaveEnabled] = useState(false);
  const [flutterwaveConfigLoaded, setFlutterwaveConfigLoaded] = useState(false);
  const [paystackEnabled, setPaystackEnabled] = useState(false);
  // Admin → Settings → Controls. Null means "by country".
  const [adminDefault, setAdminDefault] = useState<PaymentMethod | null>(null);
  const readAdminDefault = (data: { defaultProvider?: string }) => {
    const value = data?.defaultProvider;
    if (value === "flutterwave" || value === "paystack" || value === "bachs") setAdminDefault(value);
  };
  const [paystackConfigLoaded, setPaystackConfigLoaded] = useState(false);
  const [bachsConfig, setBachsConfig] = useState<{ enabled: boolean; currency: string; chargesLocalCurrency: boolean } | null>(null);
  // The discount code is checked against each paid plan, because a code can be for one plan only.
  const [discountsByPlan, setDiscountsByPlan] = useState<Partial<Record<"basic" | "growth", AppliedDiscountView>>>({});
  const [discountChecking, setDiscountChecking] = useState(false);
  const [discountError, setDiscountError] = useState("");

  const currentPlanKey = normalizePublicPlan(currentPlan);
  const plans: PaidPlan[] = ["basic", "growth"];
  const currentCycle: BillingCycle = subscription?.billingCycle === "yearly" ? "yearly" : "monthly";
  const hasPaidPlan = !isOnTrial && (currentPlanKey === "basic" || currentPlanKey === "growth");
  // A yearly plan cannot be moved to monthly billing online: support does that.
  const isYearlySubscriber = hasPaidPlan && subscription?.billingCycle === "yearly";

  // With a paid plan, ask what each change costs: the days left on it are credited.
  useEffect(() => {
    if (!hasPaidPlan) return;
    let cancelled = false;
    for (const plan of ["basic", "growth"] as const) {
      const key = `${plan}:${billing}`;
      fetch(`/api/payments/plan-change/quote?plan=${plan}&billingCycle=${billing}`, { credentials: "include", cache: "no-store" })
        .then(async (res) => (res.ok ? ((await res.json()) as PlanChangeQuote) : null))
        .catch(() => null)
        .then((quote) => {
          if (!cancelled) setQuotes((current) => ({ ...current, [key]: quote }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [hasPaidPlan, billing, currentPlanKey, currentCycle]);
  const isNigerian = pricing.pricing?.country?.toUpperCase() === "NG";
  const localMethods = getLocalPaymentMethods(say, pricing.pricing?.country, pricing.pricing?.currency);

  const flutterwaveReady = flutterwaveConfigLoaded && flutterwaveEnabled;
  const paystackReady = paystackConfigLoaded && paystackEnabled;
  const bachsReady = bachsConfig?.enabled === true;
  // Outside USD / NGN pricing, Bachs.io charges the USD price, which cannot
  // carry a local-currency credit for unused time.
  const bachsChargesLocal = bachsConfig?.chargesLocalCurrency === true;
  const payCountry = pricing.pricing?.country;

  // Which provider each plan card pays with. Null until the church picks one,
  // so the country default applies and keeps up if the country is resolved late.
  const [chosenPaymentMethod, setChosenPaymentMethod] = useState<PaymentMethod | null>(null);
  const paymentMethodCopy: Record<PaymentMethod, { label: string; caption: string }> = {
    flutterwave: {
      label: say("ui.payWithFlutterwave"),
      caption: isNigerian ? say("ui.cardsBankTransferUssd") : localMethods,
    },
    paystack: {
      label: say("ui.payWithPaystack"),
      caption: say("ui.cardsBankTransferUssd"),
    },
    nowpayments: {
      label: say("ui.payWithCrypto"),
      caption: say("ui.btcEthUsdtMoreNowpayments"),
    },
    bachs: {
      label: say("ui.payWithBachsIo"),
      caption: bachsConfig?.currency === "NGN"
        ? say("ui.cardsBankTransferCrypto")
        : bachsChargesLocal
          ? say("ui.cardsCrypto")
          : say("ui.cardsCryptoChargedInUsd"),
    },
  };
  const isAnyUpgrading = Boolean(upgradingState || offerCheckout);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("promo") || params.get("code") || params.get("discount") || "";
    if (code) setPromoCode(code.toUpperCase().replace(/[^A-Z0-9_-]/g, ""));
    const urlBilling = params.get("billing");
    if (urlBilling === "monthly" || urlBilling === "yearly") {
      setBilling(urlBilling);
    }
  }, []);

  useEffect(() => {
    if (!promoCode.trim()) {
      setDiscountsByPlan({});
      setDiscountError("");
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setDiscountChecking(true);
      setDiscountError("");
      try {
        const results = await Promise.all(
          (["basic", "growth"] as const).map(async (plan) => {
            try {
              const res = await fetch("/api/discounts/validate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ code: promoCode.trim(), plan, billingCycle: billing }),
              });
              const data = await res.json().catch(() => ({}));
              return { plan, discount: res.ok ? (data.discount as AppliedDiscountView | undefined) ?? null : null, error: res.ok ? "" : String(data.error || say("ui.invalidDiscountCode")) };
            } catch {
              return { plan, discount: null, error: say("ui.couldNotValidateDiscountCode") };
            }
          }),
        );
        if (cancelled) return;
        const next: Partial<Record<"basic" | "growth", AppliedDiscountView>> = {};
        for (const r of results) if (r.discount) next[r.plan] = r.discount;
        setDiscountsByPlan(next);
        // Only an error when the code is no good for any plan; otherwise it simply applies to some plans.
        setDiscountError(Object.keys(next).length === 0 ? (results.find((r) => r.plan === "growth")?.error || results[0]?.error || say("ui.invalidDiscountCode")) : "");
      } finally {
        if (!cancelled) setDiscountChecking(false);
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [promoCode, billing]);

  // The discount shown in the top notice: the first plan it applies to.
  const validatedDiscount = discountsByPlan.growth ?? discountsByPlan.basic ?? null;
  const discountPlanNames = (["basic", "growth"] as const).filter((p) => discountsByPlan[p]).map((p) => PLAN_NAMES[p]);
  /** The code to send with a checkout for this plan: only when the code really applies to it. */
  const discountFor = (plan: PaidPlan): AppliedDiscountView | null =>
    plan === "basic" || plan === "growth" ? discountsByPlan[plan] ?? null : null;
  const discountCodeFor = (plan: PaidPlan) => (promoCode.trim() && discountFor(plan) ? { discountCode: promoCode.trim() } : {});

  useEffect(() => {
    let cancelled = false;
    fetch("/api/payments/flutterwave/config", { credentials: "include", cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : { enabled: false }))
      .then((data) => {
        if (cancelled) return;
        setFlutterwaveEnabled(data?.enabled === true);
        readAdminDefault(data);
        setFlutterwaveConfigLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setFlutterwaveEnabled(false);
        setFlutterwaveConfigLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/payments/paystack/config", { credentials: "include", cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : { enabled: false }))
      .then((data) => {
        if (cancelled) return;
        setPaystackEnabled(data?.enabled === true);
        readAdminDefault(data);
        setPaystackConfigLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setPaystackEnabled(false);
        setPaystackConfigLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    trackProductEvent("paywall_viewed", {
      surface: "subscription_plans",
      currentPlan: currentPlanKey,
      isOnTrial,
    });
  }, [currentPlanKey, isOnTrial]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/payments/bachs/config", { credentials: "include", cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : { enabled: false }))
      .then((data) => {
        if (cancelled) return;
        readAdminDefault(data);
        setBachsConfig({
          enabled: data?.enabled === true,
          currency: String(data?.currency || "USD").toUpperCase(),
          chargesLocalCurrency: data?.chargesLocalCurrency === true,
        });
      })
      .catch(() => {
        if (!cancelled) setBachsConfig({ enabled: false, currency: "USD", chargesLocalCurrency: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const initializePayment = async (body: Record<string, unknown>) => {
    let promptedForCountry = false;

    while (true) {
      const res = await fetch("/api/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok || data?.code !== "COUNTRY_REQUIRED" || promptedForCountry) {
        return { res, data };
      }

      promptedForCountry = true;
      setError("");
      await requestCountrySelection();
    }
  };

  const startNowPaymentsPayment = async (payload: {
    plan: PaidPlan;
    billingCycle: EligibleSpecialOffer["billingCycle"] | BillingCycle;
    offerId?: string;
  }) => {
    const { res, data } = await initializePayment({
      paymentMethod: "nowpayments",
      plan: payload.plan,
      billingCycle: payload.billingCycle,
      ...(payload.offerId ? { offerId: payload.offerId } : {}),
      ...discountCodeFor(payload.plan),
    });
    if (!res.ok || !data.authorization_url || data.paymentMethod !== "nowpayments") {
      throw new Error(data.error || say("ui.couldNotStartCryptoCheckout"));
    }
    try {
      localStorage.setItem(
        "mce_pending_payment",
        JSON.stringify({
          type: "subscription",
          paymentMethod: "nowpayments",
          reference: data.reference,
          planId: data.plan || payload.plan,
          billingCycle: data.billingCycle || payload.billingCycle,
          offerId: payload.offerId,
          purchaseKind: data.purchaseKind,
        }),
      );
    } catch {
      // Best effort only.
    }
    window.location.href = data.authorization_url;
  };

  const startPaystackPayment = async (payload: {
    plan: PaidPlan;
    billingCycle: EligibleSpecialOffer["billingCycle"] | BillingCycle;
    offerId?: string;
  }) => {
    const { res, data } = await initializePayment({
      paymentMethod: "paystack",
      plan: payload.plan,
      billingCycle: payload.billingCycle,
      ...(payload.offerId ? { offerId: payload.offerId } : {}),
      ...discountCodeFor(payload.plan),
    });
    if (!res.ok || !data.authorization_url || data.paymentMethod !== "paystack") {
      throw new Error(data.error || say("ui.couldNotStartPaystackCheckout"));
    }
    try {
      localStorage.setItem(
        "mce_pending_payment",
        JSON.stringify({
          type: "subscription",
          paymentMethod: "paystack",
          reference: data.reference,
          planId: data.plan || payload.plan,
          billingCycle: data.billingCycle || payload.billingCycle,
          offerId: payload.offerId,
          purchaseKind: data.purchaseKind,
        }),
      );
    } catch {
      // Best effort only.
    }
    window.location.href = data.authorization_url;
  };

  const startBachsPayment = async (payload: {
    plan: PaidPlan;
    billingCycle: EligibleSpecialOffer["billingCycle"] | BillingCycle;
    offerId?: string;
  }) => {
    const { res, data } = await initializePayment({
      paymentMethod: "bachs",
      plan: payload.plan,
      billingCycle: payload.billingCycle,
      ...(payload.offerId ? { offerId: payload.offerId } : {}),
      ...discountCodeFor(payload.plan),
    });
    if (!res.ok || !data.authorization_url || data.paymentMethod !== "bachs") {
      throw new Error(data.error || say("ui.couldNotStartBachsIoCheckout"));
    }
    try {
      localStorage.setItem(
        "mce_pending_payment",
        JSON.stringify({
          type: "subscription",
          paymentMethod: "bachs",
          reference: data.reference,
          planId: data.plan || payload.plan,
          billingCycle: data.billingCycle || payload.billingCycle,
          offerId: payload.offerId,
          purchaseKind: data.purchaseKind,
        }),
      );
    } catch {
      // Best effort only.
    }
    window.location.href = data.authorization_url;
  };

  const startFlutterwavePayment = async (payload: {
    plan: PaidPlan;
    billingCycle: EligibleSpecialOffer["billingCycle"] | BillingCycle;
    offerId?: string;
  }) => {
    const { res, data } = await initializePayment({
      paymentMethod: "flutterwave",
      plan: payload.plan,
      billingCycle: payload.billingCycle,
      ...(payload.offerId ? { offerId: payload.offerId } : {}),
      ...discountCodeFor(payload.plan),
    });
    if (!res.ok || !data.authorization_url || data.paymentMethod !== "flutterwave") {
      throw new Error(data.error || say("ui.couldNotStartFlutterwaveCheckout"));
    }
    try {
      localStorage.setItem(
        "mce_pending_payment",
        JSON.stringify({
          type: "subscription",
          paymentMethod: "flutterwave",
          reference: data.reference,
          planId: data.plan || payload.plan,
          billingCycle: data.billingCycle || payload.billingCycle,
          offerId: payload.offerId,
          purchaseKind: data.purchaseKind,
        }),
      );
    } catch {
      // Best effort only.
    }
    window.location.href = data.authorization_url;
  };

  useEffect(() => {
    let cancelled = false;
    async function loadOffers() {
      try {
        const res = await fetch("/api/special-offers/eligible", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setOffers(Array.isArray(data.offers) ? data.offers : []);
      } catch {
        // Normal pricing still works if offers cannot load.
      } finally {
        if (!cancelled) setOffersLoading(false);
      }
    }
    loadOffers();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUpgrade = async (plan: PaidPlan, paymentMethod: PaymentMethod) => {
    setError("");
    setUpgradingState({ plan, method: paymentMethod });
    trackProductEvent("checkout_started", {
      plan,
      billingCycle: billing,
      paymentMethod,
      surface: "subscription_plans",
    });
    try {
      if (paymentMethod === "nowpayments") {
        await startNowPaymentsPayment({ plan, billingCycle: billing });
        return;
      }
      if (paymentMethod === "paystack") {
        await startPaystackPayment({ plan, billingCycle: billing });
        return;
      }
      if (paymentMethod === "bachs") {
        await startBachsPayment({ plan, billingCycle: billing });
        return;
      }
      await startFlutterwavePayment({ plan, billingCycle: billing });
    } catch (e) {
      trackProductEvent("payment_failed", {
        plan,
        billingCycle: billing,
        paymentMethod,
        surface: "subscription_plans",
      });
      setError(e instanceof Error ? e.message : say("ui.failedToStartPayment"));
      setUpgradingState(null);
    }
  };

  /** The credit covers the new plan: nothing to pay, the server switches the plan now. */
  const handleCreditSwitch = async (plan: PaidPlan, quote: PlanChangeQuote) => {
    const label = PLAN_NAMES[plan];
    const sure = window.confirm(
      `${say("ui.switchToNowYourUnusedTimeCovers", { label, value: PLAN_NAMES[currentPlanKey] })} ` +
      say("ui.featuresStartImmediatelyAndAnyOnlyFeatures", { label, value: PLAN_NAMES[currentPlanKey] }),
    );
    if (!sure) return;
    setError("");
    setUpgradingState({ plan, method: "flutterwave" });
    try {
      const { res, data } = await initializePayment({
        paymentMethod: "flutterwave",
        plan,
        billingCycle: quote.newCycle,
      });
      if (!res.ok || data?.switched !== true) {
        throw new Error(data?.error || say("ui.couldNotSwitchYourPlan"));
      }
      trackProductEvent("plan_changed_with_credit", { plan, billingCycle: quote.newCycle, surface: "subscription_plans" });
      window.location.assign("/subscription?switched=1");
    } catch (e) {
      setError(e instanceof Error ? e.message : say("ui.couldNotSwitchYourPlan"));
      setUpgradingState(null);
    }
  };

  const handleOfferCheckout = async (offer: EligibleSpecialOffer, paymentMethod: PaymentMethod) => {
    setError("");
    setOfferCheckout({ offerId: offer.id, method: paymentMethod });
    trackProductEvent("checkout_started", {
      plan: offer.plan,
      billingCycle: offer.billingCycle,
      paymentMethod,
      offerId: offer.id,
      surface: "special_offer",
    });
    try {
      if (paymentMethod === "nowpayments") {
        await startNowPaymentsPayment({ plan: offer.plan, billingCycle: offer.billingCycle, offerId: offer.id });
        return;
      }
      if (paymentMethod === "paystack") {
        await startPaystackPayment({ plan: offer.plan, billingCycle: offer.billingCycle, offerId: offer.id });
        return;
      }
      if (paymentMethod === "bachs") {
        await startBachsPayment({ plan: offer.plan, billingCycle: offer.billingCycle, offerId: offer.id });
        return;
      }
      await startFlutterwavePayment({ plan: offer.plan, billingCycle: offer.billingCycle, offerId: offer.id });
    } catch (e) {
      trackProductEvent("payment_failed", {
        plan: offer.plan,
        billingCycle: offer.billingCycle,
        paymentMethod,
        offerId: offer.id,
        surface: "special_offer",
      });
      setError(e instanceof Error ? e.message : say("ui.failedToStartPayment"));
      setOfferCheckout(null);
    }
  };

  if (pricing.loading) {
    return (
      <div className="flex w-full items-center justify-center px-6 py-24">
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 p-6 pb-20 md:p-8">
      {/* Top Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">{say("ui.comparePlans")}</h1>
          <p className="mt-1 text-base text-text-muted">
            {say("ui.chooseAPlanForYourChurchMedia")}
            <Link href="/subscription" className="inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline">
              {say("ui.yourPlanBilling")}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </p>
        </div>

        <div role="group" aria-label={say("ui.billingPeriod2")} className="flex shrink-0 items-center rounded-xl border border-border-subtle bg-surface p-1.5 shadow-xs">
          {(["monthly", "yearly"] as BillingCycle[]).map((cycle) => (
            <button
              key={cycle}
              onClick={() => setBilling(cycle)}
              aria-pressed={billing === cycle}
              className={`flex min-h-[44px] items-center gap-2 rounded-lg px-5 text-base font-semibold capitalize transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue ${
                billing === cycle ? "bg-brand-blue text-white" : "text-text-primary hover:bg-elevated"
              }`}
              type="button"
            >
              {cycle}
              {cycle === "yearly" && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-semibold text-emerald-800">{say("ui.save2Months")}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <PlansHelpStrip />

      {validatedDiscount && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-900 shadow-2xs">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white font-extrabold text-xs shadow-xs">
              %
            </span>
            <div>
              <p className="font-bold text-emerald-950">
                {say.rich("ui.promoCodeAppliedOff", { code: validatedDiscount.code, percentOff: validatedDiscount.percentOff, c1: (chunks) => <span className="font-mono bg-emerald-100 px-1.5 py-0.5 rounded text-emerald-800">{chunks}</span> })}
              </p>
              <p className="text-xs text-emerald-700 mt-0.5">
                {say("ui.enjoyOffForMonthItAppliesTo", { percentOff: validatedDiscount.percentOff, durationMonths: validatedDiscount.durationMonths, value: discountPlanNames.join(", ") })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPromoCode("");
              setDiscountsByPlan({});
            }}
            className="text-xs text-emerald-700 hover:text-emerald-950 font-semibold underline shrink-0 px-2 py-1"
          >
            {say("ui.remove")}
          </button>
        </div>
      )}

      {discountError && promoCode && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" /> {discountError}
        </div>
      )}

      {error && <PlansErrorBanner message={error} />}

      {/* Special Offers Section */}
      {!offersLoading && offers.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{say("ui.availableOffers")}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {say("ui.theseOffersAreBasedOnYourAccount")}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {offers.map((offer) => {
              const original = offer.originalPrice > offer.price ? offer.originalPrice : 0;
              const billingLabel = offer.purchaseKind === "one_time"
                ? say("ui.oneTimePayment2")
                : offer.billingCycle === "yearly"
                  ? say("ui.firstYearlyPayment")
                  : say("ui.firstMonthlyPayment");
              const offerMethods = preferredFirst([
                ...(flutterwaveReady ? (["flutterwave"] as const) : []),
                ...(paystackReady ? (["paystack"] as const) : []),
                ...(bachsReady ? (["bachs"] as const) : []),
              ], adminDefault);
              const offerMethod = resolvePaymentMethod(chosenPaymentMethod, offerMethods, payCountry, adminDefault);
              const isCheckingOutThisOffer = offerCheckout?.offerId === offer.id;
              return (
                <Card key={offer.id} padding="lg" className="border-blue-200 bg-blue-50/40">
                  <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <Badge variant="info" size="sm">
                          <Gift className="mr-1 h-3 w-3" />
                          {offer.badgeText}
                        </Badge>
                        {offer.discountPercent ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                            {say("ui.off5", { discountPercent: offer.discountPercent })}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-xl font-bold text-slate-900">{offer.name}</h3>
                      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{offer.description}</p>
                      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500">
                        <span>{say("ui.access", { value: PLAN_NAMES[offer.plan] })}</span>
                        {offer.accountAgeDays != null && (
                          <span>{say("ui.monthsWithMakechurcheazy", { value: Math.floor(offer.accountAgeDays / 30) })}</span>
                        )}
                        {offer.endsAt && (
                          <span className="inline-flex items-center gap-1">
                            <Clock3 className="h-3.5 w-3.5" />
                            {say("ui.ends", { value: new Date(offer.endsAt).toLocaleDateString(dateLocale()) })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-4 md:w-64 space-y-2.5 shadow-2xs">
                      <div className="mb-2">
                        {original ? (
                          <p className="text-sm font-semibold text-slate-400 line-through">
                            {formatOfferAmount(original, offer.currency, offer.currencySymbol)}
                          </p>
                        ) : null}
                        <p className="text-3xl font-extrabold text-slate-900">
                          {formatOfferAmount(offer.price, offer.currency, offer.currencySymbol)}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-500">{billingLabel}</p>
                      </div>

                      <PaymentMethodChoice
                        groupName={`offer-payment-method-${offer.id}`}
                        methods={offerMethods}
                        copy={paymentMethodCopy}
                        selected={offerMethod}
                        onSelect={setChosenPaymentMethod}
                        onPay={(method) => handleOfferCheckout(offer, method)}
                        payLabel={(method) => paymentMethodCopy[method].label}
                        busy={isCheckingOutThisOffer}
                        busyLabel={
                          offerCheckout?.method === "flutterwave"
                            ? "Processing..."
                            : offerCheckout?.method === "paystack"
                              ? say("ui.connectingPaystack")
                              : offerCheckout?.method === "bachs"
                                ? say("ui.connectingBachsIo")
                                : say("ui.connectingCrypto")
                        }
                        disabled={isAnyUpgrading}
                      />
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Plans Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {plans.map((planKey) => {
          const isCurrent = currentPlanKey === planKey;
          const isPaidCurrent = !isOnTrial && isCurrent;
          // Same plan on the same billing cycle: nothing to change. Another cycle (monthly/yearly) or
          // another plan, up or down, is a change with credit for the unused time.
          const isSamePlanAndCycle = isPaidCurrent && billing === currentCycle;
          const changeQuote = hasPaidPlan && !isSamePlanAndCycle && (planKey === "basic" || planKey === "growth")
            ? quotes[`${planKey}:${billing}`]
            : null;
          const quoteLoading = hasPaidPlan && !isSamePlanAndCycle && (planKey === "basic" || planKey === "growth") && quotes[`${planKey}:${billing}`] === undefined;
          const creditQuote = changeQuote?.eligible ? changeQuote : null;
          const isBlockedByHigherPlan = !isOnTrial && currentPlanKey === "pro" && (planKey === "basic" || planKey === "growth");
          const isGrowth = planKey === "growth";
          const isPro = planKey === "pro";
          const price = pricing.getPlanPrice(planKey, billing);
          // Pro is sold by contact until it has a price: no price, no pay buttons.
          const contactOnly = !pricing.hasPlanPrice(planKey);
          const monthlyEquivalent = billing === "yearly" ? price / 12 : price;
          const paidPeriodDays = billing === "yearly" ? 365 : 30;
          const nextPaymentInDays = paidPeriodDays + trialDaysLeft;
          const introPrice = billing === "monthly" ? pricing.getIntroPrice(planKey) : undefined;
          const planDiscount = discountFor(planKey);
          const isDiscountApplicable = Boolean(planDiscount);
          const discountedPrice = planDiscount
            ? Math.max(1, Math.round(price * (100 - planDiscount.percentOff)) / 100)
            : price;
          const codeNotForThisPlan = Boolean(validatedDiscount) && !planDiscount && (planKey === "basic" || planKey === "growth");
          const needsAdminForMonthly = isYearlySubscriber && billing === "monthly" && (planKey === "basic" || planKey === "growth");
          const discountedMonthlyEquivalent = billing === "yearly" ? discountedPrice / 12 : discountedPrice;

          const planCopy = PLAN_COPY(say)[planKey];

          // Bachs.io, when it charges USD instead of the local price, is not offered
          // on a plan change that has unused days credited to it. Crypto is paid
          // through Bachs.io checkout, so there is no separate crypto option.
          const availableMethods = preferredFirst([
            ...(flutterwaveReady ? (["flutterwave"] as const) : []),
            ...(paystackReady ? (["paystack"] as const) : []),
            ...(bachsReady && (!creditQuote || bachsChargesLocal) ? (["bachs"] as const) : []),
          ], adminDefault);
          const payMethod = resolvePaymentMethod(chosenPaymentMethod, availableMethods, payCountry, adminDefault);
          const isUpgradingThisPlan = upgradingState?.plan === planKey;

          const PlanIcon = PLAN_ICON[planKey];
          const isUpgradeTarget = PLAN_RANK[planKey] > PLAN_RANK[currentPlanKey];
          const planActionLabel = isSamePlanAndCycle
            ? say("ui.renew", { value: PLAN_NAMES[planKey] })
            : isPaidCurrent
            ? say("ui.switchToBilling", { billing: say(billing === "yearly" ? "ui.billingWordYearly" : "ui.billingWordMonthly") })
            : hasPaidPlan
              ? `${isUpgradeTarget ? say("ui.upgradeTo2") : say("ui.switchTo")} ${PLAN_NAMES[planKey]}`
              : say("ui.choose", { value: PLAN_NAMES[planKey] });
          const payOpen = payOpenPlan === planKey;
          const BTN_FILLED = "flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg border-2 border-brand-blue bg-brand-blue px-4 text-lg font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-60";
          const BTN_OUTLINE = "flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg border-2 border-brand-blue bg-surface px-4 text-lg font-semibold text-brand-blue transition-colors hover:bg-brand-blue-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-60";

          return (
            <div
              key={planKey}
              className={`relative flex flex-col rounded-xl bg-surface p-6 ${
                isGrowth ? "border-2 border-brand-blue shadow-md" : "border border-border-subtle shadow-xs"
              }`}
            >
              {/* Plan header */}
              <div className="flex items-start gap-4">
                <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-lg ${PLAN_TINT[planKey]}`} aria-hidden="true">
                  <PlanIcon className="h-7 w-7" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3 className="text-2xl font-bold tracking-tight text-text-primary">{PLAN_NAMES[planKey]}</h3>
                    {(isCurrent || (isOnTrial && isGrowth)) && (
                      <span
                        className={`rounded-full border px-3 py-0.5 text-sm font-semibold ${
                          isOnTrial && isGrowth ? "border-amber-200 bg-amber-50 text-amber-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {isOnTrial && isGrowth ? say("ui.growthTrial2") : say("ui.currentPlan3")}
                      </span>
                    )}
                  </div>
                  <p className="text-base text-text-secondary">
                    {planCopy.inherits ? planCopy.inherits.replace(/:$/, "") : planCopy.subtitle}
                  </p>
                </div>
              </div>

              {/* Price */}
              <div className="mt-6">
                {contactOnly ? (
                  <span className="text-4xl font-bold tracking-tight text-text-primary">{say("ui.letSTalk")}</span>
                ) : (
                  <div className="flex items-baseline gap-2">
                    {isDiscountApplicable ? (
                      <>
                        <span className="text-xl font-semibold text-text-muted line-through">{pricing.formatPrice(monthlyEquivalent)}</span>
                        <span className="text-4xl font-bold tracking-tight text-emerald-600">{pricing.formatPrice(discountedMonthlyEquivalent)}</span>
                      </>
                    ) : (
                      <span className="text-4xl font-bold tracking-tight text-text-primary">{pricing.formatPrice(monthlyEquivalent)}</span>
                    )}
                    <span className="text-lg text-text-muted">{say("ui.month3")}</span>
                  </div>
                )}

                {contactOnly ? (
                  <p className="mt-1 text-sm font-medium text-text-muted">{say("ui.pricingForMultiCampusTeams")}</p>
                ) : planDiscount ? (
                  <p className="mt-1 text-sm font-semibold text-emerald-700">
                    {say("ui.offForMonth", { percentOff: planDiscount.percentOff, durationMonths: planDiscount.durationMonths })}
                  </p>
                ) : billing === "yearly" ? (
                  <p className="mt-1 text-sm font-medium text-text-muted">{say("ui.billedAnnually", { price: pricing.formatPrice(price) })}</p>
                ) : null}

                {codeNotForThisPlan && (
                  <p className="mt-1 text-sm text-text-muted">{say("ui.yourDiscountCodeIsForOnly", { value: listText(discountPlanNames, "and") })}</p>
                )}

                {!contactOnly && !isDiscountApplicable && introPrice && introPrice < price && (
                  <p className="mt-1 text-sm font-semibold text-emerald-700">{say("ui.firstMonth2", { introPrice: pricing.formatPrice(introPrice) })}</p>
                )}
              </div>

              {/* Features */}
              <ul className="mt-6 mb-8 space-y-3">
                {planCopy.features.map((feature) => (
                  <FeatureLine key={feature} label={feature} />
                ))}
              </ul>

              {/* Action */}
              <div className="mt-auto space-y-3">
                {contactOnly && !isPaidCurrent ? (
                  <a href="mailto:support@makechurcheazy.com?subject=MakeChurchEazy%20Pro%20plan" className={BTN_OUTLINE}>
                    {say("ui.contactSales")}
                    <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                  </a>
                ) : needsAdminForMonthly ? (
                  <div className="space-y-2">
                    <a
                      href={contactAdminHref(`Hi MakeChurchEazy, I'm on a yearly plan and I'd like to switch to ${PLAN_NAMES[planKey]} monthly billing.`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={BTN_OUTLINE}
                    >
                      {say("ui.contactAdmin")}
                      <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                    </a>
                    <p className="text-center text-sm text-text-muted">{say("ui.aYearlyPlanCanTBeSwitched")}</p>
                  </div>
                ) : isBlockedByHigherPlan ? (
                  <div className="flex min-h-[52px] w-full items-center justify-center rounded-lg border border-border-subtle bg-elevated px-4 text-base font-semibold text-text-secondary">
                    {say("ui.includedInYourActivePlan")}
                  </div>
                ) : creditQuote?.coversAll ? (
                  <>
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm leading-6 text-emerald-900">
                      <p className="font-semibold">{say("ui.nothingToPay")}</p>
                      <p>
                        {say("ui.yourUnusedDaysOnAreWorthWhich", { daysLeft: creditQuote.daysLeft, value: PLAN_NAMES[currentPlanKey], value2: pricing.formatPrice(creditQuote.creditValue), value3: PLAN_NAMES[planKey], value4: creditQuote.extraDays > 0 ? ` ${say("ui.theRestAddsExtraDays", { extraDays: creditQuote.extraDays })}` : "", value5: new Date(creditQuote.newExpiresAt).toLocaleDateString(dateLocale()) })}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isAnyUpgrading}
                      onClick={() => void handleCreditSwitch(planKey, creditQuote)}
                      className={BTN_FILLED}
                    >
                      {upgradingState?.plan === planKey ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
                      <span>{upgradingState?.plan === planKey ? "Switching..." : say("ui.switchToNow", { value: PLAN_NAMES[planKey] })}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setPayOpenPlan(payOpen ? null : (planKey as PaidPlan))}
                      className={isGrowth ? BTN_FILLED : BTN_OUTLINE}
                    >
                      {planActionLabel}
                    </button>
                    <PlanCheckoutModal
                      open={payOpen}
                      onClose={() => setPayOpenPlan(null)}
                      title={isSamePlanAndCycle ? say("ui.renewPlan", { value: PLAN_NAMES[planKey] }) : isPaidCurrent ? say("ui.switchToBilling2", { value: PLAN_NAMES[planKey], billing: say(billing === "yearly" ? "ui.billingWordYearly" : "ui.billingWordMonthly") }) : say("ui.plan8", { planActionLabel })}
                      planName={PLAN_NAMES[planKey]}
                      Icon={PlanIcon}
                      tintClass={PLAN_TINT[planKey]}
                      cycleLabel={billing === "yearly" ? say("ui.yearlyBilling2") : say("ui.monthlyBilling2")}
                      headlinePrice={pricing.formatPrice(isDiscountApplicable ? discountedPrice : price)}
                      quoteLoading={quoteLoading}
                      creditNote={
                        creditQuote ? (
                          <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-sm leading-6 text-blue-950">
                            <p className="font-semibold">{say("ui.payToday", { value: pricing.formatPrice(creditQuote.amountDue) })}</p>
                            <p>
                              {say("ui.minusCreditForYourUnusedDaysOn", { value: pricing.formatPrice(creditQuote.newPrice), value2: pricing.formatPrice(creditQuote.creditValue), daysLeft: creditQuote.daysLeft, value3: PLAN_NAMES[currentPlanKey] })}
                            </p>
                          </div>
                        ) : isSamePlanAndCycle ? (
                          <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm leading-6 text-emerald-900">
                            {say("ui.renewingEarlyKeepsYourUnusedDaysThey")}
                          </p>
                        ) : undefined
                      }
                      promoCode={promoCode}
                      onPromoChange={(value) => setPromoCode(value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                      discountNote={
                        planDiscount
                          ? say("ui.offForMonth", { percentOff: planDiscount.percentOff, durationMonths: planDiscount.durationMonths })
                          : null
                      }
                      discountError={discountError}
                      methods={availableMethods}
                      copy={paymentMethodCopy}
                      selected={payMethod}
                      onSelect={setChosenPaymentMethod}
                      groupName={`payment-method-${planKey}`}
                      totalDue={pricing.formatPrice(creditQuote ? creditQuote.amountDue : isDiscountApplicable ? discountedPrice : price)}
                      providerName={(method) => PAY_WITH_LABEL[method]}
                      onPay={(method) => handleUpgrade(planKey, method)}
                      busy={isUpgradingThisPlan}
                      busyLabel={
                        upgradingState?.method === "flutterwave"
                          ? "Processing..."
                          : upgradingState?.method === "paystack"
                            ? say("ui.connectingPaystack")
                            : upgradingState?.method === "bachs"
                              ? say("ui.connectingBachsIo")
                              : say("ui.connectingCrypto")
                      }
                      disabled={isAnyUpgrading}
                    />
                  </>
                )}

                {isOnTrial && trialDaysLeft > 0 && !isPaidCurrent && (
                  <p className="text-center text-sm leading-5 text-text-muted">
                    {say("ui.yourTrialDaysWillBeAddedTo", { trialDaysLeft })}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Discount code and jump to the full comparison */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border-subtle bg-surface px-5 py-4 shadow-xs">
        <label className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Tag className="h-6 w-6 text-text-secondary" aria-hidden="true" />
          <span className="text-lg font-semibold text-text-primary">{say("ui.haveADiscountCode")}</span>
          <input
            value={promoCode}
            onChange={(event) => setPromoCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
            placeholder="DISCOUNT"
            aria-label={say("ui.discountCode")}
            className="h-10 w-36 rounded-lg border border-border-subtle bg-surface px-3 text-base font-semibold uppercase text-text-primary outline-none placeholder:text-text-muted focus-visible:border-brand-blue focus-visible:ring-2 focus-visible:ring-brand-blue/30"
          />
        </label>
        <a href="#compare" className="ml-auto inline-flex items-center gap-2 py-2 text-lg font-semibold text-brand-blue hover:underline">
          {say("ui.compareAllFeatures")}
          <ArrowDown className="h-5 w-5" aria-hidden="true" />
        </a>
      </div>

      <PlansPaymentHelp />

      {/* Feature Comparison Table Synchronized from /pricing */}
      <section id="compare" className="scroll-mt-6 pt-8">
        <div className="mb-4">
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900">{say("ui.featureComparison")}</h2>
          <p className="text-sm text-slate-500">
            {say("ui.compareAllFeaturesAndCapabilitiesSideBy")}
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80">
                  <th scope="col" className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    {say("ui.feature")}
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-center text-xs font-bold uppercase tracking-wider text-slate-700">
                    {say("ui.basic")}
                  </th>
                  <th scope="col" className="bg-[#EFF6FF]/70 px-5 py-3.5 text-center text-xs font-bold uppercase tracking-wider text-[#0238E9]">
                    {say("ui.growth")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                <CompareRow
                  label={say("ui.monthlyPricing")}
                  basic={pricing.formatPrice(pricing.getPlanPrice("basic", "monthly")) + "/mo"}
                  growth={pricing.formatPrice(pricing.getPlanPrice("growth", "monthly")) + "/mo"}
                />
                <CompareRow
                  label={say("ui.songsLyricsMedia")}
                  basic={say("ui.unlimitedLocal")}
                  growth={say("ui.unlimitedLocalCloud")}
                />
                <CompareRow
                  label={say("ui.lowerThirds2")}
                  basic={say("ui.unlimited")}
                  growth={say("ui.unlimited")}
                />
                <CompareRow
                  label={say("ui.cloudStorage2")}
                  basic="5 GB"
                  growth="20 GB"
                />
                <CompareRow
                  label={say("ui.multiViewLayouts")}
                  basic="5 layouts"
                  growth={say("ui.all19YourOwn")}
                />
                <CompareRow
                  label={say("ui.multiViewScreens")}
                  basic={say("ui.readyMade")}
                  growth={say("ui.readyMadeBuildYourOwn")}
                />
                <CompareRow
                  label={say("ui.multiViewSavedMomentsAutomaticVerseLayout")}
                  basic={false}
                  growth={true}
                />
                <CompareRow
                  label={say("ui.obsMultistream")}
                  basic="10 Hours/mo"
                  growth="20 Hours/mo"
                />
                <CompareRow
                  label={say("ui.bibleVersions2")}
                  basic={say("ui.unlimitedAll")}
                  growth={say("ui.unlimitedAll")}
                />
                <CompareRow
                  label={say("ui.autoObsSceneSourceCreation")}
                  basic={true}
                  growth={true}
                />
                <CompareRow
                  label={say("ui.speechToScriptureHours")}
                  basic="4 Hours/mo"
                  growth="10 Hours/mo"
                />
                <CompareRow
                  label={say("ui.speechToScriptureTopUps")}
                  basic={say("ui.included")}
                  growth={say("ui.included")}
                />
                <CompareRow
                  label={say("ui.cloudSyncAcrossOperators2")}
                  basic={false}
                  growth={true}
                />
                <CompareRow
                  label={say("ui.mobileControlApp2")}
                  basic={false}
                  growth={true}
                />
                <CompareRow
                  label={say("ui.sermonNotesExport2")}
                  basic={false}
                  growth={true}
                />
                <CompareRow
                  label={say("ui.supportChannel")}
                  basic={say("ui.standardEmail")}
                  growth={say("ui.prioritySupport2")}
                />
                <CompareRow
                  label={say("ui.onlineRemoteLaptopControl")}
                  basic={false}
                  growth={false}
                />
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <PlansFloatingHelp />
    </div>
  );
}

function FeatureLine({ label }: { label: string }) {
  return (
    <li className="flex items-start gap-3 text-base text-text-primary">
      <CircleCheck className="mt-0.5 h-6 w-6 shrink-0 text-brand-blue" strokeWidth={1.75} aria-hidden="true" />
      <span>{label}</span>
    </li>
  );
}

function CompareRow({
  label,
  basic,
  growth,
}: {
  label: string;
  basic: string | boolean;
  growth: string | boolean;
}) {
  return (
    <tr className="hover:bg-slate-50/60 transition-colors">
      <td className="px-5 py-3.5 text-sm font-medium text-slate-800">{label}</td>
      <CompareCell value={basic} />
      <CompareCell value={growth} highlighted="growth" />
    </tr>
  );
}

function CompareCell({
  value,
  highlighted,
}: {
  value: string | boolean;
  highlighted?: "growth";
}) {
  const bgClass =
    highlighted === "growth"
      ? "bg-[#EFF6FF]/40"
      : "";
  const textClass =
    highlighted === "growth"
      ? "text-[#0238E9] font-bold"
      : "text-slate-600";

  if (typeof value === "boolean") {
    return (
      <td className={`px-5 py-3.5 text-center ${bgClass}`}>
        {value ? (
          <CheckCircle2 className={`mx-auto h-4 w-4 ${highlighted === "growth" ? "text-[#0238E9]" : "text-emerald-500"}`} />
        ) : (
          <span className="text-slate-300 font-bold">-</span>
        )}
      </td>
    );
  }

  return (
    <td className={`px-5 py-3.5 text-center text-sm font-medium ${bgClass} ${textClass}`}>
      {value}
    </td>
  );
}
