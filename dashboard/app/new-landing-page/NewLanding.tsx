"use client";

import type { LucideIcon } from "lucide-react";
import { ArrowRight, BookOpen, Cast, Check, ChevronDown, Download, Film, Menu, Mic, Music2, Pause, Play, Timer, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { homepageFaq } from "../homepage-faq";
import { usePricingData } from "../pricing/pricing-data";
import styles from "./new-landing.module.css";

const DEMO_ID = "NmneQhxY2jQ";

/** One download label, detected once, used by every download button on the page. */
function useDownloadLabel() {
  const [label, setLabel] = useState("Download free");
  useEffect(() => {
    const ua = navigator.userAgent;
    if (/Windows/i.test(ua)) setLabel("Download for Windows");
    else if (/Macintosh|Mac OS/i.test(ua)) setLabel("Download for macOS");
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
      <video ref={ref} autoPlay muted loop playsInline preload="metadata" poster="/homepage/new-landing/hero-poster.jpg" aria-label="MakeChurchEazy sending Bible verses to the stream in OBS">
        <source src="/homepage/new-landing/hero-loop.mp4" type="video/mp4" />
        <source src="/homepage/new-landing/hero-loop.webm" type="video/webm" />
      </video>
      <button type="button" className={styles.videoToggle} onClick={toggle} aria-pressed={!playing}>
        {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        {playing ? "Pause video" : "Play video"}
      </button>
    </div>
  );
}

function Header() {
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
      <Link href="/features">Features</Link>
      <a href="#how-it-works">Auto scenes</a>
      <Link href="/pricing">Pricing</Link>
      <Link href="/docs">Docs</Link>
    </>
  );

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.brand} aria-label="MakeChurchEazy home">
          <img src="/homepage/logo.webp" alt="" width="36" height="36" />
          <span>MakeChurchEazy</span>
        </Link>
        <nav className={styles.nav} aria-label="Main navigation">{links}</nav>
        <div className={styles.headerActions}>
          <Link className={styles.login} href="/login">Log in</Link>
          <Link className={`${styles.button} ${styles.buttonPrimary} ${styles.headerDownload}`} href="/download"><Download size={16} aria-hidden="true" /> Download</Link>
          <button id="nl-menu-toggle" type="button" className={styles.menuToggle} aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} aria-controls="nl-mobile-menu" onClick={() => setOpen(!open)}>
            {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {open && <nav id="nl-mobile-menu" className={styles.mobileNav} aria-label="Mobile navigation" onClick={() => setOpen(false)}>{links}<Link href="/login">Log in</Link></nav>}
    </header>
  );
}

const features: { icon: LucideIcon; title: string; text: string; featured?: boolean; link?: { href: string; text: string } }[] = [
  {
    icon: Mic,
    title: "Verse AI",
    text: "Listens to the sermon, hears a Bible reference and suggests the verse. Your operator sends it to OBS in one click.",
    featured: true,
    link: { href: "/features/voice-bible", text: "See Verse AI in action" },
  },
  {
    icon: BookOpen,
    title: "Bible",
    text: "Over 1,000 Bible versions in 250+ languages, including NIV, NKJV, NLT, MSG and TPT. Compare translations and send verses to OBS full screen or as a lower third. Free includes 5 versions, paid plans unlock them all.",
  },
  {
    icon: Music2,
    title: "Worship",
    text: "Keep every song in one library and follow the worship team line by line from your OBS workspace. Import from EasyWorship or ProPresenter.",
  },
  {
    icon: Film,
    title: "Media",
    text: "Put pictures, videos and slides on your livestream from the same OBS workspace, or on your room screen.",
  },
  {
    icon: Timer,
    title: "Countdowns",
    text: "Count down to the start of service, show a clock and run announcements along the bottom of the stream.",
  },
  {
    icon: Cast,
    title: "Broadcast and multistream",
    text: "From OBS, go live on YouTube, Facebook and TikTok at the same time, or to any custom streaming address, with no extra plugin. Multistream hours depend on your plan.",
  },
];

const steps = [
  { title: "Choose what to show", text: "Pick a Bible verse, a song, a picture, a countdown or a speaker name." },
  { title: "MakeChurchEazy builds the scene for you", text: "It creates the scene and the source in OBS. You never add them by hand." },
  { title: "Everything stays in sync", text: "Change something in MakeChurchEazy and OBS updates straight away." },
];

