"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, CreditCard, Coins, Loader2, Lock, Tag, Wallet, X, type LucideIcon } from "lucide-react";
import type { PaymentMethod } from "./PaymentMethodChoice";

type MethodCopy = { label: string; caption: string };

function MethodIcon({ method, className }: { method: PaymentMethod; className?: string }) {
  const Icon = method === "bachs" ? Wallet : method === "nowpayments" ? Coins : CreditCard;
  return <Icon className={className} aria-hidden="true" strokeWidth={1.5} />;
}

/**
 * The payment step for one plan: what you are buying, an optional discount code, which provider to
 * pay with, the total due today, and the button that goes on to the provider.
 */
export function PlanCheckoutModal({
  open,
  onClose,
  title,
  planName,
  Icon,
  tintClass,
  cycleLabel,
  headlinePrice,
  creditNote,
  quoteLoading,
  promoCode,
  onPromoChange,
  discountNote,
  discountError,
  methods,
  copy,
  selected,
  onSelect,
  groupName,
  totalDue,
  providerName,
  onPay,
  busy,
  busyLabel,
  disabled,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  planName: string;
  Icon: LucideIcon;
  tintClass: string;
  cycleLabel: string;
  headlinePrice: string;
  creditNote?: ReactNode;
  quoteLoading?: boolean;
  promoCode: string;
  onPromoChange: (value: string) => void;
  discountNote?: string | null;
  discountError?: string | null;
  methods: PaymentMethod[];
  copy: Record<PaymentMethod, MethodCopy>;
  selected: PaymentMethod | null;
  onSelect: (method: PaymentMethod) => void;
  groupName: string;
  totalDue: string;
  providerName: (method: PaymentMethod) => string;
  onPay: (method: PaymentMethod) => void;
  busy: boolean;
  busyLabel?: string;
  disabled?: boolean;
}) {
  const say = useTranslations();
  const [showPromo, setShowPromo] = useState(Boolean(promoCode));
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const canPay = !disabled && !busy && Boolean(selected) && methods.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50" onClick={() => !busy && onClose()} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${groupName}-title`}
        className="relative max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-surface p-6 shadow-xl sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${groupName}-title`} className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">{title}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={say("ui.close")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text-secondary hover:bg-elevated focus-visible:outline-2 focus-visible:outline-brand-blue disabled:opacity-50"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        {/* What you are buying */}
        <div className="mt-5 flex items-center gap-4 rounded-xl bg-brand-blue-tint p-4">
          <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-lg ${tintClass}`} aria-hidden="true">
            <Icon className="h-7 w-7" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xl font-bold text-text-primary">{say("ui.plan7", { planName })}</p>
            <p className="text-base text-text-secondary">{cycleLabel}</p>
          </div>
          <p className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">{headlinePrice}</p>
        </div>

        {creditNote && <div className="mt-3">{creditNote}</div>}

        {/* Discount code */}
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowPromo((v) => !v)}
            aria-expanded={showPromo}
            className="inline-flex items-center gap-2 py-1 text-lg font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-brand-blue"
          >
            <Tag className="h-6 w-6" aria-hidden="true" />
            {say("ui.addDiscountCode")}
            <ChevronDown className={`h-5 w-5 transition-transform ${showPromo ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {showPromo && (
            <div className="mt-2">
              <input
                value={promoCode}
                onChange={(event) => onPromoChange(event.target.value)}
                placeholder="DISCOUNT"
                aria-label={say("ui.discountCode")}
                className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-base font-semibold uppercase text-text-primary outline-none placeholder:text-text-muted focus-visible:border-brand-blue focus-visible:ring-2 focus-visible:ring-brand-blue/30"
              />
              {discountNote && <p className="mt-1.5 text-sm font-semibold text-emerald-700">{discountNote}</p>}
              {discountError && promoCode && <p className="mt-1.5 text-sm font-medium text-amber-700">{discountError}</p>}
            </div>
          )}
        </div>

        {/* Provider */}
        <fieldset className="mt-5">
          <legend className="mb-3 text-xl font-bold tracking-tight text-text-primary">{say("ui.chooseAPaymentProvider")}</legend>
          {methods.length === 0 ? (
            <p className="flex items-center gap-2 rounded-xl border border-border-subtle p-4 text-base text-text-muted">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> {say("ui.loadingPaymentOptions")}
            </p>
          ) : (
            <div className="space-y-3">
              {methods.map((method) => {
                const isSelected = selected === method;
                return (
                  <label
                    key={method}
                    className={`flex cursor-pointer items-center gap-4 rounded-xl border-2 px-4 py-3 transition-colors ${
                      isSelected ? "border-brand-blue bg-brand-blue-tint" : "border-border-subtle bg-surface hover:bg-elevated"
                    } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
                  >
                    <input
                      type="radio"
                      name={groupName}
                      value={method}
                      checked={isSelected}
                      disabled={disabled}
                      onChange={() => onSelect(method)}
                      className="h-5 w-5 shrink-0 accent-[#0238E9]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg font-semibold text-text-primary">{providerName(method)}</span>
                      <span className="block text-base text-text-secondary">{copy[method].caption}</span>
                    </span>
                    <MethodIcon method={method} className={`h-8 w-8 shrink-0 ${isSelected ? "text-brand-blue" : "text-text-secondary"}`} />
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>

        {/* Total and pay */}
        <div className="mt-6 flex items-center justify-between gap-4 border-t border-border-subtle pt-5">
          <span className="text-xl font-bold text-text-primary">{say("ui.totalDueToday")}</span>
          <span className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">{quoteLoading ? "…" : totalDue}</span>
        </div>

        <button
          type="button"
          disabled={!canPay || quoteLoading}
          onClick={() => selected && onPay(selected)}
          className="mt-4 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-lg bg-brand-blue px-4 text-lg font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              {busyLabel || "Processing..."}
            </>
          ) : (
            <>
              {selected ? say("ui.continueTo", { selected: providerName(selected) }) : say("ui.chooseAPaymentProvider")}
              {selected && <ArrowRight className="h-5 w-5" aria-hidden="true" />}
            </>
          )}
        </button>

        <p className="mt-3 flex items-center justify-center gap-2 text-base text-text-secondary">
          <Lock className="h-5 w-5" aria-hidden="true" />
          {selected ? say("ui.completePaymentOn", { selected: providerName(selected) }) : say("ui.secureCheckout")}
        </p>
      </div>
    </div>
  );
}
