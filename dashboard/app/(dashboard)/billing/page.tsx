"use client";

import { dateLocale } from "@/i18n/translate";
import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import { useEffect, useState, useMemo } from "react";
import {
  Search,
  Wallet,
  Calendar,
  Receipt,
  ChevronLeft,
  ChevronRight,
  LifeBuoy,
  Mail,
  MessageCircle,
  Loader2,
  CreditCard,
  TrendingUp,
  AudioLines,
  ArrowDownLeft,
  AlertCircle,
  Zap,
  Printer,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import {
  getBillingTransactions,
  getCreditTransactions,
  type BillingTransaction,
  type CreditTransaction,
} from "@/lib/api";
import { useSubscription } from "@/lib/useSubscription";
import { getUserId } from "@/lib/userId";
import { EmptyState, CardSkeleton, TableSkeleton } from "@/components/ui";

// ─── Types ────────────────────────────────────────────────────────────────────

type TransactionCategory = "billing" | "ai_usage" | "credit";

interface CombinedTransaction {
  id: string;
  date: string;
  description: string;
  details: string;
  amount: number;
  currency: string;
  category: TransactionCategory;
  type: string;
  status: "success" | "pending" | "failed" | "refunded" | "info";
  receiptUrl?: string;
}

type FilterTab = "all" | "billing" | "ai_usage";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(dateLocale(), {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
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
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    if (currency === "NGN") return `₦${amount.toLocaleString()}`;
    return `$${amount.toLocaleString()}`;
  }
}

/** The icon and tile colour for a row: payments blue, credit changes green, AI usage purple. */
function transactionVisual(type: string, category: TransactionCategory): { Icon: LucideIcon; tile: string } {
  if (category === "ai_usage") return { Icon: AudioLines, tile: "bg-brand-purple/10 text-brand-purple" };
  if (category === "credit") return { Icon: Wallet, tile: "bg-emerald-50 text-emerald-600" };
  switch (type) {
    case "plan_upgrade":
      return { Icon: TrendingUp, tile: "bg-brand-blue-tint text-brand-blue" };
    case "credit_purchase":
      return { Icon: Wallet, tile: "bg-emerald-50 text-emerald-600" };
    case "refund":
      return { Icon: ArrowDownLeft, tile: "bg-amber-50 text-amber-600" };
    case "subscription_purchase":
    case "subscription_renewal":
      return { Icon: CreditCard, tile: "bg-brand-blue-tint text-brand-blue" };
    default:
      return { Icon: Receipt, tile: "bg-elevated text-text-secondary" };
  }
}

const STATUS_PILL: Record<string, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  failed: "border-red-200 bg-red-50 text-red-700",
  refunded: "border-blue-200 bg-blue-50 text-blue-700",
};

/** "+2,000 cr", "−23 cr" (a real minus sign) */
function formatCredits(say: Translate, amount: number): string {
  const sign = amount > 0 ? "+" : amount < 0 ? "−" : "";
  return say("ui.cr", { sign, value: Math.abs(amount).toLocaleString() });
}

function statusLabel(say: Translate, status: string): string {
  switch (status) {
    case "success":
      return say("ui.success");
    case "pending":
      return say("ui.pending");
    case "failed":
      return say("ui.failed");
    case "refunded":
      return say("ui.refunded");
    default:
      return status;
  }
}

/** Tidies the stored wording of a credit row for display only: "Transcription · 1,324 s", "Upgrade: Basic → Growth". */
function creditTitle(say: Translate, description: string | undefined): string {
  const text = (description || "").trim();
  if (!text) return say("ui.transaction");
  const audio = /^Transcription:\s*(\d+(?:\.\d+)?)\s*s(?:\s+audio)?$/i.exec(text);
  if (audio) return say("ui.transcriptionSeconds", { value: Number(audio[1]).toLocaleString() });
  const change = /^Plan (Upgrade|Downgrade):\s*(.+)$/i.exec(text);
  if (change) return say(/^up/i.test(change[1]) ? "ui.planUpgradeChange" : "ui.planDowngradeChange", { change: change[2] });
  return text.slice(0, 40);
}

