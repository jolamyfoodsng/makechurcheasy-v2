import { localizeFeature } from "@/i18n/content";
import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { presentationFeatures } from "../feature-content";
import FeatureVisual from "../feature-visual";
import { MarketingHeader, MarketingFooter } from "../marketing-shell";
import styles from "../homepage.module.css";

export const metadata: Metadata = {
  title: "Explore church presentation features",
  description: "Explore Bible, worship lyrics, media, lower thirds, tickers, countdowns, multi-view and Verse AI in MakeChurchEazy.",
  alternates: { canonical: "/features" },
};

export default function FeaturesPage() {
  const say = useTranslations();
  return <div className={styles.home}>
    <a className={styles.skipLink} href="#main">{say("ui.skipToContent")}</a><MarketingHeader />
    <main id="main">
      <section className={styles.directoryIntro}><p className={styles.eyebrow}>{say("ui.theMakechurcheazyToolkit")}</p><h1>{say.rich("ui.everyPartOfYourServiceOneFamiliar", { br: () => <br />, c1: (chunks) => <span>{chunks}</span> })}</h1><p>{say("ui.fromTheFirstSongToTheFinal")}</p></section>
      <section className={styles.featureDirectory} aria-label={say("ui.allPresentationFeatures")}>
        <div className={styles.featureCards}>{presentationFeatures.map(item => localizeFeature(say, item)).map(feature => <Link key={feature.id} href={`/features/${feature.id}`} className={styles.featureCard}><div className={styles.cardVisual}><FeatureVisual feature={feature} /></div><div className={styles.cardBody}><p>{feature.label}</p><h2>{feature.title.replace("\n", " ")}</h2><p className={styles.cardDescription}>{feature.copy}</p><span>{say("ui.explore", { label: feature.label })} <ArrowRight size={17} /></span></div></Link>)}</div>
        <p className={styles.availability}>{say("ui.featureAvailabilityAndLimitsVaryByPlan2")} <Link href="/pricing">{say("ui.comparePlans")} <ArrowRight size={13} /></Link></p>
      </section>
      <section className={styles.detailCta}><div><p className={styles.eyebrow}>{say("ui.lessSetupMoreService")}</p><h2>{say("ui.readyForYourNextSunday")}</h2></div><Link href="/download" className={styles.lightButton}><Download size={18} /> {say("ui.downloadMakechurcheazy")}</Link></section>
    </main><MarketingFooter />
  </div>;
}
