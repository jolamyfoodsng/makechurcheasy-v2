import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { socialPreview } from "@/lib/social-preview";
import { FOUNDER } from "@/lib/founder";
import { TEAM, TEAM_PATH, teamPageJsonLd } from "@/lib/team";
import { MarketingFooter, MarketingHeader } from "../marketing-shell";
import shared from "../homepage.module.css";
import styles from "./teams.module.css";
import { TeamGrid } from "./team-grid";

const title = `The ${FOUNDER.company} team`;
const description = `Meet the people behind ${FOUNDER.company}, church presentation software that works inside OBS Studio, led by ${FOUNDER.name}, ${FOUNDER.jobTitle}.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: TEAM_PATH },
  openGraph: { type: "website", images: [socialPreview], title, description, url: TEAM_PATH },
};

export default function TeamsPage() {
  return <div className={shared.home}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(teamPageJsonLd()).replace(/</g, "\\u003c") }} />
    <a className={shared.skipLink} href="#main">Skip to content</a>
    <MarketingHeader />
    <main id="main" className={styles.page}>
      <section className={styles.intro} aria-labelledby="team-heading">
        <p className={styles.eyebrow}>Our team</p>
        <h1 id="team-heading">The people behind the service</h1>
        <p className={styles.lead}>
          {FOUNDER.company} is built by a small team that cares about church media. We make the tools that help volunteers run the screens, the livestream and the music on Sunday, without needing a big media team.
        </p>
      </section>

      <section className={styles.gridSection} aria-label="Team members">
        <TeamGrid team={TEAM} />
      </section>

      <section className={styles.closing} aria-labelledby="closing-heading">
        <h2 id="closing-heading">Questions for the team?</h2>
        <p>Email <a href="mailto:support@makechurcheazy.com">support@makechurcheazy.com</a> or use the <Link href="/contact">contact page</Link>. A real person replies.</p>
        <div className={styles.actions}>
          <Link className={shared.button} href="/download"><Download size={16} aria-hidden="true" /> Download {FOUNDER.company}</Link>
          <Link className={styles.textLink} href="/about">About the founder <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </section>
    </main>
    <MarketingFooter />
  </div>;
}
