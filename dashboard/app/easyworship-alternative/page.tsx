import { localizeQuestions } from "@/i18n/content";
import { useLocale, useTranslations } from "next-intl";
import { dateLocaleOf, type Translate } from "@/i18n/translate";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown, Download } from "lucide-react";
import { socialPreview } from "@/lib/social-preview";
import { MarketingFooter, MarketingHeader } from "../marketing-shell";
import shared from "../homepage.module.css";
import styles from "./page.module.css";

// Every EasyWorship fact below comes from their own site. Re-check them and update this date together.
const CHECKED = "2026-12-29";

const title = "EasyWorship Alternative for Church Media Teams | MakeChurchEazy";
const description = "An EasyWorship alternative with a free plan, OBS and vMix support and speech-to-scripture. Compare them and see how to bring your songs across.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/easyworship-alternative" },
  openGraph: { title, description, url: "/easyworship-alternative", images: [socialPreview] },
};

const rows = (say: Translate): [string, string, string][] => [
  [say("ui.freePlan2"), say("ui.yes0WithLimits"), say("ui.noFreePlan30DayTrialThen")],
  [say("ui.paidPriceStarting"), say("ui.ewPaidPrice"), say("ui.ewTheirPaidPrice")],
  [say("ui.whatPriceDependsOn"), say("ui.planAndCountry"), say("ui.planAndAverageWeeklyAttendance")],
  [say("ui.computersRow"), say("ui.windows10Or11AndMac"), say("ui.windows10Or11AndMacos14")],
  [say("ui.obsAndVmix"), say("ui.controlsBothPaidPlansCreateObsScenes"), say("ui.sendsToBothIncludingOverNdi")],
  [say("ui.speechToScriptureRow"), say("ui.ewSpeechHours"), say("ui.notListedOnThePagesWeChecked")],
  [say("ui.phoneRemote"), say("ui.growthPlan"), say("ui.freeAppForIphoneAndAndroid")],
  [say("ui.bibleVersions"), say("ui.ewBibleVersions"), say("ui.ewTheirBibleVersions")],
];

const steps = (say: Translate) => [
  { title: say("ui.installMakechurcheazy"), copy: say("ui.downloadItOnYourEasyworshipComputerIf") },
  { title: say("ui.openSongsAndChooseImportFromEasyworship"), copy: say("ui.pickYourLibraryOnADifferentComputer") },
  { title: say("ui.decideAboutMediaAndThemes"), copy: say("ui.tickTheOptionToBringPicturesVideos") },
  { title: say("ui.checkBeforeSunday"), copy: say("ui.openAFewSongsLookAtVerses") },
];

