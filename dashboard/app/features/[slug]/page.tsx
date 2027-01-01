import { localizeFeature } from "@/i18n/content";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { socialPreview } from "@/lib/social-preview";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, ChevronDown, Download } from "lucide-react";
import { getPresentationFeature, presentationFeatures } from "../../feature-content";
import FeatureVisual from "../../feature-visual";
import { MarketingFooter, MarketingHeader } from "../../marketing-shell";
import styles from "../../homepage.module.css";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return presentationFeatures.map(feature => ({ slug: feature.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const feature = getPresentationFeature((await params).slug);
  if (!feature) return {};
  return {
    title: `${feature.label} for your church presentation`,
    description: feature.copy,
    alternates: { canonical: `/features/${feature.id}` },
    openGraph: { images: [socialPreview], title: `${feature.label} | MakeChurchEazy`, description: feature.copy, url: `/features/${feature.id}` },
  };
}

export default async function FeaturePage({ params }: Props) {
  const say = await getTranslations();
  const source = getPresentationFeature((await params).slug);
  if (!source) notFound();
  const feature = localizeFeature(say, source);
  const index = presentationFeatures.indexOf(source);
  const related = [1, 2, 3].map(offset => localizeFeature(say, presentationFeatures[(index + offset) % presentationFeatures.length]));

  return <div className={styles.home}>
    <a className={styles.skipLink} href="#main">{say("ui.skipToContent")}</a>
    <MarketingHeader />
    <main id="main">
      <nav className={styles.breadcrumb} aria-label={say("ui.breadcrumb")}><Link href="/">{say("ui.home")}</Link><span>/</span><Link href="/features">{say("ui.features")}</Link><span>/</span><span aria-current="page">{feature.label}</span></nav>
      <section className={styles.detailHero}>
        <div className={styles.detailVisual}><FeatureVisual feature={feature} priority /><p>{feature.image ? say("ui.insideMakechurcheazy") : say("ui.illustrativeExample")}</p></div>
        <div className={styles.detailIntro}>
          <span className={styles.featureBadge}>{say("ui.feature2", { value: feature.label.toUpperCase() })}</span>
          <h1>{feature.title}</h1>
          <p>{feature.copy}</p>
          <Link href="/download" className={styles.button}><Download size={18} /> {say("ui.getMakechurcheazy")}</Link>
          <a href="#feature-guide" className={styles.textLink}>{say("ui.seeHowItWorks")} <ArrowRight size={17} /></a>
        </div>
      </section>
      <div className={styles.detailHighlights}>{feature.highlights.map(highlight => <span key={highlight}><Check size={17} />{highlight}</span>)}</div>

      <section className={styles.detailGuide} id="feature-guide">
        <div className={styles.guideHeading}><p className={styles.eyebrow}>{say("ui.aLittlePreparationASmootherService")}</p><h2>{say.rich("ui.makeItPartOfYourWorkflow", { br: () => <br /> })}</h2><p>{feature.note}</p></div>
        <div className={styles.guideSteps}>{feature.steps.map((step, i) => <article key={step.title}><span>0{i + 1}</span><div><h3>{step.title}</h3><p>{step.copy}</p></div></article>)}</div>
      </section>

      <section className={`${styles.section} ${styles.faqSection} ${styles.detailFaq}`}>
        <div><p className={styles.eyebrow}>{say("ui.goodToKnow")}</p><h2>{say.rich("ui.yourQuestionsAnswered", { br: () => <br /> })}</h2><Link href="/tutorials" className={styles.textLink}>{say("ui.watchTheTutorials")} <ArrowRight size={17} /></Link></div>
        <div className={styles.faqList}>{feature.questions.map(item => <details key={item.q}><summary>{item.q}<ChevronDown size={20} /></summary><p>{item.a}</p></details>)}<p className={styles.featurePlanNote}>{say.rich("ui.featureAvailabilityAndLimitsVaryByPlan", { c1: (chunks) => <Link href="/pricing">{chunks}</Link> })}</p></div>
      </section>

      <section className={styles.relatedSection}>
        <div className={styles.galleryHeading}><div><p className={styles.eyebrow}>{say("ui.keepExploring")}</p><h2>{say("ui.moreForYourService")}</h2></div><Link href="/features" className={styles.textLink}>{say("ui.allFeatures")} <ArrowRight size={17} /></Link></div>
        <div className={styles.featureCards}>{related.map(item => <Link href={`/features/${item.id}`} className={styles.featureCard} key={item.id}><div className={styles.cardVisual}><FeatureVisual feature={item} /></div><div className={styles.cardBody}><p>{item.label}</p><h3>{item.title.replace("\n", " ")}</h3><span>{say("ui.explore", { label: item.label })} <ArrowRight size={17} /></span></div></Link>)}</div>
      </section>
      <section className={styles.detailCta}><div><p className={styles.eyebrow}>{say("ui.forThePeopleBehindTheService2")}</p><h2>{say("ui.makeYourNextServiceEazier")}</h2></div><Link href="/download" className={styles.lightButton}><Download size={18} /> {say("ui.downloadMakechurcheazy")}</Link></section>
    </main>
    <MarketingFooter />
  </div>;
}
