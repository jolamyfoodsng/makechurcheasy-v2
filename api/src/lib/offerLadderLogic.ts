/**
 * Pure rules for win-back offer ladders.
 *
 * Nothing in this file touches the database, the network or the clock (the
 * caller passes `now`), so every rule can be unit-tested. The database side
 * lives in offerJourneys.ts.
 *
 * Vocabulary:
 *  - Ladder: ordered rungs for one situation (for example "free trial ended").
 *  - Rung: what is offered, how long it stays open, and how long to wait
 *    after the previous offer closed before this one opens.
 *  - Offer: one rung issued to one user.
 *  - Journey: one user's position on one ladder.
 *
 * Free time is always the Basic plan (see FREE_PERIOD_PLAN).
 */
import { createHash } from "node:crypto";

export const DAY_MS = 24 * 60 * 60 * 1000;

/** The plan a free period grants. Growth costs real money (voice AI), Basic does not. */
export const FREE_PERIOD_PLAN = "basic" as const;

/** After a free period that also carries a discount, the discount stays valid this long. */
export const DISCOUNT_AFTER_FREE_DAYS = 7;

export type OfferKind = "percent_off" | "free_period" | "trial_extension";
export type OfferPlan = "basic" | "growth";
export type OfferBillingCycle = "monthly" | "yearly";
export type LadderTrigger = "trial_ending" | "light_use_trial" | "trial_expired" | "downgraded_to_free" | "ladder_restart";
export type OfferStatus =
  | "issued"
  | "seen"
  | "clicked"
  | "claimed"
  | "redeemed"
  | "expired"
  | "suppressed"
  | "superseded";
export type JourneyState = "open" | "closed" | "sunset" | "holdout";

export interface OfferRung {
  id: string;
  label: string;
  /** Days to wait after the previous offer closed (or after the ladder's anchor for rung 1). */
  waitDays: number;
  /** Days the offer stays open once issued. */
  openDays: number;
  /** Extra days added to an active trial. Exclusive with freeDays and percentOff. */
  trialExtensionDays: number;
  /** Days of the Basic plan with no card. */
  freeDays: number;
  /** Percent off, 0 for none. */
  percentOff: number;
  /** Months the percent-off lasts (monthly billing). */
  discountMonths: number;
  /** One-time bundle: pay for this many months (0 for no bundle). */
  payMonths: number;
  /** One-time bundle: months of the plan that payment gives. */
  getMonths: number;
  plans: OfferPlan[];
  billingCycle: OfferBillingCycle;
  emailEnabled: boolean;
  emailSubject: string;
  /** Headline for the pop-up and the email. */
  title: string;
  /** Body text for the pop-up and the email. */
  message: string;
  ctaLabel: string;
}

export interface OfferLadder {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  trigger: LadderTrigger;
  /** Prefix of the generated discount codes, e.g. COMEBACK gives COMEBACK-R1. */
  codePrefix: string;
  /** light_use_trial only: most days with real use that still counts as light use. */
  lightUseMaxDays: number;
  /** light_use_trial only: days without use before the user counts as idle. */
  idleDays: number;
  /** The ladder waits while the user has used the app in this many days. 0 never pauses. */
  pauseIfActiveDays: number;
  /**
   * Rungs that give free time are passed over for anyone with more use days than
   * this since the ladder's anchor. Free time is for people who have barely tried
   * the app; everyone else gets price cuts only. 0 turns the check off.
   */
  freeMaxUseDays: number;
  /** ladder_restart only: the ladder whose finished journeys can start this one. */
  sourceLadderId: string | null;
  /** ladder_restart only: days after the source ladder finished before this one may start. */
  cooldownDays: number;
  rungs: OfferRung[];
}

export interface OfferSettings {
  /** Global kill switch. Nothing is issued while this is false. */
  enabled: boolean;
  /** Percent of eligible users held back with no offers, to measure what the offers add. */
  holdoutPercent: number;
  /** Most free days (free periods plus trial extensions) one user may ever receive. */
  maxFreeDaysPerUser: number;
  /** Most offers one user may be issued in any 90 days. */
  maxOffersPer90Days: number;
  /** Most free-time offers (free periods and trial extensions) issued to all users in a rolling 7 days. 0 means no limit. */
  weeklyFreeGrantBudget: number;
  /** Most offer emails one user may receive in any 7 days. */
  maxEmailsPer7Days: number;
  /** Most new offers one daily run may issue, so turning a ladder on never floods thousands of people at once. */
  maxNewOffersPerRun: number;
}

