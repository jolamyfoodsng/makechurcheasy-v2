"use client";

import { useState } from "react";
import { ChevronDown, LifeBuoy, Mail, MessageCircle, MessageSquare, Phone, Users, X } from "lucide-react";

const SUPPORT_EMAIL = "support@makechurcheazy.com";
const COMMUNITY_URL = "https://chat.whatsapp.com/EQIuXfpCTBOG7YOSf2nKqU?mode=gi_t";
/** Direct WhatsApp line, digits only with country code. 09054545286 is 2349054545286; the env value can override it. */
const SUPPORT_WHATSAPP = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "2349054545286").replace(/\D/g, "");

const whatsappHref = (message: string) =>
  SUPPORT_WHATSAPP ? `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}` : COMMUNITY_URL;
/** Phone line for calls and text messages, in international format. */
const SUPPORT_PHONE = "+2348126741053";
const SUPPORT_PHONE_LABEL = "+234 812 674 1053";
const callHref = `tel:${SUPPORT_PHONE}`;
const smsHref = (message: string) => `sms:${SUPPORT_PHONE}?&body=${encodeURIComponent(message)}`;
const emailHref = (subject: string) => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;

/** A payment or plan error, with the way to reach support and the error text ready to send along. */
export function PlansErrorBanner({ message }: { message: string }) {
  return (
    <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <p className="flex items-center gap-2 font-medium">
        <X className="h-4 w-4 shrink-0" aria-hidden /> {message}
      </p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-6 text-xs text-red-800">
        <span className="font-semibold">Having issues? Contact support.</span>
        <a
          href={whatsappHref(`Hi MakeChurchEazy, I got this error on the plans page: "${message}"`)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-bold underline"
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
        </a>
        <a href={callHref} className="inline-flex items-center gap-1 font-bold underline">
          <Phone className="h-3.5 w-3.5" aria-hidden /> Call
        </a>
        <a href={smsHref(`Hi MakeChurchEazy, I got this error on the plans page: "${message}"`)} className="inline-flex items-center gap-1 font-bold underline">
          <MessageSquare className="h-3.5 w-3.5" aria-hidden /> SMS
        </a>
        <a href={emailHref("MakeChurchEazy plans page error") + `&body=${encodeURIComponent(`Error: ${message}`)}`} className="inline-flex items-center gap-1 font-bold underline">
          <Mail className="h-3.5 w-3.5" aria-hidden /> Email
        </a>
      </p>
    </div>
  );
}

/** One quiet line under the page header: help is a click away before anyone pays. */
export function PlansHelpStrip() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-2xs">
      <LifeBuoy className="h-4 w-4 shrink-0 text-[#0238E9]" aria-hidden />
      <span className="font-semibold text-slate-800">Not sure which plan fits?</span>
      <span className="text-slate-500">Talk to us before you pay.</span>
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:ml-auto">
        <a
          href={whatsappHref("Hi MakeChurchEazy, I need help choosing a plan.")}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:underline"
        >
          <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
        </a>
        <a href={callHref} className="inline-flex items-center gap-1.5 font-semibold text-[#0238E9] hover:underline">
          <Phone className="h-4 w-4" aria-hidden /> Call
        </a>
        <a href={smsHref("Hi MakeChurchEazy, I need help choosing a plan.")} className="inline-flex items-center gap-1.5 font-semibold text-[#0238E9] hover:underline">
          <MessageSquare className="h-4 w-4" aria-hidden /> SMS
        </a>
        <a href={emailHref("Help choosing a MakeChurchEazy plan")} className="inline-flex items-center gap-1.5 font-semibold text-[#0238E9] hover:underline">
          <Mail className="h-4 w-4" aria-hidden /> Email
        </a>
      </span>
    </div>
  );
}

/** Reassurance right under the plan cards, where people hesitate over payment. */
export function PlansPaymentHelp() {
  return (
    <p className="text-center text-xs text-slate-500">
      Payment problem or question about your invoice?{" "}
      <a
        href={whatsappHref("Hi MakeChurchEazy, I need help with a payment.")}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-emerald-700 hover:underline"
      >
        Message us on WhatsApp
      </a>
      ,{" "}
      <a href={callHref} className="font-semibold text-[#0238E9] hover:underline">
        call
      </a>
      ,{" "}
      <a href={smsHref("Hi MakeChurchEazy, I need help with a payment.")} className="font-semibold text-[#0238E9] hover:underline">
        text
      </a>{" "}
      or{" "}
      <a href={emailHref("MakeChurchEazy payment help")} className="font-semibold text-[#0238E9] hover:underline">
        email support
      </a>
      .
    </p>
  );
}