/** The title of a payment row, e.g. "Growth subscription". */
function billingTitle(say: Translate, type: string, plan: string): string {
  const name = plan ? plan.charAt(0).toUpperCase() + plan.slice(1).toLowerCase() : "";
  switch (type) {
    case "subscription_purchase":
      return name ? say("ui.subscription", { name }) : say("ui.subscription2");
    case "subscription_renewal":
      return name ? say("ui.renewal", { name }) : say("ui.renewal2");
    case "plan_upgrade":
      return name ? say("ui.upgradeTo", { name }) : say("ui.planUpgrade");
    case "credit_purchase":
      return say("ui.creditPurchase");
    case "refund":
      return say("ui.refund");
    default:
      return billingTypeLabel(say, type);
  }
}

function billingTypeLabel(say: Translate, type: string): string {
  switch (type) {
    case "subscription_purchase":
      return say("ui.newSubscription");
    case "subscription_renewal":
      return say("ui.renewal2");
    case "plan_upgrade":
      return say("ui.planUpgrade2");
    case "credit_purchase":
      return say("ui.creditPurchase2");
    case "refund":
      return say("ui.refund");
    default:
      return type
        .replace(/_/g, " ")
        .replace(/\b\w/g, (l) => l.toUpperCase());
  }
}

const ITEMS_PER_PAGE = 10;

// ─── Main Component ───────────────────────────────────────────────────────────