export const DEFAULT_OFFER_SETTINGS: OfferSettings = {
  enabled: false,
  holdoutPercent: 10,
  maxFreeDaysPerUser: 60,
  maxOffersPer90Days: 5,
  weeklyFreeGrantBudget: 0,
  maxEmailsPer7Days: 1,
  maxNewOffersPerRun: 100,
};

function rung(partial: Partial<OfferRung> & Pick<OfferRung, "id" | "label" | "title" | "message" | "ctaLabel" | "emailSubject">): OfferRung {
  return {
    waitDays: 0,
    openDays: 7,
    trialExtensionDays: 0,
    freeDays: 0,
    percentOff: 0,
    discountMonths: 1,
    payMonths: 0,
    getMonths: 0,
    plans: ["basic"],
    billingCycle: "monthly",
    emailEnabled: true,
    ...partial,
  };
}

export const DEFAULT_LADDERS: OfferLadder[] = [
  {
    id: "trial_ending",
    name: "Trial ending (random offer)",
    description:
      "Shown from 2 days before the free trial ends through the last day, to people who used the app on 3 or more days. Each person gets one of these offers at random. All are one-time payments.",
    enabled: false,
    trigger: "trial_ending",
    codePrefix: "LASTDAYS",
    lightUseMaxDays: 1,
    idleDays: 5,
    pauseIfActiveDays: 0,
    freeMaxUseDays: 0,
    sourceLadderId: null,
    cooldownDays: 0,
    rungs: [
      rung({
        id: "r1",
        label: "3 months, half price",
        payMonths: 1.5,
        getMonths: 3,
        title: "3 months of Basic at half price",
        message:
          "Your free trial is almost over. Get 3 months of Basic for {offer_price} instead of {offer_was}, paid once.",
        ctaLabel: "Get 3 months at half price",
        emailSubject: "3 months of Basic at half price",
      }),
      rung({
        id: "r2",
        label: "Pay 1 month, get 2",
        payMonths: 1,
        getMonths: 2,
        title: "Pay for 1 month, get 2",
        message: "Your free trial is almost over. Pay {offer_price} instead of {offer_was} and get 2 months of Basic.",
        ctaLabel: "Get 2 months",
        emailSubject: "Pay for 1 month of Basic, get 2",
      }),
      rung({
        id: "r3",
        label: "Pay 3 months, get 6",
        payMonths: 3,
        getMonths: 6,
        title: "Pay for 3 months, get 6",
        message: "Your free trial is almost over. Pay {offer_price} instead of {offer_was} and use Basic for 6 months.",
        ctaLabel: "Get 6 months",
        emailSubject: "6 months of Basic for the price of 3",
      }),
    ],
  },
  {
    id: "light_use_rescue",
    name: "Light-use trial rescue",
    description:
      "Someone tried the app on one day, then went quiet during their trial. Offer extra trial days, once.",
    enabled: false,
    trigger: "light_use_trial",
    codePrefix: "RESCUE",
    lightUseMaxDays: 1,
    idleDays: 5,
    pauseIfActiveDays: 0,
    freeMaxUseDays: 0,
    sourceLadderId: null,
    cooldownDays: 0,
    rungs: [
      rung({
        id: "r1",
        label: "+21 trial days",
        waitDays: 0,
        openDays: 7,
        trialExtensionDays: 21,
        title: "Take 3 more weeks to try it",
        message:
          "You tried MakeChurchEazy, but didn't get much time with it. We've added 21 more days so your team can try it on a real service.",
        ctaLabel: "Add 21 days to my trial",
        emailSubject: "3 more weeks to try MakeChurchEazy",
      }),
    ],
  },
  {
    id: "post_trial_winback",
    name: "After the free trial",
    description:
      "Free trial ended and the church is still on Free. Price cuts come first, getting deeper each time; a free month comes last, and only for people who have barely used the app. Then the ladder stops.",
    enabled: false,
    trigger: "trial_expired",
    codePrefix: "COMEBACK",
    lightUseMaxDays: 1,
    idleDays: 5,
    pauseIfActiveDays: 7,
    freeMaxUseDays: 2,
    sourceLadderId: null,
    cooldownDays: 0,
    rungs: [
      rung({
        id: "r1",
        label: "Pay 1 month, get 2",
        waitDays: 7,
        openDays: 7,
        percentOff: 50,
        discountMonths: 2,
        title: "Two months for the price of one",
        message:
          "Your free trial has ended, but your church setup is still here. Subscribe to Basic and your second month is on us.",
        ctaLabel: "Get 2 months for the price of 1",
        emailSubject: "Pay for 1 month of Basic, get 2",
      }),
      rung({
        id: "r2",
        label: "Pay half, get 2 months",
        waitDays: 7,
        openDays: 7,
        percentOff: 75,
        discountMonths: 2,
        title: "Two months of Basic for half the price of one",
        message:
          "Pay half of one month and get 2 months of Basic. Your songs, media and themes are ready for Sunday.",
        ctaLabel: "Get 2 months for half price",
        emailSubject: "2 months of Basic for half the price of 1",
      }),
      rung({
        id: "r3",
        label: "We've missed you: 30 days free",
        waitDays: 32,
        openDays: 10,
        freeDays: 30,
        title: "We've missed you: a month on us",
        message:
          "Come back and use Basic free for 30 days. No card needed, and everything you set up is still here.",
        ctaLabel: "Start my free month",
        emailSubject: "We've missed you: a free month of Basic",
      }),
    ],
  },
  {
    id: "downgrade_winback",
    name: "After leaving a paid plan",
    description:
      "A paying church moved back to Free. Price cuts only, never free time: they have already paid once. Then the ladder stops.",
    enabled: false,
    trigger: "downgraded_to_free",
    codePrefix: "WELCOMEBACK",
    lightUseMaxDays: 1,
    idleDays: 5,
    pauseIfActiveDays: 7,
    freeMaxUseDays: 0,
    sourceLadderId: null,
    cooldownDays: 0,
    rungs: [
      rung({
        id: "r1",
        label: "Pay 1 month, get 2",
        waitDays: 7,
        openDays: 7,
        percentOff: 50,
        discountMonths: 2,
        title: "Welcome back: two months for the price of one",
        message:
          "Your plan has ended, but everything you set up is still here. Come back to Basic and your second month is on us.",
        ctaLabel: "Get 2 months for the price of 1",
        emailSubject: "Come back to Basic: pay for 1 month, get 2",
      }),
      rung({
        id: "r2",
        label: "Pay half, get 2 months",
        waitDays: 14,
        openDays: 7,
        percentOff: 75,
        discountMonths: 2,
        title: "Our best offer to come back",
        message:
          "Pay half of one month and get 2 months of Basic. It's the best we can do, and it's open for a week.",
        ctaLabel: "Get 2 months for half price",
        emailSubject: "Our best offer to come back: 2 months for half the price of 1",
      }),
    ],
  },
  {
    id: "post_trial_restart",
    name: "We've missed you (second chance)",
    description:
      "Starts once, a few months after the After-the-free-trial ladder finished with no sale, for people still on Free. Smaller offers than the first time, price cuts only. Then it stops for good.",
    enabled: false,
    trigger: "ladder_restart",
    codePrefix: "MISSYOU",
    lightUseMaxDays: 1,
    idleDays: 5,
    pauseIfActiveDays: 7,
    freeMaxUseDays: 0,
    sourceLadderId: "post_trial_winback",
    cooldownDays: 120,
    rungs: [
      rung({
        id: "r1",
        label: "30% off, 2 months",
        waitDays: 0,
        openDays: 7,
        percentOff: 30,
        discountMonths: 2,
        title: "We've missed you: 30% off Basic",
        message:
          "It's been a while, and everything you set up is still here. Take 30% off Basic for your first 2 months and start presenting again.",
        ctaLabel: "Get 30% off",
        emailSubject: "We've missed you: 30% off Basic for 2 months",
      }),
      rung({
        id: "r2",
        label: "Half price, 1 month",
        waitDays: 14,
        openDays: 7,
        percentOff: 50,
        discountMonths: 1,
        title: "Half price on your first month of Basic",
        message:
          "One last offer for now: 50% off your first month of Basic. After it ends, we won't send more offers.",
        ctaLabel: "Get 50% off",
        emailSubject: "Last offer: half price on your first month of Basic",
      }),
    ],
  },
];

