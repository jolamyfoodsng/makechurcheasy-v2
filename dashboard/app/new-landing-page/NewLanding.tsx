"use client";

import { localizeQuestions } from "@/i18n/content";
import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, BookOpen, Cast, Check, ChevronDown, Download, Film, Menu, Mic, Music2, Pause, Play, Timer, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { homepageFaq } from "../homepage-faq";
import { usePricingData } from "../pricing/pricing-data";
import styles from "./new-landing.module.css";

const DEMO_ID = "xaxjdEGEr0o";

/** One download label, detected once, used by every download button on the page. */
function useDownloadLabel() {
  const say = useTranslations();
  const [label, setLabel] = useState(say("ui.downloadFree"));
  useEffect(() => {
    const ua = navigator.userAgent;
    if (/Windows/i.test(ua)) setLabel(say("ui.downloadForWindows"));
    else if (/Macintosh|Mac OS/i.test(ua)) setLabel(say("ui.downloadForMacos"));
  }, []);
  return label;
}

function DownloadButton({ className }: { className?: string }) {
  const label = useDownloadLabel();
  return (
    <Link className={`${styles.button} ${styles.buttonPrimary} ${className ?? ""}`} href="/download">
      <Download size={18} aria-hidden="true" /> {label}
    </Link>
  );
}

/** The hero loop. It can be paused, and it stays still when the visitor prefers reduced motion. */
function HeroVideo() {
  const say = useTranslations();
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      ref.current?.pause();
      setPlaying(false);
    }
  }, []);

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) { video.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); }
    else { video.pause(); setPlaying(false); }
  };

  return (
    <div className={styles.heroVideo}>
      <video ref={ref} autoPlay muted loop playsInline preload="metadata" poster="/homepage/new-landing/hero-poster.jpg" aria-label={say("ui.makechurcheazySendingBibleVersesToTheStream")}>
        <source src="/homepage/new-landing/hero-loop.mp4" type="video/mp4" />
        <source src="/homepage/new-landing/hero-loop.webm" type="video/webm" />
      </video>
      <button type="button" className={styles.videoToggle} onClick={toggle} aria-pressed={!playing}>
        {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        {playing ? say("ui.pauseVideo") : say("ui.playVideo2")}
      </button>
    </div>
  );
}

function Header() {
  const say = useTranslations();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); document.getElementById("nl-menu-toggle")?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const links = (
    <>
      <a href="#verse-ai">Verse AI</a>
      <Link href="/features">{say("ui.features")}</Link>
      <a href="#how-it-works">{say("ui.autoScenes")}</a>
      <Link href="/pricing">{say("ui.pricing")}</Link>
      <Link href="/docs">{say("ui.docs")}</Link>
    </>
  );

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.brand} aria-label={say("ui.makechurcheazyHome")}>
          <img src="/homepage/logo.webp" alt="" width="36" height="36" />
          <span>MakeChurchEazy</span>
        </Link>
        <nav className={styles.nav} aria-label={say("ui.mainNavigation")}>{links}</nav>
        <div className={styles.headerActions}>
          <Link className={styles.login} href="/login">{say("ui.logIn")}</Link>
          <Link className={`${styles.button} ${styles.buttonPrimary} ${styles.headerDownload}`} href="/download"><Download size={16} aria-hidden="true" /> {say("ui.download")}</Link>
          <button id="nl-menu-toggle" type="button" className={styles.menuToggle} aria-label={open ? say("ui.closeNavigation") : say("ui.openNavigation")} aria-expanded={open} aria-controls="nl-mobile-menu" onClick={() => setOpen(!open)}>
            {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {open && <nav id="nl-mobile-menu" className={styles.mobileNav} aria-label={say("ui.mobileNavigation")} onClick={() => setOpen(false)}>{links}<Link href="/login">{say("ui.logIn")}</Link></nav>}
    </header>
  );
}

