import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Download, ExternalLink } from "lucide-react";
import { socialPreview } from "@/lib/social-preview";
import { FOUNDER, aboutPageJsonLd, founderProfileLinks } from "@/lib/founder";
import { MarketingFooter, MarketingHeader } from "../marketing-shell";
import shared from "../homepage.module.css";
import styles from "./about.module.css";

const title = `About ${FOUNDER.name}, ${FOUNDER.jobTitle}`;
const description = `${FOUNDER.summary} Learn who is behind MakeChurchEazy and why it was built for church media teams.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/about" },
  openGraph: { type: "profile", images: [socialPreview], title: `${FOUNDER.name}, ${FOUNDER.jobTitle} of ${FOUNDER.company}`, description, url: "/about" },
};

const facts = (say: Translate) => [
  { label: say("ui.runsOn"), value: "Windows and macOS" },
  { label: say("ui.worksWith"), value: "OBS Studio" },
  { label: say("ui.bibleVersions"), value: "1,000+ in 250+ languages" },
  { label: say("ui.plans"), value: "Free plan available" },
];

export default function AboutPage() {
  const say = useTranslations();
  const profiles = founderProfileLinks();
  return <div className={shared.home}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutPageJsonLd()).replace(/</g, "\\u003c") }} />
    <a className={shared.skipLink} href="#main">{say("ui.skipToContent")}</a>
    <MarketingHeader />
    <main id="main" className={styles.page}>
      <section className={styles.intro} aria-labelledby="about-heading">
        <p className={styles.eyebrow}>{FOUNDER.jobTitle}, {FOUNDER.company}</p>
        <h1 id="about-heading">{FOUNDER.name}</h1>
        <p className={styles.lead}>
          {say.rich("ui.isTheFounderAndCeoOfChurch", { name: FOUNDER.name, company: FOUNDER.company, c1: (chunks) => <Link href="/">{chunks}</Link> })}
        </p>
      </section>

      <section className={styles.section} aria-labelledby="company-heading">
        <h2 id="company-heading">{say("ui.about", { company: FOUNDER.company })}</h2>
        <p>
          {say("ui.isBuiltForThePeopleBehindThe", { company: FOUNDER.company })}
        </p>
        <dl className={styles.facts}>
          {facts(say).map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
        </dl>
        <div className={styles.actions}>
          <Link className={shared.button} href="/download"><Download size={16} aria-hidden="true" /> {say("ui.downloadMakechurcheazy")}</Link>
          <Link className={styles.textLink} href="/features">{say("ui.seeWhatItDoes")} <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </section>

      {profiles.length > 0 && <section className={styles.section} aria-labelledby="online-heading">
        <h2 id="online-heading">{say("ui.findOnline", { givenName: FOUNDER.givenName })}</h2>
        <ul className={styles.profiles}>
          {profiles.map((link) => <li key={link.key}>
            <a href={link.href} target="_blank" rel="me noopener noreferrer">{link.label}<ExternalLink size={14} aria-hidden="true" /></a>
          </li>)}
        </ul>
      </section>}

      <section className={styles.section} aria-labelledby="contact-heading">
        <h2 id="contact-heading">{say("ui.getInTouch")}</h2>
        <p>
          {say.rich("ui.forHelpWithYourSetupOrAccount", { c1: (chunks) => <a href="mailto:support@makechurcheazy.com">{chunks}</a>, c2: (chunks) => <Link href="/contact">{chunks}</Link> })}
        </p>
      </section>
    </main>
    <MarketingFooter />
  </div>;
}