// ── Rung helpers ───────────────────────────────────────────────────────────

export function rungKind(r: Pick<OfferRung, "trialExtensionDays" | "freeDays" | "percentOff">): OfferKind {
  if (r.trialExtensionDays > 0) return "trial_extension";
  if (r.freeDays > 0) return "free_period";
  return "percent_off";
}

/** True when claiming this rung means a grant (no payment), not a discount at checkout. */
export function rungNeedsClaim(r: Pick<OfferRung, "trialExtensionDays" | "freeDays" | "percentOff">): boolean {
  return rungKind(r) !== "percent_off";
}

export function describeRung(
  r: Pick<OfferRung, "trialExtensionDays" | "freeDays" | "percentOff" | "discountMonths"> &
    Partial<Pick<OfferRung, "payMonths" | "getMonths">>,
): string {
  const months = (n: number) => `${n} month${n === 1 ? "" : "s"}`;
  if (r.getMonths) return `Pay for ${months(r.payMonths || 0)}, get ${months(r.getMonths)}`;
  if (r.trialExtensionDays > 0) return `+${r.trialExtensionDays} days on your trial`;
  const discount = r.percentOff > 0 ? `${r.percentOff}% off for ${months(r.discountMonths)}` : "";
  if (r.freeDays > 0) {
    const free = `${r.freeDays} days of Basic free`;
    return discount ? `${free}, then ${discount}` : free;
  }
  return discount || "No offer";
}

