"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  ChevronDown,
  CreditCard,
  Download,
  HelpCircle,
  Image,
  KeyRound,
  Mail,
  MessageCircle,
  Monitor,
  Send,
  Shield,
  UploadCloud,
  Wifi,
  Wrench,
  X,
  Zap,
} from "lucide-react";

type GuideKey = "general" | "presentation" | "songs" | "media" | "prepare";

interface FAQ {
  questionKey: string;
  answerKey: string;
  categoryKey: string;
  categoryIcon: LucideIcon;
  /** Classes for the small icon tile in front of the question. */
  tile: string;
}

interface QuickStep {
  titleKey: string;
  descriptionKey: string;
  href?: string;
  guideKey?: GuideKey;
  icon: LucideIcon;
}

const SUPPORT_EMAIL = "support@makechurcheazy.com";
const COMMUNITY_URL = "https://chat.whatsapp.com/EQIuXfpCTBOG7YOSf2nKqU?mode=gi_t";
const TELEGRAM_URL = "https://t.me/makechurcheasy";

const QUICK_STEPS: QuickStep[] = [
  {
    titleKey: "stepDownloadTitle",
    descriptionKey: "stepDownloadDesc",
    href: "/downloads",
    icon: Download,
  },
  {
    titleKey: "stepPairTitle",
    descriptionKey: "stepPairDesc",
    href: "/devices",
    icon: Wifi,
  },
  {
    titleKey: "stepPrepareTitle",
    descriptionKey: "stepPrepareDesc",
    guideKey: "prepare",
    icon: BookOpen,
  },
  {
    titleKey: "stepPresentTitle",
    descriptionKey: "stepPresentDesc",
    guideKey: "presentation",
    icon: Monitor,
  },
];

const GUIDE_CONTENT: Record<GuideKey, {
  titleKey: string;
  introKey: string;
  stepKeys: string[];
  icon: LucideIcon;
}> = {
  general: {
    titleKey: "guideGeneralTitle",
    introKey: "guideGeneralIntro",
    stepKeys: ["guideGeneralStepOne", "guideGeneralStepTwo", "guideGeneralStepThree", "guideGeneralStepFour"],
    icon: BookOpen,
  },
  presentation: {
    titleKey: "guidePresentationTitle",
    introKey: "guidePresentationIntro",
    stepKeys: [
      "guidePresentationStepOne",
      "guidePresentationStepTwo",
      "guidePresentationStepThree",
      "guidePresentationStepFour",
    ],
    icon: Monitor,
  },
  songs: {
    titleKey: "guideSongsTitle",
    introKey: "guideSongsIntro",
    stepKeys: ["guideSongsStepOne", "guideSongsStepTwo", "guideSongsStepThree", "guideSongsStepFour"],
    icon: UploadCloud,
  },
  media: {
    titleKey: "guideMediaTitle",
    introKey: "guideMediaIntro",
    stepKeys: ["guideMediaStepOne", "guideMediaStepTwo", "guideMediaStepThree", "guideMediaStepFour"],
    icon: Image,
  },
  prepare: {
    titleKey: "guidePrepareTitle",
    introKey: "guidePrepareIntro",
    stepKeys: ["guidePrepareStepOne", "guidePrepareStepTwo", "guidePrepareStepThree", "guidePrepareStepFour"],
    icon: Wrench,
  },
};

const FAQS: FAQ[] = [
  { questionKey: "faqQ1", answerKey: "faqA1", categoryKey: "Devices", categoryIcon: Monitor, tile: "bg-brand-blue-tint text-brand-blue" },
  { questionKey: "faqQ2", answerKey: "faqA2", categoryKey: "Credits", categoryIcon: Zap, tile: "bg-brand-purple/10 text-brand-purple" },
  { questionKey: "faqQ3", answerKey: "faqA3", categoryKey: "Integration", categoryIcon: Wifi, tile: "bg-emerald-50 text-emerald-600" },
  { questionKey: "faqQ4", answerKey: "faqA4", categoryKey: "Billing", categoryIcon: CreditCard, tile: "bg-orange-50 text-orange-500" },
  { questionKey: "faqQ5", answerKey: "faqA5", categoryKey: "Security", categoryIcon: Shield, tile: "bg-brand-blue-tint text-brand-blue" },
  { questionKey: "faqQ6", answerKey: "faqA6", categoryKey: "Devices", categoryIcon: Monitor, tile: "bg-pink-50 text-pink-500" },
  { questionKey: "faqQ7", answerKey: "faqA7", categoryKey: "General", categoryIcon: HelpCircle, tile: "bg-brand-purple/10 text-brand-purple" },
  { questionKey: "faqQ8", answerKey: "faqA8", categoryKey: "Account", categoryIcon: KeyRound, tile: "bg-teal-50 text-teal-600" },
];

/** Colour of the icon tile on each setup step, in step order. */
const STEP_TILES = [
  "bg-brand-blue-tint text-brand-blue",
  "bg-emerald-50 text-emerald-600",
  "bg-brand-purple/10 text-brand-purple",
  "bg-orange-50 text-orange-500",
];

const CARD = "rounded-xl border border-border-subtle bg-surface shadow-xs";

function SupportAction({
  href,
  onClick,
  className,
  children,
}: {
  href?: string;
  onClick?: () => void;
  className: string;
  children: ReactNode;
}) {
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={`${className} w-full text-left`}>
      {children}
    </button>
  );
}