type FaqItem = { q: string; a: string; link?: { href: string; text: string } };
const fromFaq = (q: string, override?: Partial<FaqItem>): FaqItem | null => {
  const base = homepageFaq.find((item) => item.q === q);
  return base ? { q: base.q, a: base.a, ...override } : null;
};
const faq: FaqItem[] = [
  fromFaq("Can our volunteers use it?"),
  {
    q: "Does it work with vMix?",
    a: "Yes. MakeChurchEazy works with vMix as well as OBS Studio, and Studio mode covers churches that use neither.",
  },
  fromFaq("Do I need to create OBS scenes and sources myself?", {
    a: "On paid plans, MakeChurchEazy creates and manages the OBS scenes and sources for you. On the Free plan you paste one presentation link into OBS once (OBS calls this a Browser Source).",
  }),
  fromFaq("Can I import my songs from EasyWorship or ProPresenter?"),
  fromFaq("Can I show Bible verses on a projector or TV without OBS?"),
  fromFaq("Can MakeChurchEazy find Bible verses while the pastor is speaking?"),
  fromFaq("Do all features require an internet connection?"),
  {
    q: "What do I need to run it?",
    a: "MakeChurchEazy runs on Mac and Windows. The download page lists the system requirements for each.",
    link: { href: "/download", text: "See the system requirements" },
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
  const { pricing, formatPrice, plans } = usePricingData(initialCountryCode);
  const shown = plans.filter((p) => p.id !== "pro");
  return (
    <section className={styles.plansSection} id="plans" aria-labelledby="plans-heading">
      <div className={styles.container}>
        <h2 id="plans-heading" className={styles.h2}>Start free. Add more when your team needs it.</h2>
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
                  {featured && <span className={styles.badge}>For growing teams</span>}
                </div>
                <p className={styles.price} aria-live="polite" aria-busy={detecting}>
                  {detecting ? (
                    <span className={styles.priceWait}>Checking prices for your country…</span>
                  ) : (
                    <>
                      <strong>{formatPrice(index)}</strong>
                      <span> {pricing.currency} / month</span>
                    </>
                  )}
                </p>
                <p className={styles.planAudience}>{plan.audience}</p>
                <Link href={isFree ? "/download" : plan.href} className={`${styles.button} ${featured ? styles.buttonPrimary : styles.buttonOutline}`}>
                  {isFree ? "Download free" : plan.cta} <ArrowRight size={16} aria-hidden="true" />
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
          <li><Check size={18} aria-hidden="true" /><span>Lower thirds are limited on Free and unlimited from Basic.</span></li>
          <li><Check size={18} aria-hidden="true" /><span>EasyWorship and ProPresenter import is free on every plan.</span></li>
          <li><Check size={18} aria-hidden="true" /><span>The mobile control app comes with Growth, so a pastor or roving volunteer can run slides from a phone.</span></li>
        </ul>
        <p className={styles.planLinks}>
          <Link href="/pricing" className={styles.textLink}>Compare every feature, including Pro for several campuses <ArrowRight size={16} aria-hidden="true" /></Link>
        </p>
        <p className={styles.priceNote}>Prices are shown for your country.</p>
      </div>
    </section>
  );
}

export default function NewLanding() {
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
      <a className={styles.skip} href="#main">Skip to content</a>
      <Header />

      <main id="main">
        <section className={styles.hero} aria-labelledby="hero-heading">
          <div className={`${styles.container} ${styles.heroGrid}`}>
            <div className={styles.heroCopy}>
              <h1 id="hero-heading">Bible, lyrics and lower thirds. On your stream and in the room.</h1>
              <p className={styles.lead}>
                Church presentation software that works with the streaming programs churches use, OBS Studio and vMix, or sends everything straight to a projector or TV. Verse AI listens to the sermon and finds each verse for you. Lower thirds are the name and verse bars across the bottom of the screen.
              </p>
              <div className={styles.actions}>
                <DownloadButton />
                <button type="button" className={`${styles.button} ${styles.buttonOutline}`} onClick={() => { setDemoLoaded(false); setDemoOpen(true); }}>
                  <Play size={16} fill="currentColor" aria-hidden="true" /> Watch demo
                </button>
              </div>
              <ul className={styles.reassure}>
                <li>Free plan available</li>
                <li>Works with OBS Studio and vMix</li>
                <li>Mac and Windows</li>
                <li>Local Bible and lyrics work offline after setup</li>
              </ul>
            </div>
            <HeroVideo />
          </div>
        </section>

        <section className={styles.dark} id="verse-ai" aria-labelledby="verse-ai-heading">
          <div className={`${styles.container} ${styles.verseGrid}`}>
            <div className={styles.verseCopy}>
              <h2 id="verse-ai-heading" className={styles.h2}>Verse AI finds the verse while the pastor is still speaking.</h2>
              <p>
                It listens to the sermon and hears a Bible reference when it is spoken. It suggests the matching verse inside MakeChurchEazy, and your operator checks it and sends it to the screen in one click.
              </p>
              <p className={styles.fine}>Verse AI needs an internet connection and AI credits from your plan.</p>
              <Link href="/features/voice-bible" className={`${styles.button} ${styles.buttonLight}`}>See Verse AI in action <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <figure className={styles.example}>
              <div className={styles.heard}>
                <p className={styles.exampleLabel}>Heard in the sermon</p>
                <p className={styles.heardText}>&ldquo;&hellip;and if you turn with me to Hebrews chapter two, verse seven&hellip;&rdquo;</p>
              </div>
              <div className={styles.suggested}>
                <p className={styles.exampleLabel}>Suggested verse</p>
                <p className={styles.suggestedRef}>Hebrews 2:7 (KJV)</p>
                <p className={styles.suggestedText}>Thou madest him a little lower than the angels; thou crownedst him with glory and honour, and didst set him over the works of thy hands.</p>
              </div>
              <figcaption>An example of what Verse AI suggests. Your operator checks it before it goes on the screen.</figcaption>
            </figure>
          </div>
        </section>

        <section className={styles.section} id="overview" aria-labelledby="outputs-heading">
          <div className={styles.container}>
            <h2 id="outputs-heading" className={styles.h2}>Everything you need, all inside OBS.</h2>
            <p className={styles.sectionLead}>MakeChurchEazy docks right into OBS Studio, so your team runs the whole service from one window.</p>
            <ul className={styles.cards}>
              {features.map(({ icon: Icon, title, text, featured, link }) => (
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
              <h3>No OBS or vMix? Use MakeChurchEazy Studio mode.</h3>
              <p>MakeChurchEazy&rsquo;s own Studio mode sends the same scripture, lyrics, pictures and video straight to a projector, TV or second screen in the room, from the same app and song library. Open it in the MakeChurchEazy app. Features vary by plan.</p>
              <Link href="/features" className={styles.textLink}>See all features <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.tint}`} id="how-it-works" aria-labelledby="how-heading">
          <div className={`${styles.container} ${styles.howGrid}`}>
            <div>
              <h2 id="how-heading" className={styles.h2}>Never build a scene or add a source in OBS again.</h2>
              <p className={styles.sectionLead}>MakeChurchEazy creates and updates your OBS scenes and sources for you, so there is nothing to set up before Sunday.</p>
              <ol className={styles.steps}>
                {steps.map((s, i) => (
                  <li key={s.title}>
                    <span className={styles.stepNum} aria-hidden="true">{i + 1}</span>
                    <div><h3>{s.title}</h3><p>{s.text}</p></div>
                  </li>
                ))}
              </ol>
              <p className={styles.planNote}>Automatic scenes and sources come with Basic, Growth and Pro. On the Free plan you paste one link into OBS once. <Link href="/pricing">Compare plans</Link></p>
            </div>
            <img className={styles.obsShot} src="/homepage/obs.webp" alt="OBS Studio with the MakeChurchEazy panel built into the same window and a Bible verse on the preview" width="1269" height="768" loading="lazy" />
          </div>
        </section>

        <Plans />

        <section className={styles.section} id="faq" aria-labelledby="faq-heading">
          <div className={`${styles.container} ${styles.faqGrid}`}>
            <div>
              <h2 id="faq-heading" className={styles.h2}>Before you download.</h2>
              <Link href="/support" className={styles.textLink}>Visit support <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <div className={styles.faqList}>
              {faq.map((item) => (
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
            <h2 id="final-heading">For the people behind the service.</h2>
            <p>Volunteers and media teams carry Sunday. MakeChurchEazy gives them one calm place to run the Bible, the songs, Verse AI and the stream.</p>
            <DownloadButton className={styles.buttonOnDark} />
            <p className={styles.finalNote}>Free plan available &middot; Mac and Windows</p>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.container} ${styles.footerInner}`}>
          <Link href="/" className={styles.brand} aria-label="MakeChurchEazy home">
            <img src="/homepage/logo-light.webp" alt="" width="32" height="32" />
            <span>MakeChurchEazy</span>
          </Link>
          <nav aria-label="Footer navigation">
            <Link href="/features">Features</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/download">Download</Link>
            <Link href="/docs">Docs</Link>
            <Link href="/blog">Blog</Link>
            <Link href="/tutorials">Tutorials</Link>
            <Link href="/support">Support</Link>
            <Link href="/about">About</Link>
            <Link href="/contact">Contact</Link>
          </nav>
          <p>&copy; {new Date().getFullYear()} MakeChurchEazy.</p>
        </div>
      </footer>

      {demoOpen && (
        <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="demo-title" onCancel={() => setDemoOpen(false)} onClose={() => setDemoOpen(false)} onClick={(e) => { if (e.target === e.currentTarget) setDemoOpen(false); }}>
          <div className={styles.dialogHeader}>
            <h2 id="demo-title">MakeChurchEazy in action</h2>
            <button type="button" aria-label="Close demo" onClick={() => setDemoOpen(false)} autoFocus><X size={22} aria-hidden="true" /></button>
          </div>
          <div className={styles.dialogVideo}>
            {!demoLoaded && <p className={styles.dialogLoading}>Loading the walkthrough…</p>}
            <iframe src={`https://www.youtube-nocookie.com/embed/${DEMO_ID}?autoplay=1&playsinline=1&rel=0`} title="MakeChurchEazy product demo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen onLoad={() => setDemoLoaded(true)} />
          </div>
          <p className={styles.dialogFoot}>Trouble playing? <a href={`https://www.youtube.com/watch?v=${DEMO_ID}`} target="_blank" rel="noreferrer">Open the demo on YouTube</a></p>
        </dialog>
      )}
    </div>
  );
}