/** Code for a percent-off rung, e.g. COMEBACK-R2. Always matches normalizeDiscountCode. */
export function offerCodeFor(ladder: Pick<OfferLadder, "codePrefix">, rungIndex: number): string {
  const prefix = String(ladder.codePrefix || "OFFER").toUpperCase().replace(/[^A-Z0-9_-]/g, "") || "OFFER";
  return `${prefix}-R${rungIndex + 1}`;
}

export function claimPath(ladderId: string, rungId: string): string {
  return `/offers/claim?ladder=${encodeURIComponent(ladderId)}&rung=${encodeURIComponent(rungId)}`;
}

export function plansPath(code: string, plan: OfferPlan, billingCycle: OfferBillingCycle): string {
  return `/subscription/plans?promo=${encodeURIComponent(code)}&plan=${encodeURIComponent(plan)}&billing=${encodeURIComponent(billingCycle)}`;
}

export interface RungButton {
  id: string;
  label: string;
  url: string;
  style: "primary" | "secondary" | "link";
}

/** The pop-up buttons for a rung: a claim button for free kinds, a checkout button for discounts. */
export function buildRungButtons(ladder: OfferLadder, rungIndex: number): RungButton[] {
  const r = ladder.rungs[rungIndex];
  if (!r) return [];
  const buttons: RungButton[] = [];
  if (rungNeedsClaim(r)) {
    buttons.push({ id: "claim", label: r.ctaLabel, url: claimPath(ladder.id, r.id), style: "primary" });
    if (r.percentOff > 0) {
      buttons.push({
        id: "subscribe",
        label: `Or subscribe at ${r.percentOff}% off`,
        url: plansPath(offerCodeFor(ladder, rungIndex), r.plans[0] || "basic", r.billingCycle),
        style: "secondary",
      });
    }
  } else {
    buttons.push({
      id: "subscribe",
      label: r.ctaLabel,
      url: plansPath(offerCodeFor(ladder, rungIndex), r.plans[0] || "basic", r.billingCycle),
      style: "primary",
    });
  }
  return buttons;
}

// ── Sanitising admin input ─────────────────────────────────────────────────

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function text(value: unknown, fallback: string, max: number): string {
  const s = typeof value === "string" ? value.trim() : "";
  return (s || fallback).slice(0, max);
}

function slug(value: unknown, fallback: string): string {
  const s = String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return (s || fallback).slice(0, 40);
}