const faqs = [
  { q: "Is there a free alternative to EasyWorship?", a: "Yes. MakeChurchEazy has a Free plan with up to 10 songs, lyrics and media items and 5 Bible versions. Larger libraries need a paid plan." },
  { q: "Will I lose my songs when I switch?", a: "No. The import only reads your EasyWorship library and changes nothing in it. On the Free plan it brings in only as many songs as your plan has room for. After you upgrade, run it again and songs you already have are skipped." },
  { q: "Which EasyWorship versions can I import from?", a: "EasyWorship 6 and 7." },
  { q: "Do my service schedules come across?", a: "No. Songs, pictures, videos and themes can be imported. Schedules need to be rebuilt." },
  { q: "Will my themes look the same?", a: "Not exactly. Each EasyWorship theme becomes a theme with the same background. Check fonts and layout after importing." },
  { q: "Does it work without internet?", a: "Your songs, media and downloaded Bibles work offline. Signing in, downloading Bibles and speech-to-scripture need the internet." },
  { q: "Do I have to use OBS or vMix?", a: "No. You can also put content on a projector screen or a presentation link." },
];

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function EasyWorshipAlternativePage() {
  const say = useTranslations();
  const locale = useLocale();
  return (
    <div className={shared.home}>
      <a className={shared.skipLink} href="#main">{say("ui.skipToContent")}</a>
      <MarketingHeader />
      <main id="main">
        <section className={shared.detailHero}>
          <div className={shared.detailIntro}>
            <h1>{say("ui.anEasyworshipAlternativeForVolunteerMediaTeams")}</h1>
            <p>{say("ui.runBibleVersesWorshipLyricsAndMedia")}</p>
            <Link href="/download" className={shared.button}><Download size={18} aria-hidden="true" /> {say("ui.downloadForWindowsOrMac")}</Link>
            <a href="#switch" className={shared.textLink}>{say("ui.howToMoveYourSongs")} <ArrowRight size={17} aria-hidden="true" /></a>
          </div>
          <div className={shared.detailVisual}>
            <img src="/homepage/worship.webp" width="1024" height="640" alt={say("ui.makechurcheazyWorshipLyricsInsideObsShowingA")} />
            <p>{say("ui.worshipLyricsInMakechurcheazyInsideObs")}</p>
          </div>
        </section>

        <section className={styles.block} id="compare">
          <h2>{say("ui.makechurcheazyAndEasyworshipSideBySide")}</h2>
          <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={say("ui.comparisonTable")}>
            <table className={styles.table}>
              <thead><tr><th scope="col"><span className={styles.srOnly}>{say("ui.feature")}</span></th><th scope="col">MakeChurchEazy</th><th scope="col">EasyWorship</th></tr></thead>
              <tbody>{rows(say).map(([label, ours, theirs]) => <tr key={label}><th scope="row">{label}</th><td data-name="MakeChurchEazy">{ours}</td><td data-name="EasyWorship">{theirs}</td></tr>)}</tbody>
            </table>
          </div>
          <p className={styles.note}>{say.rich("ui.easyworshipDetailsAreFromItsPricingFeatures", { CHECKED: new Date(CHECKED).toLocaleDateString(dateLocaleOf(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), c1: (chunks) => <a href="https://easyworship.com/pricing">{chunks}</a>, c2: (chunks) => <a href="https://easyworship.com/software/streaming">{chunks}</a>, c3: (chunks) => <a href="https://help.easyworship.com/Systemrequirements.html">{chunks}</a>, c4: (chunks) => <Link href="/pricing">{chunks}</Link> })}</p>
        </section>

        <section className={styles.block}>
          <h2>{say("ui.whichOneShouldYouChoose")}</h2>
          <div className={styles.choice}>
            <div>
              <h3>{say("ui.chooseMakechurcheazyIf")}</h3>
              <ul><li>{say("ui.youWantToStartWithoutPaying")}</li><li>{say("ui.youRunYourServiceFromObsOr")}</li><li>{say("ui.youWantBibleVersesSuggestedAsThe")}</li><li>{say("ui.youWantPricingInYourLocalCurrency")}</li></ul>
            </div>
            <div>
              <h3>{say("ui.stayWithEasyworshipIf")}</h3>
              <ul><li>{say("ui.yourSetupDependsOnNdiOrAlpha")}</li><li>{say("ui.yourTeamReliesOnItsFreePhone")}</li><li>{say("ui.youUseItsIncludedMediaLibrary")}</li><li>{say("ui.yourCurrentSetupWorksAndNobodyWants")}</li></ul>
            </div>
          </div>
        </section>

        <section className={shared.detailGuide} id="switch">
          <div className={shared.guideHeading}>
            <h2>{say("ui.moveYourSongsFromEasyworship")}</h2>
            <p>{say("ui.importingIsFreeOnEveryPlanYour")}</p>
          </div>
          <div className={shared.guideSteps}>{steps(say).map((step, i) => <article key={step.title}><span>{i + 1}</span><div><h3>{step.title}</h3><p>{step.copy}</p></div></article>)}</div>
        </section>

        <section className={styles.block}>
          <h2>{say("ui.yourMediaComesToo")}</h2>
          <p className={styles.lead}>{say("ui.picturesAndVideosAreCopiedIntoYour")}</p>
          <img className={styles.shot} src="/homepage/media.webp" width="1024" height="640" loading="lazy" alt={say("ui.makechurcheazyMediaLibraryInsideObsWithAn")} />
        </section>

        <section className={`${shared.section} ${shared.faqSection} ${shared.detailFaq}`}>
          <div><h2>{say("ui.questionsBeforeYouSwitch")}</h2><Link href="/docs" className={shared.textLink}>{say("ui.readTheDocs")} <ArrowRight size={17} aria-hidden="true" /></Link></div>
          <div className={shared.faqList}>{localizeQuestions(say, "easyworshipFaq", faqs).map(item => <details key={item.q}><summary>{item.q}<ChevronDown size={20} aria-hidden="true" /></summary><p>{item.a}</p></details>)}</div>
        </section>

        <section className={shared.detailCta}>
          <div><h2>{say("ui.tryItBeforeSunday")}</h2></div>
          <Link href="/download" className={shared.lightButton}><Download size={18} aria-hidden="true" /> {say("ui.downloadMakechurcheazy")}</Link>
        </section>
        <p className={styles.disclaimer}>{say("ui.easyworshipIsATrademarkOfItsOwner")}</p>
      </main>
      <MarketingFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, "\\u003c") }} />
    </div>
  );
}