export default function BillingPage() {
  const say = useTranslations();
  const { subscription, mongoUser, maxCredits, isUnlimited, isFreePlan, loading: subLoading } =
    useSubscription();

  const [combinedTxns, setCombinedTxns] = useState<CombinedTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const credits = mongoUser?.credits ?? 0;
  const currency = subscription?.currency || "USD";
  const isOneTimePurchase =
    subscription?.purchaseKind === "one_time" || subscription?.billingCycle === "lifetime";
  const nextBillingDate = isOneTimePurchase ? null : subscription?.nextBillingDate;
  const nextBillingAmount = subscription?.price ?? 0;

  useEffect(() => {
    const userId = getUserId();
    if (!userId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    Promise.all([
      getBillingTransactions(userId, { limit: 100 }).catch(
        () => ({ transactions: [] as BillingTransaction[], total: 0, limit: 100, skip: 0 })
      ),
      getCreditTransactions(userId, { limit: 100 }).catch(
        () => ({ transactions: [] as CreditTransaction[], total: 0, limit: 100, skip: 0 })
      ),
    ])
      .then(([billingRes, creditRes]) => {
        const combined: CombinedTransaction[] = [];

        for (const txn of billingRes.transactions) {
          combined.push({
            id: String(txn._id || ""),
            date: txn.paidAt || txn.createdAt,
            description: billingTitle(say, txn.type, txn.plan),
            details: say("ui.plan3", { plan: txn.plan }),
            amount: txn.amount,
            currency: txn.currency || "USD",
            category: "billing",
            type: txn.type,
            status: txn.status as CombinedTransaction["status"],
            receiptUrl: txn.receiptUrl,
          });
        }

        for (const txn of creditRes.transactions) {
          const isAiUsage = ["transcription", "translation", "ai_generation"].includes(txn.source);
          combined.push({
            id: String(txn._id || ""),
            date: txn.createdAt,
            description: creditTitle(say, txn.description),
            details: say(txn.amount >= 0 ? "ui.creditsAddedText" : "ui.creditsUsedCount", { value: Math.abs(txn.amount).toLocaleString() }),
            amount: txn.amount,
            currency,
            category: isAiUsage ? "ai_usage" : "credit",
            type: txn.source,
            status: "success",
          });
        }

        combined.sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        setCombinedTxns(combined);
      })
      .catch((err) => {
        console.error("Failed to load billing data", err);
        setError(say("ui.failedToLoadBillingHistoryPleaseTry"));
      })
      .finally(() => setLoading(false));
  }, [currency]);

  const filteredTxns = useMemo(() => {
    let result = combinedTxns;

    if (activeTab === "billing") {
      result = result.filter((t) => t.category === "billing");
    } else if (activeTab === "ai_usage") {
      result = result.filter((t) => t.category === "ai_usage");
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          t.details.toLowerCase().includes(q) ||
          t.type.toLowerCase().includes(q)
      );
    }

    if (dateFrom) {
      const from = new Date(dateFrom);
      result = result.filter((t) => new Date(t.date) >= from);
    }
    if (dateTo) {
      const to = new Date(dateTo);
      to.setHours(23, 59, 59, 999);
      result = result.filter((t) => new Date(t.date) <= to);
    }

    return result;
  }, [combinedTxns, activeTab, search, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filteredTxns.length / ITEMS_PER_PAGE));
  const paginatedTxns = useMemo(() => {
    const start = (page - 1) * ITEMS_PER_PAGE;
    return filteredTxns.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredTxns, page]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, search, dateFrom, dateTo]);

  const tabs: { key: FilterTab; label: string; count: number }[] = [
    { key: "all", label: say("ui.all"), count: combinedTxns.length },
    { key: "billing", label: say("ui.billing"), count: combinedTxns.filter((t) => t.category === "billing").length },
    { key: "ai_usage", label: say("ui.aiUsage"), count: combinedTxns.filter((t) => t.category === "ai_usage").length },
  ];

  if (subLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-8">
        <div className="space-y-2">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-elevated" />
          <div className="h-4 w-72 animate-pulse rounded-lg bg-elevated" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <TableSkeleton rows={5} />
      </div>
    );
  }

  // For the printed list: every transaction that matches the current filters (not only this page).
  const tabLabel = activeTab === "billing" ? say("ui.billing") : activeTab === "ai_usage" ? say("ui.aiUsage2") : say("ui.allTransactions");
  const paidTotals = filteredTxns
    .filter((t) => t.category === "billing" && t.status === "success" && t.amount > 0)
    .reduce<Record<string, number>>((acc, t) => {
      acc[t.currency] = (acc[t.currency] || 0) + t.amount;
      return acc;
    }, {});
  const printedAt = new Date().toLocaleDateString(dateLocale(), { month: "long", day: "numeric", year: "numeric" });
  const who = [mongoUser?.name, mongoUser?.email].filter(Boolean).join(" · ");

  const CARD = "rounded-xl border border-border-subtle bg-surface shadow-xs";
  const balanceLow = !isUnlimited && credits <= 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-24 md:px-8 md:py-8">
      <div className="space-y-5 print:hidden">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">{say("ui.billingHistory")}</h1>
        <p className="mt-1 text-base text-text-muted">{say("ui.trackPaymentsPlanChangesAndAiCredit")}</p>
      </header>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <section className={`${CARD} flex items-center gap-4 p-5`} aria-label={say("ui.creditBalance")}>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-brand-blue-tint text-brand-blue" aria-hidden="true">
            <Wallet className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <p className="text-lg text-text-secondary">{say("ui.creditBalance")}</p>
            <p className={`text-3xl font-bold tracking-tight ${balanceLow ? "text-amber-600" : "text-text-primary"}`}>
              {isUnlimited ? say("ui.unlimited") : say("ui.creditBalanceText", { value: credits.toLocaleString().replace("-", "−"), count: Math.abs(credits) })}
            </p>
            <p className="text-base text-text-muted">
              {isUnlimited ? say("ui.unlimitedCredits") : say("ui.planCredits", { value: maxCredits.toLocaleString() })}
            </p>
          </div>
        </section>

        <section className={`${CARD} flex items-center gap-4 p-5`} aria-label={say("ui.nextBilling")}>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600" aria-hidden="true">
            <Calendar className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <p className="text-lg text-text-secondary">{say("ui.nextBilling")}</p>
            <p className="text-3xl font-bold tracking-tight text-text-primary">
              {isOneTimePurchase ? say("ui.noRenewal") : nextBillingDate ? formatDate(nextBillingDate) : "—"}
            </p>
            <p className="text-base text-text-muted">
              {isOneTimePurchase
                ? say("ui.oneTimePurchase")
                : nextBillingAmount > 0
                  ? `${formatCurrency(nextBillingAmount, currency)} ${subscription?.billingCycle === "yearly" ? "yearly" : "monthly"}`
                  : isFreePlan
                    ? say("ui.freePlan2")
                    : say("ui.noUpcomingPayments")}
            </p>
          </div>
        </section>

        <section className={`${CARD} p-5`} aria-label={say("ui.quickActions")}>
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600" aria-hidden="true">
              <Zap className="h-7 w-7" />
            </span>
            <h2 className="text-xl font-bold tracking-tight text-text-primary">{say("ui.quickActions")}</h2>
          </div>
          <div className="mt-3 flex gap-3">
            <Link
              href="/credits"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-lg bg-brand-blue px-4 text-base font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
            >
              <Wallet className="h-5 w-5" aria-hidden="true" /> {say("ui.topUp")}
            </Link>
            <Link
              href="/subscription/plans"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-base font-semibold text-text-primary transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
            >
              <TrendingUp className="h-5 w-5" aria-hidden="true" /> {say("ui.upgrade")}
            </Link>
          </div>
        </section>
      </div>

      {/* History */}
      <section aria-label={say("ui.transactionHistory")} className={`${CARD} p-5 sm:p-6`}>
        <div className="mb-4 flex items-end justify-between gap-3 border-b border-border-subtle">
        <div role="tablist" className="flex gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`-mb-px min-h-[44px] border-b-[3px] px-4 text-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-brand-blue ${
                activeTab === tab.key ? "border-brand-blue text-brand-blue" : "border-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              {tab.key === "ai_usage" ? say("ui.aiUsage2") : tab.label}
              <span className={`ml-1.5 text-base font-normal ${activeTab === tab.key ? "text-brand-blue/70" : "text-text-muted"}`}>({tab.count})</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          disabled={filteredTxns.length === 0}
          title={say("ui.printTheFullListEveryPageWith")}
          className="mb-2 inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-base font-semibold text-text-primary transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Printer className="h-5 w-5" aria-hidden="true" /> {say("ui.printList")}
        </button>
        </div>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-text-muted" aria-hidden="true" />
            <input
              type="text"
              placeholder={say("ui.searchTransactions")}
              aria-label={say("ui.searchTransactions2")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-12 w-full rounded-lg border border-border-subtle bg-surface pl-10 pr-3 text-base text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label={say("ui.fromDate")}
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-12 rounded-lg border border-border-subtle bg-surface px-3 text-base text-text-secondary outline-none transition-colors focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
            />
            <span className="text-text-muted" aria-hidden="true">–</span>
            <input
              type="date"
              aria-label={say("ui.toDate")}
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-12 rounded-lg border border-border-subtle bg-surface px-3 text-base text-text-secondary outline-none transition-colors focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-border-subtle">
          {loading ? (
            <div className="flex items-center justify-center p-10">
              <Loader2 className="h-6 w-6 animate-spin text-text-muted" aria-label={say("ui.loadingTransactions")} />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center p-10 text-center">
              <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-500" aria-hidden="true">
                <AlertCircle className="h-6 w-6" />
              </span>
              <p className="mb-1 text-base font-semibold text-text-primary">{say("ui.failedToLoad")}</p>
              <p className="mb-4 text-sm text-text-muted">{error}</p>
              <button
                onClick={() => window.location.reload()}
                className="min-h-[44px] rounded-lg bg-brand-blue px-5 text-base font-semibold text-white hover:bg-brand-blue-dark"
              >
                {say("ui.tryAgain")}
              </button>
            </div>
          ) : filteredTxns.length === 0 ? (
            <EmptyState
              icon={<Receipt className="h-5 w-5" />}
              title={say("ui.noTransactionsFound")}
              description={search || dateFrom || dateTo ? say("ui.tryAdjustingYourSearchOrFilters") : say("ui.yourBillingAndUsageHistoryWillAppear")}
            />
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border-subtle bg-elevated/60 text-sm font-semibold uppercase tracking-wide text-text-secondary">
                      <th scope="col" className="px-5 py-3">{say("ui.transaction")}</th>
                      <th scope="col" className="px-5 py-3">{say("ui.date")}</th>
                      <th scope="col" className="px-5 py-3">{say("ui.status")}</th>
                      <th scope="col" className="px-5 py-3 text-right">{say("ui.amount")}</th>
                      <th scope="col" className="w-12 px-2 py-3"><span className="sr-only">{say("ui.print")}</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {paginatedTxns.map((txn) => {
                      const { Icon, tile } = transactionVisual(txn.type, txn.category);
                      const isCredits = txn.category === "ai_usage" || txn.category === "credit";
                      return (
                        <tr
                          key={txn.id}
                          className="cursor-pointer transition-colors hover:bg-elevated/60"
                          onClick={() => {
                            if (txn.id) window.location.href = `/billing/transactions/${txn.id}`;
                          }}
                        >
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-4">
                              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tile}`} aria-hidden="true">
                                <Icon className="h-5 w-5" />
                              </span>
                              <span className="text-lg font-medium text-text-primary">{txn.description}</span>
                            </div>
                          </td>
                          <td className="px-5 py-3 text-base text-text-secondary">{formatDate(txn.date)}</td>
                          <td className="px-5 py-3">
                            <span className={`rounded-full border px-3 py-0.5 text-sm font-semibold ${STATUS_PILL[txn.status] || "border-border-subtle bg-elevated text-text-secondary"}`}>
                              {statusLabel(say, txn.status)}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right">
                            <span className={`text-lg font-bold tabular-nums ${isCredits && txn.amount > 0 ? "text-emerald-600" : "text-text-primary"}`}>
                              {isCredits ? formatCredits(say, txn.amount) : formatCurrency(Math.abs(txn.amount), txn.currency)}
                            </span>
                          </td>
                          <td className="px-2 py-3 text-right">
                            {txn.id && (
                              <a
                                href={`/billing/transactions/${txn.id}?print=1`}
                                onClick={(e) => e.stopPropagation()}
                                aria-label={say("ui.print2", { description: txn.description })}
                                title={say("ui.printThisTransaction")}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary hover:bg-elevated hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-blue"
                              >
                                <Printer className="h-5 w-5" aria-hidden="true" />
                              </a>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile list */}
              <div className="divide-y divide-border-subtle md:hidden">
                {paginatedTxns.map((txn) => {
                  const { Icon, tile } = transactionVisual(txn.type, txn.category);
                  const isCredits = txn.category === "ai_usage" || txn.category === "credit";
                  return (
                    <div
                      key={txn.id}
                      className="p-4 hover:bg-elevated/60"
                      onClick={() => {
                        if (txn.id) window.location.href = `/billing/transactions/${txn.id}`;
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tile}`} aria-hidden="true">
                          <Icon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-base font-medium text-text-primary">{txn.description}</p>
                            <span className={`shrink-0 text-base font-bold ${isCredits && txn.amount > 0 ? "text-emerald-600" : "text-text-primary"}`}>
                              {isCredits ? formatCredits(say, txn.amount) : formatCurrency(Math.abs(txn.amount), txn.currency)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-sm text-text-muted">{txn.details}</p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="text-sm text-text-muted">{formatDate(txn.date)}</span>
                            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_PILL[txn.status] || "border-border-subtle bg-elevated text-text-secondary"}`}>
                              {statusLabel(say, txn.status)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Pagination */}
        {!loading && !error && filteredTxns.length > 0 && (
          <div className="mt-4 flex items-center justify-between">
            <p className="text-base text-text-secondary">
              {say("ui.of", { value: (page - 1) * ITEMS_PER_PAGE + 1, value2: Math.min(page * ITEMS_PER_PAGE, filteredTxns.length), count: filteredTxns.length })}
            </p>
            <nav aria-label={say("ui.pages")} className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                aria-label={say("ui.previousPage")}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-text-secondary hover:bg-elevated focus-visible:outline-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 5) pageNum = i + 1;
                else if (page <= 3) pageNum = i + 1;
                else if (page >= totalPages - 2) pageNum = totalPages - 4 + i;
                else pageNum = page - 2 + i;
                return (
                  <button
                    key={pageNum}
                    onClick={() => setPage(pageNum)}
                    aria-current={pageNum === page ? "page" : undefined}
                    className={`flex h-10 w-10 items-center justify-center rounded-lg text-base font-semibold focus-visible:outline-2 focus-visible:outline-brand-blue ${
                      pageNum === page ? "bg-brand-blue text-white" : "text-text-secondary hover:bg-elevated"
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                aria-label={say("ui.nextPage")}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-text-secondary hover:bg-elevated focus-visible:outline-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </nav>
          </div>
        )}
      </section>

      {/* Support */}
      <section aria-label={say("ui.billingHelp")} className={`${CARD} flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center`}>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand-blue-tint text-brand-blue" aria-hidden="true">
          <LifeBuoy className="h-6 w-6" />
        </span>
        <div className="flex-1">
          <h2 className="text-xl font-bold tracking-tight text-text-primary">{say("ui.needHelpWithBilling")}</h2>
          <p className="text-base text-text-muted">{say("ui.ourSupportTeamIsHereToHelp")}</p>
        </div>
        <div className="flex gap-3">
          <a
            href="mailto:support@makechurcheazy.com"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-5 text-base font-semibold text-text-primary transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          >
            <Mail className="h-5 w-5" aria-hidden="true" /> {say("ui.email")}
          </a>
          <a
            href="https://chat.whatsapp.com/EQIuXfpCTBOG7YOSf2nKqU?mode=gi_t"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-brand-blue px-5 text-base font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" /> {say("ui.chat")}
          </a>
        </div>
      </section>
      </div>

      {/* The printed list: every matching transaction, shown on paper only */}
      <section aria-label={say("ui.printableBillingHistory")} className="hidden text-slate-900 print:block">
        <div className="mb-4 border-b border-slate-300 pb-3">
          <p className="text-xl font-bold">MakeChurchEazy</p>
          <p className="text-lg font-semibold">{say("ui.billingHistory2")}</p>
          <p className="mt-1 text-xs text-slate-600">{say("ui.printed", { who, value: who ? " · " : "", printedAt })}</p>
          <p className="text-xs text-slate-600">
            {tabLabel}
            {search.trim() ? ` · matching “${search.trim()}”` : ""}
            {dateFrom || dateTo ? ` · ${dateFrom || "the start"} to ${dateTo || "today"}` : ""}
            {" · "}{filteredTxns.length} {filteredTxns.length === 1 ? "transaction" : "transactions"}
          </p>
        </div>
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-400 font-semibold">
              <th className="py-1.5 pr-3">{say("ui.date")}</th>
              <th className="py-1.5 pr-3">{say("ui.transaction")}</th>
              <th className="py-1.5 pr-3">{say("ui.status")}</th>
              <th className="py-1.5 text-right">{say("ui.amount")}</th>
            </tr>
          </thead>
          <tbody>
            {filteredTxns.map((txn) => {
              const isCredits = txn.category === "ai_usage" || txn.category === "credit";
              return (
                <tr key={txn.id} className="border-b border-slate-200">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{formatDate(txn.date)}</td>
                  <td className="py-1.5 pr-3">{txn.description}</td>
                  <td className="py-1.5 pr-3">{statusLabel(say, txn.status)}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">
                    {isCredits ? formatCredits(say, txn.amount) : formatCurrency(Math.abs(txn.amount), txn.currency)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {Object.keys(paidTotals).length > 0 && (
          <p className="mt-3 text-xs font-semibold">
            {say("ui.totalPaidSuccessfulPayments")} {Object.entries(paidTotals).map(([cur, amt]) => formatCurrency(amt, cur)).join(" + ")}
          </p>
        )}
      </section>
    </div>
  );
}
