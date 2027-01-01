import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import type { Metadata } from "next";
import { socialPreview } from "@/lib/social-preview";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronDown, Download, Mail, MessageCircle, Send } from "lucide-react";
import { MarketingFooter, MarketingHeader } from "../marketing-shell";
import shared from "../homepage.module.css";
import styles from "./contact.module.css";

const description = "Contact the MakeChurchEazy team for help with OBS setup, church presentations, your account, or choosing a plan. Find support, community links, and answers to common questions.";
export const metadata: Metadata = {
  title: "Contact us",
  description,
  alternates: { canonical: "/contact" },
  openGraph: { images: [socialPreview], title: "Contact the MakeChurchEazy team", description, url: "/contact" },
};

const channels = (say: Translate) => [
  { icon: Mail, title: say("ui.emailOurTeam"), description: say("ui.questionsAboutYourSetupAccountOrPlan"), label: "support@makechurcheazy.com", href: "mailto:support@makechurcheazy.com" },
  { icon: MessageCircle, title: say("ui.joinTheCommunity"), description: say("ui.meetOtherChurchMediaTeamsAndShare"), label: say("ui.joinUsOnWhatsapp"), href: "https://chat.whatsapp.com/EQIuXfpCTBOG7YOSf2nKqU?mode=gi_t" },
  { icon: Send, title: say("ui.connectOnTelegram"), description: say("ui.stayConnectedWithTheMakechurcheazyCommunityOn"), label: say("ui.openTelegram"), href: "https://t.me/makechurcheasy" },
  { icon: BookOpen, title: say("ui.findAHelpfulGuide"), description: say("ui.getPracticalInstructionsForObsBibleVerses"), label: say("ui.browseDocumentation"), href: "/docs" },
];

const faqs = (say: Translate) => [
  { question: say("ui.iMNewToMakechurcheazyWhereDo"), answer: <>{say.rich("ui.startWithTheDesktopDownloadThenFollow", { c1: (chunks) => <Link href="/download">{chunks}</Link>, c2: (chunks) => <Link href="/docs">{chunks}</Link> })}</> },
  { question: say("ui.doINeedToCreateObsScenes"), answer: <>{say.rich("ui.automaticObsSetupIsIncludedOnPaid", { c1: (chunks) => <Link href="/pricing">{chunks}</Link> })}</> },
  { question: say("ui.canYouHelpMeChooseAPlan"), answer: <>{say.rich("ui.yesEmailOurTeamWithTheFeatures", { c1: (chunks) => <a href="mailto:support@makechurcheazy.com?subject=Help%20choosing%20a%20plan">{chunks}</a>, c2: (chunks) => <Link href="/pricing">{chunks}</Link> })}</> },
  { question: say("ui.whatShouldIIncludeInASupport"), answer: <>{say("ui.tellUsWhatYouWereTryingTo")}</> },
  { question: say("ui.whereCanIGetHelpWithBilling"), answer: <>{say.rich("ui.emailSupportMakechurcheazyComFromTheAddress", { c1: (chunks) => <a href="mailto:support@makechurcheazy.com?subject=Account%20and%20billing%20help">{chunks}</a> })}</> },
  { question: say("ui.doYouHaveTutorialsForVolunteers"), answer: <>{say.rich("ui.yesVisitOurTutorialsAndDocumentationFor", { c1: (chunks) => <Link href="/tutorials">{chunks}</Link>, c2: (chunks) => <Link href="/docs">{chunks}</Link> })}</> },
  { question: say("ui.howDoIReportABugOr"), answer: <>{say.rich("ui.sendUsAnEmailForABug", { c1: (chunks) => <a href="mailto:support@makechurcheazy.com?subject=Bug%20report%20or%20feature%20suggestion">{chunks}</a> })}</> },
];

export default function ContactPage() {
  const say = useTranslations();
  return <div className={shared.home}>
    <a className={shared.skipLink} href="#main">{say("ui.skipToContent")}</a>
    <MarketingHeader />
    <main id="main" className={styles.page}>
      <section className={styles.intro} aria-labelledby="contact-heading">
        <div className={styles.heading}>
          <img src="/homepage/logo.webp" width="56" height="56" alt="" />
          <p className={styles.eyebrow}>{say("ui.contactUs")}</p>
          <h1 id="contact-heading">{say.rich("ui.aLittleHelpForThePeopleBehind", { br: () => <br className={styles.desktopBreak} /> })}</h1>
          <p>{say.rich("ui.fromYourFirstObsSetupToYour", { br: () => <br className={styles.desktopBreak} /> })}</p>
        </div>
        <div className={styles.channels}>
          {channels(say).map(({ icon: Icon, ...channel }) => <a key={channel.title} href={channel.href} className={styles.card} {...(channel.href.startsWith("https:") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            <span className={styles.icon}><Icon size={24} aria-hidden="true" /></span>
            <h2>{channel.title}</h2>
            <p>{channel.description}</p>
            <span className={styles.cardLink}>{channel.label}<ArrowRight size={16} aria-hidden="true" /></span>
          </a>)}
        </div>
      </section>
      <section className={styles.faq} aria-labelledby="faq-heading">
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>{say("ui.aFewHelpfulAnswers")}</p>
          <h2 id="faq-heading">{say("ui.frequentlyAskedQuestions")}</h2>
          <p>{say("ui.gettingStartedGettingConnectedAndGettingThe")}</p>
        </div>
        <div className={styles.questions}>
          {faqs(say).map((faq, index) => <details key={faq.question} open={index === 0}>
            <summary><span>{faq.question}</span><ChevronDown size={20} aria-hidden="true" /></summary>
            <div className={styles.answer}>{faq.answer}</div>
          </details>)}
        </div>
        <p className={styles.stillNeed}>{say("ui.stillHaveAQuestion")} <a href="mailto:support@makechurcheazy.com">{say("ui.talkToOurTeam")} <ArrowRight size={16} aria-hidden="true" /></a></p>
      </section>
      <section className={styles.cta} aria-labelledby="ready-heading">
        <span className={styles.icon}><Download size={24} aria-hidden="true" /></span>
        <h2 id="ready-heading">{say.rich("ui.makeRoomForTheServiceWeLl", { br: () => <br /> })}</h2>
        <p>{say("ui.bringYourScripturesSongsAndVisualsTogether")}</p>
        <div className={styles.actions}><Link href="/tutorials" className={shared.buttonOutline}>{say("ui.watchTutorials")}</Link><Link href="/download" className={shared.button}>{say("ui.getMakechurcheazy")} <ArrowRight size={16} aria-hidden="true" /></Link></div>
      </section>
    </main>
    <MarketingFooter />
  </div>;
}