export default function SupportPage() {
  const say = useTranslations();
  const t = useTranslations("support");
  const [openFAQ, setOpenFAQ] = useState<string | null>(FAQS[0]?.questionKey ?? null);
  const [activeGuide, setActiveGuide] = useState<GuideKey | null>(null);

  const activeGuideContent = activeGuide ? GUIDE_CONTENT[activeGuide] : null;
  const ActiveGuideIcon = activeGuideContent?.icon;

  const faqs = useMemo(
    () =>
      FAQS.map((faq) => ({
        ...faq,
        question: t(faq.questionKey),
        answer: t(faq.answerKey),
      })),
    [t],
  );

  const stripLink =
    "inline-flex items-center gap-2 py-2 text-lg font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 pb-16 md:p-8">
      {/* First setup checklist */}
      <section aria-labelledby="checklist-heading" className={`${CARD} p-5 sm:p-6`}>
        <h2 id="checklist-heading" className="text-3xl font-bold tracking-tight text-text-primary">{t("quickStartHeading")}</h2>
        <p className="mt-1 text-base text-text-muted">{t("quickStartDesc")}</p>
        <ol className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {QUICK_STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.titleKey} className="flex">
                <SupportAction
                  href={step.href}
                  onClick={step.guideKey ? () => setActiveGuide(step.guideKey ?? null) : undefined}
                  className="group flex w-full flex-col rounded-xl border border-border-subtle bg-surface p-5 transition-colors hover:border-brand-blue/40 hover:bg-elevated/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className={`flex h-14 w-14 items-center justify-center rounded-lg ${STEP_TILES[index % STEP_TILES.length]}`} aria-hidden="true">
                      <Icon className="h-7 w-7" />
                    </span>
                    <span className="text-base text-text-muted" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  </span>
                  <span className="mt-4 block text-xl font-bold leading-snug tracking-tight text-text-primary">
                    {index + 1} {t(step.titleKey)}
                  </span>
                  <span className="mt-2 block text-base leading-7 text-text-secondary">{t(step.descriptionKey)}</span>
                </SupportAction>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Frequently asked questions */}
      <section aria-labelledby="faq-heading" className={`${CARD} p-5 sm:p-6`}>
        <h2 id="faq-heading" className="text-3xl font-bold tracking-tight text-text-primary">{t("faqHeading")}</h2>
        <p className="mt-1 text-base text-text-muted">{t("faqIntro")}</p>
        <div className="mt-5 divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle">
          {faqs.map((faq) => {
            const isOpen = openFAQ === faq.questionKey;
            const CategoryIcon = faq.categoryIcon;
            return (
              <div key={faq.questionKey} className={isOpen ? "bg-brand-blue-tint/70" : "bg-surface"}>
                <button
                  type="button"
                  onClick={() => setOpenFAQ(isOpen ? null : faq.questionKey)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-elevated/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-blue"
                >
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${faq.tile}`} aria-hidden="true">
                    <CategoryIcon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1 text-lg font-semibold text-text-primary">{faq.question}</span>
                  <ChevronDown className={`h-6 w-6 shrink-0 text-text-secondary transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                {isOpen && <p className="px-4 pb-4 text-base leading-7 text-text-secondary sm:pl-[4.75rem]">{faq.answer}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {/* Other ways to reach us */}
      <section aria-labelledby="contact-heading" className={`${CARD} flex flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4`}>
        <h2 id="contact-heading" className="text-xl font-bold tracking-tight text-text-primary">{t("contactHeading")}</h2>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 md:ml-auto">
          <a href={`mailto:${SUPPORT_EMAIL}`} className={stripLink}>
            <Mail className="h-5 w-5" aria-hidden="true" />
            {say("ui.email")}
          </a>
          <a href={COMMUNITY_URL} target="_blank" rel="noopener noreferrer" className={stripLink}>
            <MessageCircle className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            WhatsApp
          </a>
          <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={stripLink}>
            <Send className="h-5 w-5 text-sky-600" aria-hidden="true" />
            Telegram
          </a>
          <button type="button" onClick={() => setActiveGuide("general")} className={stripLink}>
            <BookOpen className="h-5 w-5" aria-hidden="true" />
            {t("docsTitle")}
          </button>
        </div>
      </section>

      {activeGuideContent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="support-guide-title"
          onClick={() => setActiveGuide(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-4 border-b border-slate-200 p-5 md:p-6">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                {ActiveGuideIcon && <ActiveGuideIcon className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="support-guide-title" className="text-xl font-semibold text-slate-950">
                  {t(activeGuideContent.titleKey)}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {t(activeGuideContent.introKey)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveGuide(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                aria-label={t("closeGuide")}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 md:p-6">
              <h3 className="text-sm font-semibold text-slate-950">
                {t("guideStepsHeading")}
              </h3>
              <ol className="mt-4 space-y-3">
                {activeGuideContent.stepKeys.map((stepKey, index) => (
                  <li key={stepKey} className="flex gap-3 rounded-lg bg-slate-50 p-4">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-semibold text-white">
                      {index + 1}
                    </span>
                    <span className="text-sm leading-6 text-slate-700">
                      {t(stepKey)}
                    </span>
                  </li>
                ))}
              </ol>
              <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
                <p className="text-sm leading-6 text-blue-950">
                  {t("guideSupportNote")}
                </p>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-800"
                >
                  <Mail className="h-4 w-4" />
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