export function sanitizeRung(raw: Partial<OfferRung> | null | undefined, fallback: OfferRung): OfferRung {
  const r = raw || {};
  let trialExtensionDays = num(r.trialExtensionDays, fallback.trialExtensionDays, 0, 60);
  let freeDays = num(r.freeDays, fallback.freeDays, 0, 90);
  let percentOff = num(r.percentOff, fallback.percentOff, 0, 90);
  let getMonths = num(r.getMonths, fallback.getMonths, 0, 12);
  // Half months are allowed (3 months at half price is paying 1.5).
  const rawPay = Number(r.payMonths ?? fallback.payMonths);
  let payMonths = getMonths > 0 && Number.isFinite(rawPay) ? Math.min(getMonths, Math.max(0.5, Math.round(rawPay * 2) / 2)) : 0;
  if (getMonths > 0) {
    trialExtensionDays = 0;
    freeDays = 0;
    percentOff = 0;
  } else {
    payMonths = 0;
  }
  // A trial extension is its own kind of offer; it cannot be combined.
  if (trialExtensionDays > 0) {
    freeDays = 0;
    percentOff = 0;
  }
  // A rung must offer something; fall back rather than store an empty offer.
  if (trialExtensionDays === 0 && freeDays === 0 && percentOff === 0 && getMonths === 0) {
    trialExtensionDays = fallback.trialExtensionDays;
    freeDays = fallback.freeDays;
    percentOff = fallback.percentOff;
    getMonths = fallback.getMonths;
    payMonths = fallback.payMonths;
  }
  const plans = (Array.isArray(r.plans) ? r.plans : fallback.plans).filter(
    (p): p is OfferPlan => p === "basic" || p === "growth",
  );
  return {
    id: slug(r.id, fallback.id),
    label: text(r.label, fallback.label, 80),
    waitDays: num(r.waitDays, fallback.waitDays, 0, 365),
    openDays: num(r.openDays, fallback.openDays, 1, 60),
    trialExtensionDays,
    freeDays,
    percentOff,
    discountMonths: num(r.discountMonths, fallback.discountMonths, 1, 12),
    payMonths,
    getMonths,
    plans: plans.length > 0 ? Array.from(new Set(plans)) : fallback.plans,
    billingCycle: r.billingCycle === "yearly" ? "yearly" : r.billingCycle === "monthly" ? "monthly" : fallback.billingCycle,
    emailEnabled: typeof r.emailEnabled === "boolean" ? r.emailEnabled : fallback.emailEnabled,
    emailSubject: text(r.emailSubject, fallback.emailSubject, 120),
    title: text(r.title, fallback.title, 120),
    message: text(r.message, fallback.message, 600),
    ctaLabel: text(r.ctaLabel, fallback.ctaLabel, 40),
  };
}

export function sanitizeLadder(raw: Partial<OfferLadder> | null | undefined, fallback: OfferLadder): OfferLadder {
  const l = raw || {};
  const inputRungs = Array.isArray(l.rungs) ? l.rungs.slice(0, 10) : null;
  let rungs: OfferRung[];
  if (inputRungs && inputRungs.length > 0) {
    rungs = inputRungs.map((candidate, index) => {
      const base = fallback.rungs[index] || fallback.rungs[fallback.rungs.length - 1];
      // Rung ids are positional (r1, r2, ...): they identify the rung's pop-up,
      // code and issued offers, so they must never be renamed or reordered.
      return { ...sanitizeRung(candidate, base), id: `r${index + 1}` };
    });
  } else {
    rungs = fallback.rungs;
  }
  return {
    id: fallback.id,
    name: text(l.name, fallback.name, 80),
    description: text(l.description, fallback.description, 300),
    enabled: typeof l.enabled === "boolean" ? l.enabled : fallback.enabled,
    trigger: fallback.trigger,
    codePrefix: fallback.codePrefix,
    lightUseMaxDays: num(l.lightUseMaxDays, fallback.lightUseMaxDays, 1, 10),
    idleDays: num(l.idleDays, fallback.idleDays, 1, 30),
    pauseIfActiveDays: num(l.pauseIfActiveDays, fallback.pauseIfActiveDays, 0, 60),
    freeMaxUseDays: num(l.freeMaxUseDays, fallback.freeMaxUseDays, 0, 60),
    sourceLadderId: fallback.sourceLadderId,
    cooldownDays: fallback.trigger === "ladder_restart" ? num(l.cooldownDays, fallback.cooldownDays, 14, 730) : 0,
    rungs,
  };
}

export function sanitizeSettings(raw: Partial<OfferSettings> | null | undefined): OfferSettings {
  const s = raw || {};
  const d = DEFAULT_OFFER_SETTINGS;
  return {
    enabled: typeof s.enabled === "boolean" ? s.enabled : d.enabled,
    holdoutPercent: num(s.holdoutPercent, d.holdoutPercent, 0, 50),
    maxFreeDaysPerUser: num(s.maxFreeDaysPerUser, d.maxFreeDaysPerUser, 0, 365),
    maxOffersPer90Days: num(s.maxOffersPer90Days, d.maxOffersPer90Days, 1, 20),
    weeklyFreeGrantBudget: num(s.weeklyFreeGrantBudget, d.weeklyFreeGrantBudget, 0, 100_000),
    maxEmailsPer7Days: num(s.maxEmailsPer7Days, d.maxEmailsPer7Days, 1, 7),
    maxNewOffersPerRun: num(s.maxNewOffersPerRun, d.maxNewOffersPerRun, 1, 5000),
  };
}

/** Stored ladders override the built-in ones by id. Ladders the code does not know are ignored. */
export function mergeLadders(stored: Array<Partial<OfferLadder>> | null | undefined): OfferLadder[] {
  const byId = new Map((stored || []).map((ladder) => [String(ladder.id || ""), ladder]));
  return DEFAULT_LADDERS.map((fallback) => sanitizeLadder(byId.get(fallback.id), fallback));
}

