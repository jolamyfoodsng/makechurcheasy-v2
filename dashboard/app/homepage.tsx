"use client";

import { localizeQuestions } from "@/i18n/content";
import { useTranslations } from "next-intl";
import { ArrowRight, ChevronDown, Download, Monitor, Radio } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./homepage.module.css";
import { MarketingHeader, MarketingFooter } from "./marketing-shell";
import FeatureBento from "./feature-bento";
import NoSetupSection from "./no-setup-section";
import VerseAiShowcase from "./verse-ai-showcase";
import PricingContent from "./pricing/PricingContent";
import ProofStrip from "./proof-strip";
import StudioModeSection from "./studio-mode-section";
import { homepageFaq as questions } from "./homepage-faq";

function ProductView() {
  const say = useTranslations();
  return <div className={styles.showcasePanel}>
    <div className={styles.showcaseImage}>
      <img className={styles.showcasePoster} src="/homepage/church-presentation-software-obs-hero-poster.jpg" alt="" aria-hidden="true" fetchPriority="high" />
      <video className={styles.showcaseVideo} autoPlay muted loop playsInline preload="metadata" poster="/homepage/church-presentation-software-obs-hero-poster.jpg" aria-label={say("ui.makechurcheazyChurchPresentationSoftwareDisplayingBibleVerses")}>
        <source src="/homepage/church-presentation-software-obs-hero.mp4" type="video/mp4" />
        <source src="/homepage/church-presentation-software-obs-hero.webm" type="video/webm" />
      </video>
    </div>
  </div>;
}

export default function Homepage() {
  const say = useTranslations();
  const [downloadLabel, setDownloadLabel] = useState(say("ui.downloadMakechurcheazy"));

  useEffect(() => {
    const ua = navigator.userAgent;
    if (/Windows/i.test(ua)) setDownloadLabel(say("ui.downloadForWindows"));
    else if (/Macintosh|Mac OS/i.test(ua)) setDownloadLabel(say("ui.downloadForMacos"));
  }, []);

  return <div className={`${styles.home} ${styles.homePage}`}>
    <a className={styles.skipLink} href="#main">{say("ui.skipToContent")}</a>
    <MarketingHeader homepage />

    <main id="main">
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <h1>{say.rich("ui.bibleLyricsAndLowerThirdsOnYour", { br: () => <br />, c1: (chunks) => <span>{chunks}</span> })}</h1>
          <p className={styles.heroDescription}>{say("ui.churchPresentationSoftwareThatWorksInsideObs")}</p>
          <div className={styles.heroActions}>
            <Link href="/download" className={styles.downloadButton}>
              <Download size={20} /> {say("ui.downloadForFree2")}
            </Link>
          </div>
          <p className={styles.platforms}><Monitor size={14} /> <b>{say("ui.macWindows")}</b> <span aria-hidden="true">·</span> <b>{say("ui.setUpInMinutes")}</b> <span aria-hidden="true">·</span> <b>{say("ui.bibleLyricsWorkOffline")}</b></p>
        </div>
        <div className={styles.heroProduct}><ProductView /></div>
      </section>

      <ProofStrip />

      <VerseAiShowcase />

      <FeatureBento />

      <NoSetupSection />

      <StudioModeSection />

      <section className={styles.obsSection} id="obs-workflow"><div className={styles.obsInner}><div className={styles.obsImage}><img src="/homepage/obs.webp" alt={say("ui.obsStudioWithTheMakechurcheazyPresentationDock")} width="1269" height="768" loading="lazy" /></div><div className={styles.obsHeading}><p className={styles.eyebrow}><Radio size={15} /> {say("ui.builtForObsStudio")}</p><h2>{say.rich("ui.oneScreenZeroWindowSwitching", { br: () => <br />, c1: (chunks) => <span>{chunks}</span> })}</h2><p>{say("ui.noSecondLaptopNoPanicAltTabbing")}</p></div></div></section>

      <PricingContent embedded sectionId="plans" />

      <section className={`${styles.section} ${styles.faqSection}`}><div><p className={styles.eyebrow}>{say("ui.goodQuestions")}</p><h2>{say.rich("ui.aLittleClarityBeforeYouBegin", { br: () => <br /> })}</h2><Link href="/support" className={styles.textLink}>{say("ui.visitSupport")} <ArrowRight size={17} /></Link></div><div className={styles.faqList}>{localizeQuestions(say, "faq", questions).map(item => <details key={item.q}><summary>{item.q}<ChevronDown size={20} /></summary><p>{item.a}</p></details>)}</div></section>

      <section className={styles.finalCta}><div className={styles.finalMark}><img src="/homepage/logo-light.webp" alt="" width="58" height="58" /></div><p className={styles.eyebrow}>{say("ui.lessFrictionMoreFocus")}</p><h2>{say.rich("ui.makeYourNextServiceEazier2", { br: () => <br />, c1: (chunks) => <span>{chunks}</span> })}</h2><p>{say.rich("ui.bibleWorshipMediaLowerThirdsAiBuilt", { br: () => <br /> })}</p><Link href="/download" className={styles.lightButton}><Download size={19} />{downloadLabel}</Link><p className={styles.finalPlatforms}>{say("ui.windowsMacos")}</p></section>
    </main>

    <MarketingFooter />

  </div>;
}