const features = (say: Translate): { icon: LucideIcon; title: string; text: string; featured?: boolean; link?: { href: string; text: string } }[] => [
  {
    icon: Mic,
    title: "Verse AI",
    text: say("ui.listensToTheSermonHearsABible"),
    featured: true,
    link: { href: "/features/voice-bible", text: say("ui.seeVerseAiInAction") },
  },
  {
    icon: BookOpen,
    title: "Bible",
    text: say("ui.over1000BibleVersionsIn250"),
  },
  {
    icon: Music2,
    title: say("ui.worship"),
    text: say("ui.keepEverySongInOneLibraryAnd2"),
  },
  {
    icon: Film,
    title: say("ui.media"),
    text: say("ui.putPicturesVideosAndSlidesOnYour"),
  },
  {
    icon: Timer,
    title: say("ui.countdowns"),
    text: say("ui.countDownToTheStartOfService"),
  },
  {
    icon: Cast,
    title: say("ui.broadcastAndMultistream"),
    text: say("ui.fromObsGoLiveOnYoutubeFacebook"),
  },
];

const steps = (say: Translate) => [
  { title: say("ui.chooseWhatToShow"), text: say("ui.pickABibleVerseASongA") },
  { title: say("ui.makechurcheazyBuildsTheSceneForYou"), text: say("ui.itCreatesTheSceneAndTheSource") },
  { title: say("ui.everythingStaysInSync"), text: say("ui.changeSomethingInMakechurcheazyAndObsUpdates") },
];

type FaqItem = { q: string; a: string; link?: { href: string; text: string } };
const fromFaq = (say: Translate, q: string, override?: Partial<FaqItem>): FaqItem | null => {
  const index = homepageFaq.findIndex((item) => item.q === q);
  const base = localizeQuestions(say, "faq", homepageFaq)[index];
  return base ? { q: base.q, a: base.a, ...override } : null;
};
const faq = (say: Translate): FaqItem[] => [
  fromFaq(say, "Can our volunteers use it?"),
  {
    q: say("ui.doesItWorkWithVmix"),
    a: say("ui.yesMakechurcheazyWorksWithVmixAsWell"),
  },
  fromFaq(say, "Do I need to create OBS scenes and sources myself?", {
    a: say("ui.onPaidPlansMakechurcheazyCreatesAndManages"),
  }),
  fromFaq(say, "Can I import my songs from EasyWorship or ProPresenter?"),
  fromFaq(say, "Can I show Bible verses on a projector or TV without OBS?"),
  fromFaq(say, "Can MakeChurchEazy find Bible verses while the pastor is speaking?"),
  fromFaq(say, "Do all features require an internet connection?"),
  {
    q: say("ui.whatDoINeedToRunIt"),
    a: say("ui.makechurcheazyRunsOnMacAndWindowsThe"),
    link: { href: "/download", text: say("ui.seeTheSystemRequirements") },
  },
].filter((item): item is FaqItem => Boolean(item));

/** Finds the visitor's country first, so prices never flash in the wrong currency. */
function Plans() {
  const [country, setCountry] = useState<string | null | undefined>(undefined); // undefined = still detecting
  useEffect(() => {
    let cancelled = false;
    const giveUp = setTimeout(() => { if (!cancelled) setCountry((c) => (c === undefined ? null : c)); }, 2500);
    fetch("/api/pricing/country", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (!cancelled) setCountry((data?.countryCode || "").toUpperCase() || null); })
      .catch(() => { if (!cancelled) setCountry(null); });
    return () => { cancelled = true; clearTimeout(giveUp); };
  }, []);
  return <PlansBody key={String(country)} initialCountryCode={country ?? null} detecting={country === undefined} />;
}