// ── Email and pop-up hero ──────────────────────────────────────────────────

export interface OfferHero {
  subject: string;
  preheader: string;
  headline: string;
  highlight: string;
  intro: string;
  offer: string;
  terms: string;
  action: string;
  isTrial: boolean;
}

/** Resolve copy independently of the in-app offer. Only replace built-in text. */
export function heroForRung(ladder: Pick<OfferLadder, "trigger">, rung: OfferRung): OfferHero {
  const original = DEFAULT_LADDERS.find((l) => l.trigger === ladder.trigger)?.rungs.find((r) => r.id === rung.id);
  const { trialExtensionDays: extra, freeDays, percentOff, discountMonths } = rung;
  const plan = rung.plans[0] === "growth" ? "Growth" : "Basic";
  const period = discountMonths === 1 ? "month" : `${discountMonths} months`;
  const saving = `${percentOff}% off ${plan}`;
  const term = rung.billingCycle === "yearly" ? "your first annual payment" : `your first ${period}`;
  if (rung.getMonths > 0) {
    const what = describeRung(rung);
    return {
      subject: rung.emailSubject,
      preheader: `${what}. One payment, nothing renews by itself.`,
      headline: "Before your",
      highlight: "trial ends.",
      intro: rung.message,
      offer: what,
      terms: "One payment. Nothing is charged again unless you choose to pay.",
      action: rung.ctaLabel,
      isTrial: false,
    };
  }
  const isTrial = extra > 0;
  const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  let copy: Omit<OfferHero, "isTrial">;
  if (isTrial) {
    copy = {
      subject: `A gift from our team — ${extra} more day${extra === 1 ? "" : "s"} free`,
      preheader: "We’d love you to have more time to enjoy MakeChurchEazy with your church.",
      headline: "A gift for",
      highlight: "your church.",
      intro: `Our team is giving your church ${extra} extra day${extra === 1 ? "" : "s"} free to try MakeChurchEazy.\n\n${extra === 21 ? "That’s three more Sundays to enjoy it with your team and see how it fits into your services." : "Take your time and enjoy using it with your team."}`,
      offer: `${extra} extra day${extra === 1 ? "" : "s"} free`,
      terms: "When you claim your gift, we’ll add it to the time you have left.",
      action: `Claim my ${extra} free day${extra === 1 ? "" : "s"}`,
    };
  } else if (freeDays > 0) {
    copy = {
      subject: `${freeDays} free day${freeDays === 1 ? "" : "s"} for your church`,
      preheader: "We’d love to welcome you back. No card needed.",
      headline: `${days(freeDays)}.`,
      highlight: "On us.",
      intro: `How have things been at church since you tried MakeChurchEazy? We’d love to know how it went for your team.\n\nIf you’d like to give it another go, we’ll cover the next ${days(freeDays)} for your church.`,
      offer: `Basic is free for ${days(freeDays)}`,
      terms: "No card needed. You’ll go back to the free plan unless you choose to pay.",
      action: `Claim my ${freeDays} free day${freeDays === 1 ? "" : "s"}`,
    };
  } else {
    const returning = ladder.trigger === "downgraded_to_free";
    const restart = ladder.trigger === "ladder_restart";
    const invitation = percentOff === 50 && rung.billingCycle === "monthly" && discountMonths === 2
      ? `We’d love to welcome your church back with two months of ${plan} at half price.`
      : `We’d love to welcome you back with ${saving} for ${term}.`;
    copy = {
      subject: returning ? "We’ve missed you. How’s your church doing?" : restart ? "It’s been a while. How are you?" : "How did your time with MakeChurchEazy go?",
      preheader: `Come back and enjoy ${saving} for ${term}.`,
      headline: returning ? "We’ve" : restart ? "It’s been" : "How did",
      highlight: returning ? "missed you." : restart ? "a while." : "it go?",
      intro: returning
        ? `It’s been a while. How have you and your church been?\n\nIt meant a lot to us to be part of your Sundays. Can we ask what made you step away? If there’s something we could have done better, we’d like to know.\n\n${invitation}`
        : restart
          ? `How have Sunday services been going for your team? It’s been a few months since you tried MakeChurchEazy, and we wanted to check in.\n\n${invitation}`
          : `Thank you for giving MakeChurchEazy a try. Did you get to use it during a Sunday service before your trial ended?\n\nIf something made it hard for your church to continue, would you tell us what happened?\n\n${invitation}`,
      offer: saving,
      terms: `For ${term}. After that, the usual ${rung.billingCycle} price applies.`,
      action: `Come back and save ${percentOff}%`,
    };
  }
  return {
    ...copy,
    isTrial,
    subject: rung.emailSubject === original?.emailSubject ? copy.subject : rung.emailSubject,
    intro: rung.message === original?.message ? copy.intro : rung.message,
    action: rung.ctaLabel === original?.ctaLabel ? copy.action : rung.ctaLabel,
  };
}

