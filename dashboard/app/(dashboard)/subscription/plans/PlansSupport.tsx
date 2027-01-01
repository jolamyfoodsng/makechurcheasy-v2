"use client";

import { useTranslations } from "next-intl";
import { LifeBuoy, Mail, MessageCircle, MessageSquare, Phone, X } from "lucide-react";

const SUPPORT_EMAIL = "support@makechurcheazy.com";
const COMMUNITY_URL = "https://chat.whatsapp.com/EQIuXfpCTBOG7YOSf2nKqU?mode=gi_t";
/** Direct WhatsApp line, digits only with country code. 09054545286 is 2349054545286; the env value can override it. */
const SUPPORT_WHATSAPP = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "2349054545286").replace(/\D/g, "");

const whatsappHref = (message: string) =>
  SUPPORT_WHATSAPP ? `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}` : COMMUNITY_URL;
/** Phone line for calls and text messages, in international format. */
const SUPPORT_PHONE = "+2348126741053";
const callHref = `tel:${SUPPORT_PHONE}`;
const smsHref = (message: string) => `sms:${SUPPORT_PHONE}?&body=${encodeURIComponent(message)}`;
const emailHref = (subject: string) => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;

/** Opens a WhatsApp chat with support (or the community group when no direct line is set), with the message ready. */
export const contactAdminHref = (message: string) => whatsappHref(message);

/** A payment or plan error, with the way to reach support and the error text ready to send along. */
export function PlansErrorBanner({ message }: { message: string }) {
  const say = useTranslations();
  return (
    <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <p className="flex items-center gap-2 font-medium">
        <X className="h-4 w-4 shrink-0" aria-hidden /> {message}
      </p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-6 text-xs text-red-800">
        <span className="font-semibold">{say("ui.havingIssuesContactSupport")}</span>
        <a
          href={whatsappHref(`Hi MakeChurchEazy, I got this error on the plans page: "${message}"`)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-bold underline"
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
        </a>
        <a href={callHref} className="inline-flex items-center gap-1 font-bold underline">
          <Phone className="h-3.5 w-3.5" aria-hidden /> {say("ui.call")}
        </a>
        <a href={smsHref(`Hi MakeChurchEazy, I got this error on the plans page: "${message}"`)} className="inline-flex items-center gap-1 font-bold underline">
          <MessageSquare className="h-3.5 w-3.5" aria-hidden /> SMS
        </a>
        <a href={emailHref("MakeChurchEazy plans page error") + `&body=${encodeURIComponent(`Error: ${message}`)}`} className="inline-flex items-center gap-1 font-bold underline">
          <Mail className="h-3.5 w-3.5" aria-hidden /> {say("ui.email")}
        </a>
      </p>
    </div>
  );
}

/** One quiet line under the page header: help is a click away before anyone pays. */
export function PlansHelpStrip() {
  const say = useTranslations();
  const link = "inline-flex items-center gap-2 py-2 text-lg font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border border-border-subtle bg-brand-blue-tint/60 px-5 py-4 shadow-xs">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand-blue-tint text-brand-blue" aria-hidden="true">
          <LifeBuoy className="h-6 w-6" />
        </span>
        <span className="text-xl font-bold tracking-tight text-text-primary">{say("ui.needHelpChoosingAPlan")}</span>
      </div>
      <span className="flex flex-wrap items-center gap-x-6 gap-y-1 md:ml-auto md:divide-x md:divide-border-subtle [&>a]:md:pl-6 [&>a:first-child]:md:pl-0">
        <a href={whatsappHref("Hi MakeChurchEazy, I need help choosing a plan.")} target="_blank" rel="noopener noreferrer" className={link}>
          <MessageCircle className="h-5 w-5 text-emerald-600" aria-hidden /> WhatsApp
        </a>
        <a href={callHref} className={link}>
          <Phone className="h-5 w-5" aria-hidden /> {say("ui.call")}
        </a>
        <a href={smsHref("Hi MakeChurchEazy, I need help choosing a plan.")} className={link}>
          <MessageSquare className="h-5 w-5" aria-hidden /> SMS
        </a>
        <a href={emailHref("Help choosing a MakeChurchEazy plan")} className={link}>
          <Mail className="h-5 w-5" aria-hidden /> {say("ui.email")}
        </a>
      </span>
    </div>
  );
}

/** Reassurance right under the plan cards, where people hesitate over payment. */
export function PlansPaymentHelp() {
  const say = useTranslations();
  return (
    <p className="text-center text-xs text-slate-500">
      {say.rich("ui.paymentProblemOrQuestionAboutYourInvoice", { c1: (chunks) => <a
        href={whatsappHref("Hi MakeChurchEazy, I need help with a payment.")}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-emerald-700 hover:underline"
      >{chunks}</a>, c2: (chunks) => <a href={callHref} className="font-semibold text-[#0238E9] hover:underline">{chunks}</a>, c3: (chunks) => <a href={smsHref("Hi MakeChurchEazy, I need help with a payment.")} className="font-semibold text-[#0238E9] hover:underline">{chunks}</a>, c4: (chunks) => <a href={emailHref("MakeChurchEazy payment help")} className="font-semibold text-[#0238E9] hover:underline">{chunks}</a> })}
    </p>
  );
}

/** Small round button that stays in the corner while people compare plans. */
export function PlansFloatingHelp() {
  const say = useTranslations();
  return (
    <a
      href={whatsappHref("Hi MakeChurchEazy, I need help.")}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={say("ui.chatWithSupportOnWhatsapp")}
      className="fixed bottom-5 right-5 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white shadow-lg transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
    >
      <MessageCircle className="h-5 w-5" aria-hidden />
      <span className="hidden sm:inline">{say("ui.needHelp")}</span>
    </a>
  );
}