const FAQ: Array<{ q: string; a: string }> = [
  {
    q: "How can I pay?",
    a: "Pay with a card, bank transfer or M-Pesa, or with crypto (BTC, ETH, USDT and more). Your plan activates as soon as the payment goes through.",
  },
  {
    q: "Can I switch plans later?",
    a: "Yes. When you move between Basic and Growth, the unused time on your current plan is credited toward the new one.",
  },
  {
    q: "What about Pro for several campuses?",
    a: "Pro is set up with you directly. Tell us about your campuses and we will work out the right setup and price.",
  },
  {
    q: "I paid but my plan has not changed.",
    a: "Message us with the email you signed up with and your payment reference, and we will sort it out.",
  },
];

/** Full support block at the bottom of the page: channels, then the common questions. */
export function PlansSupportSection() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section aria-labelledby="plans-support-title" className="space-y-5">
      <div>
        <h2 id="plans-support-title" className="text-xl font-extrabold tracking-tight text-slate-900">
          Need help?
        </h2>
        <p className="text-sm text-slate-500">Real people from the MakeChurchEazy team answer, not a bot.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <ChannelCard
          icon={<MessageCircle className="h-5 w-5" aria-hidden />}
          tone="emerald"
          title={SUPPORT_WHATSAPP ? "WhatsApp us" : "WhatsApp community"}
          text={SUPPORT_WHATSAPP ? "The quickest way to reach us. Send a message and we reply here." : "Ask the team and other church media volunteers."}
          action={SUPPORT_WHATSAPP ? "Chat on WhatsApp" : "Join the community"}
          href={whatsappHref("Hi MakeChurchEazy, I have a question about plans.")}
          external
        />
        <ChannelCard
          icon={<Mail className="h-5 w-5" aria-hidden />}
          tone="blue"
          title="Email support"
          text={`Send details and screenshots to ${SUPPORT_EMAIL}. Growth and Pro get priority.`}
          action="Write to us"
          href={emailHref("MakeChurchEazy support")}
        />
        <ChannelCard
          icon={<Phone className="h-5 w-5" aria-hidden />}
          tone="blue"
          title="Call us"
          text={`Speak to someone on ${SUPPORT_PHONE_LABEL}. Best for payment problems.`}
          action="Call now"
          href={callHref}
        />
        <ChannelCard
          icon={<MessageSquare className="h-5 w-5" aria-hidden />}
          tone="blue"
          title="Send an SMS"
          text="Prefer a text message? Send it and we reply as soon as we can."
          action="Text us"
          href={smsHref("Hi MakeChurchEazy, I have a question about plans.")}
        />
        <ChannelCard
          icon={<Users className="h-5 w-5" aria-hidden />}
          tone="slate"
          title="Community"
          text="Tips, setup help and ideas from churches using MakeChurchEazy every Sunday."
          action="Join WhatsApp group"
          href={COMMUNITY_URL}
          external
        />
      </div>

      <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {FAQ.map((item, index) => {
          const expanded = open === index;
          return (
            <div key={item.q}>
              <button
                type="button"
                onClick={() => setOpen(expanded ? null : index)}
                aria-expanded={expanded}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50"
              >
                {item.q}
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden />
              </button>
              {expanded && <p className="px-5 pb-4 text-sm leading-relaxed text-slate-600">{item.a}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Small round button that stays in the corner while people compare plans. */
export function PlansFloatingHelp() {
  return (
    <a
      href={whatsappHref("Hi MakeChurchEazy, I need help.")}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with support on WhatsApp"
      className="fixed bottom-5 right-5 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white shadow-lg transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
    >
      <MessageCircle className="h-5 w-5" aria-hidden />
      <span className="hidden sm:inline">Need help?</span>
    </a>
  );
}

function ChannelCard({
  icon,
  tone,
  title,
  text,
  action,
  href,
  external,
}: {
  icon: React.ReactNode;
  tone: "emerald" | "blue" | "slate";
  title: string;
  text: string;
  action: string;
  href: string;
  external?: boolean;
}) {
  const badge = tone === "emerald" ? "bg-emerald-50 text-emerald-700" : tone === "blue" ? "bg-blue-50 text-[#0238E9]" : "bg-slate-100 text-slate-700";
  const link = tone === "emerald" ? "text-emerald-700" : tone === "blue" ? "text-[#0238E9]" : "text-slate-800";
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
      <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${badge}`}>{icon}</span>
      <div>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        <p className="mt-1 text-sm text-slate-500">{text}</p>
      </div>
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className={`mt-auto text-sm font-bold hover:underline ${link}`}
      >
        {action} →
      </a>
    </div>
  );
}