// ── Holdout ────────────────────────────────────────────────────────────────

/** Stable per user: the same user is always in or out of the holdout. */
export function isHoldoutUser(userId: string, percent: number, salt = "offer-holdout-v1"): boolean {
  if (percent <= 0) return false;
  const digest = createHash("sha256").update(`${salt}:${userId}`).digest();
  const bucket = digest.readUInt32BE(0) % 100;
  return bucket < percent;
}

// ── Trigger: light use during a trial ──────────────────────────────────────

export interface TrialUseSummary {
  trialEndsAt: string | null;
  /** Distinct calendar days with a real use event since the trial started. */
  useDays: number;
  lastUseAt: string | null;
}

export function qualifiesAsLightUse(
  summary: TrialUseSummary,
  ladder: Pick<OfferLadder, "lightUseMaxDays" | "idleDays">,
  now: Date,
): boolean {
  if (!summary.trialEndsAt || new Date(summary.trialEndsAt).getTime() <= now.getTime()) return false;
  if (summary.useDays < 1 || summary.useDays > ladder.lightUseMaxDays) return false;
  if (!summary.lastUseAt) return false;
  const idleMs = now.getTime() - new Date(summary.lastUseAt).getTime();
  return idleMs >= ladder.idleDays * DAY_MS;
}

// ── Trigger: trial about to end ────────────────────────────────────────────

/** The offer starts this many calendar days before the trial's last day. */
export const TRIAL_ENDING_LEAD_DAYS = 2;
/** Days of real use during the trial needed to get an end-of-trial offer. */
export const TRIAL_ENDING_MIN_USE_DAYS = 3;

/** Churches are dated in Lagos time (UTC+1, no daylight saving). */
const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const lagosDay = (ms: number) => Math.floor((ms + LAGOS_OFFSET_MS) / DAY_MS);

/** Calendar days until the trial's last day: 2, 1, then 0 on the day itself. */
export function daysUntilTrialEnd(trialEndsAt: string, now: Date): number {
  return lagosDay(new Date(trialEndsAt).getTime()) - lagosDay(now.getTime());
}

/** The offer closes at the end of the trial's last day. */
export function trialEndingClosesAt(trialEndsAt: string): string {
  return new Date((lagosDay(new Date(trialEndsAt).getTime()) + 1) * DAY_MS - LAGOS_OFFSET_MS - 1000).toISOString();
}

/** Which of the offers a person gets: random across people, always the same for one person. */
export function variantIndex(userId: string, count: number): number {
  const digest = createHash("sha256").update(`trial-ending-v1:${userId}`).digest();
  return count > 0 ? digest.readUInt32BE(0) % count : 0;
}

// ── The decision ───────────────────────────────────────────────────────────

export interface OfferRecordLite {
  rungIndex: number;
  status: OfferStatus;
  /** When the offer stops being open or occupying (ISO). */
  closesAt: string;
  issuedAt: string;
}

const OCCUPYING: ReadonlySet<OfferStatus> = new Set(["issued", "seen", "clicked", "claimed"]);

export type JourneyDecision =
  | { action: "issue"; rungIndex: number }
  | { action: "skip_rung"; rungIndex: number; reason: string }
  | { action: "wait"; reason: string; until?: string }
  | { action: "close"; reason: "redeemed" }
  | { action: "sunset" }
  | { action: "blocked"; reason: string };

export interface DecisionInput {
  ladder: OfferLadder;
  settings: OfferSettings;
  now: Date;
  /** Anchor for rung 1's wait (trial end date for the post-trial ladder). Null means "now". */
  anchorAt: Date | null;
  /** This user's offers on this ladder. */
  offers: OfferRecordLite[];
  journeyState: JourneyState | null;
  /** The user holds an open offer on another ladder. */
  otherOpenOffer: boolean;
  /** Offers (not counting suppressed ones) issued to this user in the last 90 days. */
  offersLast90Days: number;
  /** Free days and trial-extension days this user has ever received. */
  freeDaysGranted: number;
  /** The weekly budget for free grants across all users is used up. */
  weeklyBudgetExhausted: boolean;
  /** How much this user has used the app. Left out when the ladder does not look at use. */
  usage?: UsageSummary;
  /** Set for ladders that issue one rung picked at random instead of climbing them in order. */
  variant?: number;
}

