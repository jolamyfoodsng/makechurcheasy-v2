"use client";

import { useTranslations } from "next-intl";
import { Coins, CreditCard, Loader2, ShieldCheck } from "lucide-react";

export type PaymentMethod = "flutterwave" | "paystack" | "nowpayments" | "bachs";

type MethodCopy = {
  /** What the option is called in the list and on the pay button. */
  label: string;
  /** What this provider supports, so the choice is an informed one. */
  caption: string;
};

/**
 * Flutterwave is the default everywhere except Kenya, where Kenyan churches have
 * had trouble getting through Flutterwave's checkout and Paystack works better,
 * and the USA, which starts on Bachs.io (it charges in USD).
 */
const PAYSTACK_FIRST_COUNTRIES = new Set(["KE"]);
const BACHS_FIRST_COUNTRIES = new Set(["US"]);

export function defaultPaymentMethod(countryCode?: string): PaymentMethod {
  const country = String(countryCode || "").toUpperCase();
  if (BACHS_FIRST_COUNTRIES.has(country)) return "bachs";
  return PAYSTACK_FIRST_COUNTRIES.has(country) ? "paystack" : "flutterwave";
}

/** The admin's default goes to the top of the list. */
export function preferredFirst(methods: PaymentMethod[], preferred?: PaymentMethod | null): PaymentMethod[] {
  return [...methods].sort((a, b) => Number(b === preferred) - Number(a === preferred));
}

/**
 * Pick the method to use: the church's choice when that provider is on offer,
 * otherwise the admin's default, otherwise the country's default, otherwise whatever is left.
 */
export function resolvePaymentMethod(
  chosen: PaymentMethod | null,
  available: PaymentMethod[],
  countryCode?: string,
  preferred?: PaymentMethod | null,
): PaymentMethod | null {
  if (chosen && available.includes(chosen)) return chosen;
  if (preferred && available.includes(preferred)) return preferred;
  const fallback = defaultPaymentMethod(countryCode);
  if (available.includes(fallback)) return fallback;
  return available[0] ?? null;
}

function methodIcon(method: PaymentMethod, muted: boolean) {
  if (method === "nowpayments") {
    return <Coins className={`h-4 w-4 shrink-0 ${muted ? "text-slate-400" : "text-amber-500"}`} aria-hidden />;
  }
  return (
    <CreditCard
      className={`h-4 w-4 shrink-0 ${muted ? "text-slate-400" : method === "paystack" ? "text-sky-600" : method === "bachs" ? "text-emerald-600" : "text-[#0238E9]"}`}
      aria-hidden
    />
  );
}

export function PaymentMethodChoice({
  /** Unique per card, so each card's radios are their own group. */
  groupName,
  methods,
  copy,
  selected,
  onSelect,
  onPay,
  payLabel,
  busy,
  busyLabel,
  disabled,
}: {
  groupName: string;
  methods: PaymentMethod[];
  copy: Record<PaymentMethod, MethodCopy>;
  selected: PaymentMethod | null;
  onSelect: (method: PaymentMethod) => void;
  onPay: (method: PaymentMethod) => void;
  payLabel: (method: PaymentMethod) => string;
  busy: boolean;
  busyLabel?: string;
  disabled?: boolean;
}) {
  const say = useTranslations();
  if (methods.length === 0) {
    return (
      <button
        type="button"
        disabled
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0238E9] px-4 py-3 text-sm font-bold text-white opacity-50"
      >
        <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden />
        <span>{say("ui.loadingPaymentOptions")}</span>
      </button>
    );
  }

  return (
    <div className="space-y-2.5">
      <fieldset>
        <legend className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {say("ui.chooseHowToPay")}
        </legend>
        <div className="space-y-1.5">
          {methods.map((method) => {
            const isSelected = selected === method;
            return (
              <label
                key={method}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                  isSelected
                    ? "border-[#0238E9] bg-blue-50/60"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
              >
                <input
                  type="radio"
                  name={groupName}
                  value={method}
                  checked={isSelected}
                  disabled={disabled}
                  onChange={() => onSelect(method)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#0238E9]"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                    {methodIcon(method, !isSelected)}
                    {copy[method].label}
                  </span>
                  <span className="mt-0.5 block text-[11px] font-medium leading-4 text-slate-500">
                    {copy[method].caption}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {methods.length > 1 && (
        <p className="text-[11px] leading-4 text-slate-500">
          {say("ui.ifOnePaymentOptionGivesYouTrouble")}
        </p>
      )}

      <button
        type="button"
        disabled={disabled || busy || !selected}
        onClick={() => selected && onPay(selected)}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0238E9] px-4 py-3 text-sm font-bold text-white shadow-xs transition-all hover:bg-[#012CAE] active:scale-[0.99] active:bg-[#012596] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden />
            <span>{busyLabel || "Processing..."}</span>
          </>
        ) : (
          <span>{selected ? payLabel(selected) : say("ui.chooseAPaymentOption")}</span>
        )}
      </button>

      <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-400">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
        <span>{say("ui.instantActivationSecureCheckout")}</span>
      </div>
    </div>
  );
}
