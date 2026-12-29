"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, CreditCard, Info, Loader2, Lock, Radio, RefreshCw } from "lucide-react";
import { CardSkeleton } from "@/components/ui";
import {
  ApiError,
  checkMultistreamHoursPayment,
  getMultistreamHours,
  startMultistreamHoursCheckout,
  type MultistreamHoursSummary,
  type TopupProvider,
} from "@/lib/api";

const PROVIDER_LABEL: Record<TopupProvider, string> = { flutterwave: "Flutterwave", paystack: "Paystack" };
const CONFIRM_ATTEMPTS = 8;

function formatTime(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

const formatDay = (iso: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) =>
  new Date(iso).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });

type Notice = { tone: "success" | "error" | "info"; text: string };

export default function MultistreamHoursPage() {
  const [data, setData] = useState<MultistreamHoursSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [packId, setPackId] = useState("");
  const [provider, setProvider] = useState<TopupProvider | "">("");
  const [paying, setPaying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      setData(await getMultistreamHours());
    } catch (error) {
      setLoadError(error instanceof ApiError && error.status === 401 ? "Sign in to see your multi-stream hours." : "We couldn't load your multi-stream hours.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // Coming back from the payment page. Hours are added even if this never runs.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paidWith = params.get("payment");
    const reference = params.get("reference") || params.get("tx_ref") || "";
    if ((paidWith !== "flutterwave" && paidWith !== "paystack") || !reference) return;
    let cancelled = false;
    void (async () => {
      setConfirming(true);
      for (let attempt = 0; attempt < CONFIRM_ATTEMPTS && !cancelled; attempt += 1) {
        const result = await checkMultistreamHoursPayment(paidWith, reference, params);
        if (cancelled) return;
        if (result.status !== "PENDING") {
          setNotice(result.status === "SUCCESSFUL"
            ? { tone: "success", text: "Payment confirmed. Your extra hours are ready to use." }
            : { tone: "error", text: result.error || "The payment was not completed. No hours were added." });
          setConfirming(false);
          window.history.replaceState({}, document.title, window.location.pathname);
          await load();
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 3000));
      }
      if (cancelled) return;
      setConfirming(false);
      setNotice({ tone: "info", text: "Your payment is still being confirmed. Your hours are added automatically once it clears, and we'll email you a receipt." });
    })();
    return () => { cancelled = true; };
  }, [load]);

  const pack = data?.packs.find((item) => item.id === packId) ?? data?.packs[0];
  const payWith = data?.providers.find((item) => item === provider) ?? data?.providers[0];

  const checkout = async () => {
    if (!pack || !payWith) return;
    setNotice(null);
    setPaying(true);
    try {
      const { authorization_url } = await startMultistreamHoursCheckout(pack.id, payWith);
      window.location.href = authorization_url;
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Could not start the payment. Please try again." });
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6 p-6 pb-16 md:p-8">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const quota = data?.quota;
  const planLeft = quota ? Math.max(0, quota.planHours * 3600 - quota.usedSeconds) : 0;
  const noticeStyle = {
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    error: "border-red-200 bg-red-50 text-red-700",
    info: "border-blue-200 bg-blue-50 text-blue-800",
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-6 pb-16 md:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Multi-Stream hours</h1>
          <p className="mt-1 text-sm text-slate-600">See the time you have left for streaming to several channels, and add more.</p>
        </div>
        <Link
          href="/subscription"
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <CreditCard className="h-4 w-4" aria-hidden="true" /> View plan
        </Link>
      </div>

      {confirming && (
        <div role="status" className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${noticeStyle.info}`}>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Confirming your payment…
        </div>
      )}
      {notice && (
        <div role={notice.tone === "error" ? "alert" : "status"} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${noticeStyle[notice.tone]}`}>
          {notice.tone === "success" ? <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" /> : <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />}
          {notice.text}
        </div>
      )}

      {!quota || !data ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-700">{loadError}</p>
          <button type="button" onClick={() => { setLoading(true); void load(); }} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
          </button>
        </section>
      ) : (
        <>
          <section aria-label="Time left" className="rounded-xl border border-slate-200 bg-white">
            <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-[1.3fr_1fr_1fr] md:divide-x md:divide-y-0">
              <div className="p-6">
                <p className="text-sm text-slate-600">Time left this month</p>
                <p className="mt-2 text-5xl font-extrabold tracking-tight text-slate-900">
                  {quota.unlimited ? "Unlimited" : formatTime(quota.remainingSeconds)}
                </p>
                {!quota.unlimited && <p className="mt-2 text-sm text-slate-600">{formatTime(quota.usedSeconds)} used since {formatDay(quota.periodStart)}</p>}
              </div>
              <div className="p-6">
                <p className="text-sm text-slate-600">Left from your plan</p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900">{quota.unlimited ? "Unlimited" : formatTime(planLeft)}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {quota.unlimited ? "Included in your plan" : quota.allowed ? `${quota.planHours}h a month, renews ${formatDay(quota.periodEnd)}` : "Not included in your plan"}
                </p>
              </div>
              <div className="p-6">
                <p className="text-sm text-slate-600">Extra hours you bought</p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900">{formatTime(quota.purchasedSeconds)}</p>
                <p className="mt-1 text-sm text-slate-600">Never expire, used after your plan&apos;s hours</p>
              </div>
            </div>
            <p className="flex items-start gap-2 border-t border-slate-100 px-6 py-3 text-sm text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Time only counts while you stream to more than one channel. An hour is an hour, however many channels are on.
            </p>
          </section>

          {!quota.allowed ? (
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-xl font-bold text-slate-900">Choose a plan first</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                Streaming to several channels comes with Basic and Growth. Once you are on one of them, you can add extra hours here.
                {quota.purchasedSeconds > 0 ? " The hours you bought are safe and will be ready when you choose a plan." : ""}
              </p>
              <Link href="/subscription/plans" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0238E9] px-5 py-3 text-sm font-semibold text-white hover:bg-[#012CAE]">
                See plans <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </section>
          ) : !quota.unlimited && (
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-xl font-bold text-slate-900">Add hours</h2>
              <p className="text-sm text-slate-600">One-time payment. What you don&apos;t use carries over.</p>
              {!pack || !payWith ? (
                <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">Extra hours are not on sale right now. Please check back later.</p>
              ) : (
                <>
                  <fieldset className="mt-4">
                    <legend className="sr-only">Hours to add</legend>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {data.packs.map((item) => {
                        const chosen = item.id === pack.id;
                        return (
                          <label key={item.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${chosen ? "border-[#0238E9] bg-blue-50/60 ring-1 ring-[#0238E9]" : "border-slate-200 hover:border-slate-300"}`}>
                            <input type="radio" name="hours-pack" value={item.id} checked={chosen} onChange={() => setPackId(item.id)} className="mt-1 h-4 w-4 shrink-0 accent-[#0238E9]" />
                            <span>
                              <span className="block text-base font-semibold text-slate-900">{item.hours} hours</span>
                              <span className="mt-1 block text-xl font-bold text-slate-900">{formatMoney(item.price, item.currency)}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {data.providers.length > 1 && (
                    <fieldset className="mt-5">
                      <legend className="mb-2 text-sm font-semibold text-slate-800">Choose how to pay</legend>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {data.providers.map((item) => {
                          const chosen = item === payWith;
                          return (
                            <label key={item} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${chosen ? "border-[#0238E9] bg-blue-50/60 ring-1 ring-[#0238E9]" : "border-slate-200 hover:border-slate-300"}`}>
                              <input type="radio" name="hours-provider" value={item} checked={chosen} onChange={() => setProvider(item)} className="h-4 w-4 shrink-0 accent-[#0238E9]" />
                              <span className="text-base font-semibold text-slate-900">{PROVIDER_LABEL[item]}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  )}

                  <div className="mt-5 flex flex-col justify-between gap-4 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
                    <p className="text-base font-bold text-slate-900">{pack.hours} hours for {formatMoney(pack.price, pack.currency)}</p>
                    <div className="flex flex-col items-stretch gap-1 sm:items-center">
                      <button
                        type="button"
                        onClick={() => void checkout()}
                        disabled={paying || confirming}
                        className="inline-flex min-w-[220px] items-center justify-center gap-2 rounded-lg bg-[#0238E9] px-5 py-3 text-sm font-semibold text-white hover:bg-[#012CAE] disabled:opacity-50"
                      >
                        {paying ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Opening payment…</> : <>Continue to payment <ArrowRight className="h-4 w-4" aria-hidden="true" /></>}
                      </button>
                      <span className="flex items-center justify-center gap-1 text-xs text-slate-600"><Lock className="h-3 w-3" aria-hidden="true" /> Secure payment with {PROVIDER_LABEL[payWith]}</span>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {data.purchases.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white">
              <h2 className="px-6 py-4 text-xl font-bold text-slate-900">Hours you bought</h2>
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {data.purchases.map((item) => (
                  <li key={item.reference} className="flex items-center gap-3 px-6 py-3 text-sm">
                    <Radio className="h-4 w-4 shrink-0 text-[#0238E9]" aria-hidden="true" />
                    <span className="font-semibold text-slate-900">{item.hours} hours</span>
                    <span className="text-slate-600">{formatDay(item.createdAt, { day: "numeric", month: "short", year: "numeric" })}</span>
                    <span className="ml-auto font-medium text-slate-900">{formatMoney(item.amount, item.currency)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