function PlansBody({ initialCountryCode, detecting }: { initialCountryCode: string | null; detecting: boolean }) {
  const say = useTranslations();
  const { pricing, formatPrice, plans } = usePricingData(initialCountryCode);
  const shown = plans;
  return (
    <section className={styles.plansSection} id="plans" aria-labelledby="plans-heading">
      <div className={styles.container}>
        <h2 id="plans-heading" className={styles.h2}>{say("ui.startFreeAddMoreWhenYourTeam")}</h2>
        <div className={styles.plans}>
          {shown.map((plan) => {
            const index = plans.findIndex((p) => p.id === plan.id);
            const featured = plan.id === "growth";
            const isFree = plan.id === "free";
            const inherits = "inherits" in plan ? plan.inherits : undefined;
            return (
              <article key={plan.id} className={`${styles.plan} ${featured ? styles.planFeatured : ""}`}>
                <div className={styles.planHead}>
                  <h3>{plan.name}</h3>
                  {featured && <span className={styles.badge}>{say("ui.forGrowingTeams")}</span>}
                </div>
                <p className={styles.price} aria-live="polite" aria-busy={detecting}>
                  {detecting ? (
                    <span className={styles.priceWait}>{say("ui.checkingPricesForYourCountry")}</span>
                  ) : (
                    <>
                      <strong>{formatPrice(index)}</strong>
                      <span> {say("ui.month4", { currency: pricing.currency })}</span>
                    </>
                  )}
                </p>
                <p className={styles.planAudience}>{plan.audience}</p>
                <Link href={isFree ? "/download" : plan.href} className={`${styles.button} ${featured ? styles.buttonPrimary : styles.buttonOutline}`}>
                  {isFree ? say("ui.downloadFree") : plan.cta} <ArrowRight size={16} aria-hidden="true" />
                </Link>
                {inherits && <p className={styles.inherits}>{inherits}</p>}
                <ul className={styles.highlights}>
                  {plan.highlights.slice(0, 4).map((h) => (
                    <li key={h}><Check size={16} aria-hidden="true" /><span>{h}</span></li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
        <ul className={styles.planNotes}>
          <li><Check size={18} aria-hidden="true" /><span>{say("ui.lowerThirdsAreLimitedOnFreeAnd")}</span></li>
          <li><Check size={18} aria-hidden="true" /><span>{say("ui.easyworshipAndPropresenterImportIsFreeOn")}</span></li>
          <li><Check size={18} aria-hidden="true" /><span>{say("ui.theMobileControlAppComesWithGrowth")}</span></li>
        </ul>
        <p className={styles.planLinks}>
          <Link href="/pricing" className={styles.textLink}>{say("ui.compareEveryFeature")} <ArrowRight size={16} aria-hidden="true" /></Link>
        </p>
        <p className={styles.priceNote}>{say("ui.pricesAreShownForYourCountry")}</p>
      </div>
    </section>
  );
}

export default function NewLanding() {
  const say = useTranslations();
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoLoaded, setDemoLoaded] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!demoOpen) return;
    const dialog = dialogRef.current;
    const previous = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => { dialog?.close(); document.body.style.overflow = previous; };
  }, [demoOpen]);

  return (
    <div className={styles.page}>
      <a className={styles.skip} href="#main">{say("ui.skipToContent")}</a>
      <Header />

      <main id="main">
        <section className={styles.hero} aria-labelledby="hero-heading">
          <div className={`${styles.container} ${styles.heroGrid}`}>
            <div className={styles.heroCopy}>
              <h1 id="hero-heading">{say("ui.bibleLyricsAndLowerThirdsOnYour2")}</h1>
              <p className={styles.lead}>
                {say("ui.churchPresentationSoftwareThatWorksWithThe")}
              </p>
              <div className={styles.actions}>
                <DownloadButton />
                <button type="button" className={`${styles.button} ${styles.buttonOutline}`} onClick={() => { setDemoLoaded(false); setDemoOpen(true); }}>
                  <Play size={16} fill="currentColor" aria-hidden="true" /> {say("ui.watchDemo")}
                </button>
              </div>
              <ul className={styles.reassure}>
                <li>{say("ui.freePlanAvailable")}</li>
                <li>{say("ui.worksWithObsStudioAndVmix")}</li>
                <li>{say("ui.macAndWindows")}</li>
                <li>{say("ui.localBibleAndLyricsWorkOfflineAfter")}</li>
              </ul>
            </div>
            <HeroVideo />
          </div>
        </section>

        <section className={styles.dark} id="verse-ai" aria-labelledby="verse-ai-heading">
          <div className={`${styles.container} ${styles.verseGrid}`}>
            <div className={styles.verseCopy}>
              <h2 id="verse-ai-heading" className={styles.h2}>{say("ui.verseAiFindsTheVerseWhileThe")}</h2>
              <p>
                {say("ui.itListensToTheSermonAndHears")}
              </p>
              <p className={styles.fine}>{say("ui.verseAiNeedsAnInternetConnectionAnd")}</p>
              <Link href="/features/voice-bible" className={`${styles.button} ${styles.buttonLight}`}>{say("ui.seeVerseAiInAction")} <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <figure className={styles.example}>
              <div className={styles.heard}>
                <p className={styles.exampleLabel}>{say("ui.heardInTheSermon")}</p>
                <p className={styles.heardText}>{say("ui.andIfYouTurnWithMeTo")}</p>
              </div>
              <div className={styles.suggested}>
                <p className={styles.exampleLabel}>{say("ui.suggestedVerse")}</p>
                <p className={styles.suggestedRef}>{say("ui.hebrews27Kjv")}</p>
                <p className={styles.suggestedText}>{say("ui.thouMadestHimALittleLowerThan")}</p>
              </div>
              <figcaption>{say("ui.anExampleOfWhatVerseAiSuggests")}</figcaption>
            </figure>
          </div>
        </section>

        <section className={styles.section} id="overview" aria-labelledby="outputs-heading">
          <div className={styles.container}>
            <h2 id="outputs-heading" className={styles.h2}>{say("ui.everythingYouNeedAllInsideObs")}</h2>
            <p className={styles.sectionLead}>{say("ui.makechurcheazyDocksRightIntoObsStudioSo")}</p>
            <ul className={styles.cards}>
              {features(say).map(({ icon: Icon, title, text, featured, link }) => (
                <li key={title} className={`${styles.card} ${featured ? styles.cardFeatured : ""}`}>
                  <div className={styles.cardHead}>
                    <span className={styles.cardIcon}><Icon size={22} aria-hidden="true" /></span>
                    <h3>{title}</h3>
                  </div>
                  <p>{text}</p>
                  {link && <Link href={link.href} className={styles.textLink}>{link.text} <ArrowRight size={16} aria-hidden="true" /></Link>}
                </li>
              ))}
            </ul>
            <div className={styles.studio} id="studio-mode">
              <h3>{say("ui.noObsOrVmixUseMakechurcheazyStudio")}</h3>
              <p>{say("ui.makechurcheazySOwnStudioModeSendsThe")}</p>
              <Link href="/features" className={styles.textLink}>{say("ui.seeAllFeatures")} <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.tint}`} id="how-it-works" aria-labelledby="how-heading">
          <div className={`${styles.container} ${styles.howGrid}`}>
            <div>
              <h2 id="how-heading" className={styles.h2}>{say("ui.neverBuildASceneOrAddA")}</h2>
              <p className={styles.sectionLead}>{say("ui.makechurcheazyCreatesAndUpdatesYourObsScenes")}</p>
              <ol className={styles.steps}>
                {steps(say).map((s, i) => (
                  <li key={s.title}>
                    <span className={styles.stepNum} aria-hidden="true">{i + 1}</span>
                    <div><h3>{s.title}</h3><p>{s.text}</p></div>
                  </li>
                ))}
              </ol>
              <p className={styles.planNote}>{say.rich("ui.automaticScenesAndSourcesComeWithBasic", { c1: (chunks) => <Link href="/pricing">{chunks}</Link> })}</p>
            </div>
            <img className={styles.obsShot} src="/homepage/obs.webp" alt={say("ui.obsStudioWithTheMakechurcheazyPanelBuilt")} width="1269" height="768" loading="lazy" />
          </div>
        </section>

        <Plans />

        <section className={styles.section} id="faq" aria-labelledby="faq-heading">
          <div className={`${styles.container} ${styles.faqGrid}`}>
            <div>
              <h2 id="faq-heading" className={styles.h2}>{say("ui.beforeYouDownload")}</h2>
              <Link href="/support" className={styles.textLink}>{say("ui.visitSupport")} <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <div className={styles.faqList}>
              {faq(say).map((item) => (
                <details key={item.q}>
                  <summary>{item.q}<ChevronDown size={20} aria-hidden="true" /></summary>
                  <p>{item.a}{item.link && <> <Link href={item.link.href}>{item.link.text}</Link>.</>}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.final} aria-labelledby="final-heading">
          <div className={styles.container}>
            <h2 id="final-heading">{say("ui.forThePeopleBehindTheService3")}</h2>
            <p>{say("ui.volunteersAndMediaTeamsCarrySundayMakechurcheazy")}</p>
            <DownloadButton className={styles.buttonOnDark} />
            <p className={styles.finalNote}>{say("ui.freePlanAvailableMacAndWindows")}</p>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.container} ${styles.footerInner}`}>
          <Link href="/" className={styles.brand} aria-label={say("ui.makechurcheazyHome")}>
            <img src="/homepage/logo-light.webp" alt="" width="32" height="32" />
            <span>MakeChurchEazy</span>
          </Link>
          <nav aria-label={say("ui.footerNavigation")}>
            <Link href="/features">{say("ui.features")}</Link>
            <Link href="/pricing">{say("ui.pricing")}</Link>
            <Link href="/download">{say("ui.download")}</Link>
            <Link href="/docs">{say("ui.docs")}</Link>
            <Link href="/blog">{say("ui.blog")}</Link>
            <Link href="/tutorials">{say("ui.tutorials")}</Link>
            <Link href="/support">{say("ui.support")}</Link>
            <Link href="/about">{say("ui.about2")}</Link>
            <Link href="/contact">{say("ui.contact")}</Link>
          </nav>
          <p>{say("ui.makechurcheazy2", { value: new Date().getFullYear() })}</p>
        </div>
      </footer>

      {demoOpen && (
        <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="demo-title" onCancel={() => setDemoOpen(false)} onClose={() => setDemoOpen(false)} onClick={(e) => { if (e.target === e.currentTarget) setDemoOpen(false); }}>
          <div className={styles.dialogHeader}>
            <h2 id="demo-title">{say("ui.makechurcheazyInAction")}</h2>
            <button type="button" aria-label={say("ui.closeDemo")} onClick={() => setDemoOpen(false)} autoFocus><X size={22} aria-hidden="true" /></button>
          </div>
          <div className={styles.dialogVideo}>
            {!demoLoaded && <p className={styles.dialogLoading}>{say("ui.loadingTheWalkthrough")}</p>}
            <iframe src={`https://www.youtube-nocookie.com/embed/${DEMO_ID}?autoplay=1&playsinline=1&rel=0`} title={say("ui.makechurcheazyProductDemo")} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen onLoad={() => setDemoLoaded(true)} />
          </div>
          <p className={styles.dialogFoot}>{say.rich("ui.troublePlayingOpenTheDemoOnYoutube", { c1: (chunks) => <a href={`https://www.youtube.com/watch?v=${DEMO_ID}`} target="_blank" rel="noreferrer">{chunks}</a> })}</p>
        </dialog>
      )}
    </div>
  );
}