export interface UsageSummary {
  /** Distinct days with real use since the ladder's anchor. */
  useDaysSinceAnchor: number;
  lastUseAt: string | null;
}

export function decideNextAction(input: DecisionInput): JourneyDecision {
  const { ladder, settings, now, offers } = input;

  if (input.journeyState === "holdout") return { action: "blocked", reason: "holdout" };
  if (input.journeyState === "closed") return { action: "blocked", reason: "journey_closed" };
  if (input.journeyState === "sunset") return { action: "blocked", reason: "sunset" };

  if (offers.some((offer) => offer.status === "redeemed")) return { action: "close", reason: "redeemed" };

  const ordered = [...offers].sort((a, b) => a.rungIndex - b.rungIndex);
  const latest = ordered[ordered.length - 1] ?? null;

  if (latest && OCCUPYING.has(latest.status) && new Date(latest.closesAt).getTime() > now.getTime()) {
    return { action: "wait", reason: "open_offer", until: latest.closesAt };
  }

  if (input.variant !== undefined) {
    if (latest) return { action: "sunset" };
    if (input.otherOpenOffer) return { action: "wait", reason: "other_ladder_offer" };
    return { action: "issue", rungIndex: input.variant };
  }

  const rungIndex = ordered.length;
  if (rungIndex >= ladder.rungs.length) return { action: "sunset" };
  const next = ladder.rungs[rungIndex];

  const base = latest ? new Date(latest.closesAt) : input.anchorAt ?? now;
  const earliest = new Date(base.getTime() + next.waitDays * DAY_MS);
  if (now.getTime() < earliest.getTime()) {
    return { action: "wait", reason: "waiting", until: earliest.toISOString() };
  }

  // Someone using the app right now is left alone; the ladder resumes once they go quiet.
  if (input.usage && ladder.pauseIfActiveDays > 0 && input.usage.lastUseAt) {
    const sinceUse = now.getTime() - new Date(input.usage.lastUseAt).getTime();
    if (sinceUse < ladder.pauseIfActiveDays * DAY_MS) {
      return { action: "wait", reason: "user_active", until: new Date(now.getTime() + 2 * DAY_MS).toISOString() };
    }
  }

  if (input.otherOpenOffer) return { action: "wait", reason: "other_ladder_offer" };
  if (input.offersLast90Days >= settings.maxOffersPer90Days) return { action: "wait", reason: "frequency_cap" };

  const freeNeeded = next.freeDays + next.trialExtensionDays;
  if (freeNeeded > 0) {
    // Free time is for people who have barely used the app, not for people who
    // used their free trial and simply did not buy.
    if (input.usage && ladder.freeMaxUseDays > 0 && input.usage.useDaysSinceAnchor > ladder.freeMaxUseDays) {
      return { action: "skip_rung", rungIndex, reason: "not_light_use" };
    }
    // The pop-up and email describe the whole rung, so a rung the user can no
    // longer receive in full is skipped rather than quietly changed.
    if (input.freeDaysGranted + freeNeeded > settings.maxFreeDaysPerUser) {
      return { action: "skip_rung", rungIndex, reason: "free_days_cap" };
    }
    if (input.weeklyBudgetExhausted) return { action: "wait", reason: "free_budget" };
  }

  return { action: "issue", rungIndex };
}

/** When an offer stops being open or occupying, given how it was issued or claimed. */
export function closesAtOnIssue(now: Date, openDays: number): string {
  return new Date(now.getTime() + openDays * DAY_MS).toISOString();
}

/**
 * After a free period is claimed: a free-only offer occupies the user until the
 * free time ends; one that also carries a discount stays open a little longer.
 */
export function closesAtAfterFreeClaim(freeUntil: Date, hasDiscount: boolean): string {
  const extra = hasDiscount ? DISCOUNT_AFTER_FREE_DAYS * DAY_MS : 0;
  return new Date(freeUntil.getTime() + extra).toISOString();
}

/** Whether a user can still act on the offer from a pop-up or email. */
export function isOfferActionable(offer: {
  status: OfferStatus;
  closesAt: string;
  percentOff: number;
}, now: Date): boolean {
  if (new Date(offer.closesAt).getTime() <= now.getTime()) return false;
  if (offer.status === "issued" || offer.status === "seen" || offer.status === "clicked") return true;
  return offer.status === "claimed" && offer.percentOff > 0;
}
