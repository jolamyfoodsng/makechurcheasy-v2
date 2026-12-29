import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown, Download } from "lucide-react";
import { socialPreview } from "@/lib/social-preview";
import { MarketingFooter, MarketingHeader } from "../marketing-shell";
import shared from "../homepage.module.css";
import styles from "./page.module.css";

// Every EasyWorship fact below comes from their own site. Re-check them and update this date together.
const CHECKED = "29 December 2026";

const title = "EasyWorship Alternative for Church Media Teams | MakeChurchEazy";
const description = "An EasyWorship alternative with a free plan, OBS and vMix support and speech-to-scripture. Compare them and see how to bring your songs across.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/easyworship-alternative" },
  openGraph: { title, description, url: "/easyworship-alternative", images: [socialPreview] },
};

const rows: [string, string, string][] = [
  ["Free plan", "Yes. $0, with limits", "No free plan. 30-day trial, then a watermarked demo"],
  ["Paid price, starting", "$7 a month (₦2,700 in Nigeria)", "$17.50 a month, billed yearly, at the smallest attendance size"],
  ["What price depends on", "Plan and country", "Plan and average weekly attendance"],
  ["Computers", "Windows 10 or 11, and Mac", "Windows 10 or 11, and macOS 14 or later"],
  ["OBS and vMix", "Controls both. Paid plans create OBS scenes and sources for you", "Sends to both, including over NDI"],
  ["Speech-to-scripture", "30-minute trial on Free; 4 or 10 hours a month on paid plans", "Not listed on the pages we checked"],
  ["Phone remote", "Growth plan", "Free app for iPhone and Android"],
  ["Bible versions", "5 on Free; all versions on paid plans", "100+; some are paid add-ons"],
];

const steps = [
  { title: "Install MakeChurchEazy", copy: "Download it on your EasyWorship computer if you can. It looks for your EasyWorship library for you, and EasyWorship can stay open." },
  { title: "Open Songs and choose Import from EasyWorship", copy: "Pick your library. On a different computer, choose a copied folder that holds Songs.db and SongWords.db." },
  { title: "Decide about media and themes", copy: "Tick the option to bring pictures, videos and themes as well as songs. Anything already in your library is skipped." },
  { title: "Check before Sunday", copy: "Open a few songs, look at verses and choruses, and put one on screen. Keep EasyWorship installed until your team is comfortable." },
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
  return (
    <div className={shared.home}>
      <a className={shared.skipLink} href="#main">Skip to content</a>
      <MarketingHeader />
      <main id="main">
        <section className={shared.detailHero}>
          <div className={shared.detailIntro}>
            <h1>{"An EasyWorship alternative for\nvolunteer media teams"}</h1>
            <p>Run Bible verses, worship lyrics and media for your service, with OBS, vMix or a projector. Start free and bring your EasyWorship songs with you.</p>
            <Link href="/download" className={shared.button}><Download size={18} aria-hidden="true" /> Download for Windows or Mac</Link>
            <a href="#switch" className={shared.textLink}>How to move your songs <ArrowRight size={17} aria-hidden="true" /></a>
          </div>
          <div className={shared.detailVisual}>
            <img src="/homepage/worship.webp" width="1024" height="640" alt="MakeChurchEazy worship lyrics inside OBS, showing a song's slides beside preview and program screens" />
            <p>Worship lyrics in MakeChurchEazy, inside OBS</p>
          </div>
        </section>

        <section className={styles.block} id="compare">
          <h2>MakeChurchEazy and EasyWorship, side by side</h2>
          <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Comparison table">
            <table className={styles.table}>
              <thead><tr><th scope="col"><span className={styles.srOnly}>Feature</span></th><th scope="col">MakeChurchEazy</th><th scope="col">EasyWorship</th></tr></thead>
              <tbody>{rows.map(([label, ours, theirs]) => <tr key={label}><th scope="row">{label}</th><td data-name="MakeChurchEazy">{ours}</td><td data-name="EasyWorship">{theirs}</td></tr>)}</tbody>
            </table>
          </div>
          <p className={styles.note}>EasyWorship details are from its <a href="https://easyworship.com/pricing">pricing</a>, <a href="https://easyworship.com/software/streaming">features</a> and <a href="https://help.easyworship.com/Systemrequirements.html">system requirements</a> pages, checked {CHECKED}. They can change. Our prices are on the <Link href="/pricing">pricing page</Link>.</p>
        </section>

        <section className={styles.block}>
          <h2>Which one should you choose?</h2>
          <div className={styles.choice}>
            <div>
              <h3>Choose MakeChurchEazy if</h3>
              <ul><li>You want to start without paying.</li><li>You run your service from OBS or vMix and want one place to control it.</li><li>You want Bible verses suggested as the preacher speaks.</li><li>You want pricing in your local currency.</li></ul>
            </div>
            <div>
              <h3>Stay with EasyWorship if</h3>
              <ul><li>Your setup depends on NDI or alpha key output to video hardware.</li><li>Your team relies on its free phone remote.</li><li>You use its included media library.</li><li>Your current setup works and nobody wants to relearn it.</li></ul>
            </div>
          </div>
        </section>

        <section className={shared.detailGuide} id="switch">
          <div className={shared.guideHeading}>
            <h2>Move your songs from EasyWorship</h2>
            <p>Importing is free on every plan. Your plan&apos;s limits still apply to what comes in.</p>
          </div>
          <div className={shared.guideSteps}>{steps.map((step, i) => <article key={step.title}><span>{i + 1}</span><div><h3>{step.title}</h3><p>{step.copy}</p></div></article>)}</div>
        </section>

        <section className={styles.block}>
          <h2>Your media comes too</h2>
          <p className={styles.lead}>Pictures and videos are copied into your Media library, so they keep working if you remove EasyWorship later.</p>
          <img className={styles.shot} src="/homepage/media.webp" width="1024" height="640" loading="lazy" alt="MakeChurchEazy media library inside OBS with an image shown on the program screen" />
        </section>

        <section className={`${shared.section} ${shared.faqSection} ${shared.detailFaq}`}>
          <div><h2>Questions before you switch</h2><Link href="/docs" className={shared.textLink}>Read the docs <ArrowRight size={17} aria-hidden="true" /></Link></div>
          <div className={shared.faqList}>{faqs.map(item => <details key={item.q}><summary>{item.q}<ChevronDown size={20} aria-hidden="true" /></summary><p>{item.a}</p></details>)}</div>
        </section>

        <section className={shared.detailCta}>
          <div><h2>Try it before Sunday.</h2></div>
          <Link href="/download" className={shared.lightButton}><Download size={18} aria-hidden="true" /> Download MakeChurchEazy</Link>
        </section>
        <p className={styles.disclaimer}>EasyWorship is a trademark of its owner. MakeChurchEazy is not affiliated with or endorsed by EasyWorship.</p>
      </main>
      <MarketingFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, "\\u003c") }} />
    </div>
  );
}
