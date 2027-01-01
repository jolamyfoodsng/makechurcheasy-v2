import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, Ear, MousePointerClick, Users } from "lucide-react";
import styles from "./verse-ai-showcase.module.css";

/** Screen recording of Verse AI. The poster shows until the video loads (or if the file is missing). */
const VIDEO_MP4 = "/homepage/verse-ai.mp4";
const POSTER = "/homepage/verse-ai-poster.webp";

const points = (say: Translate): { icon: LucideIcon; text: string }[] => [
  { icon: Ear, text: say("ui.findVersesAsTheyRePreached") },
  { icon: MousePointerClick, text: say("ui.displayThemInOneClick") },
  { icon: Users, text: say("ui.keepYourTeamFocusedOnTheService") },
];

export default function VerseAiShowcase() {
  const say = useTranslations();
  return (
    <section className={styles.showcase} id="verse-ai-showcase" aria-labelledby="verse-ai-heading">
      <div className={styles.inner}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>{say("ui.verseAiForObs")}</p>
          <h2 id="verse-ai-heading" className={styles.heading}>{say.rich("ui.keepTheSermonMovingPutEachVerse", { c1: (chunks) => <span>{chunks}</span> })}</h2>
          <p className={styles.lead}>
            {say("ui.verseAiListensToTheSermonFinds")}
          </p>
          <ul className={styles.points}>
            {points(say).map(({ icon: Icon, text }) => (
              <li key={text}><span className={styles.icon}><Icon size={18} aria-hidden="true" /></span>{text}</li>
            ))}
          </ul>
          <div className={styles.alternative}>
            <h3>{say("ui.aMoreAffordableAlternativeToEasyworshipPropresenter")}</h3>
            <p>{say("ui.makechurcheazyBringsVerseAiAndAnObs")}</p>
          </div>
          <Link href="/features/voice-bible" className={styles.cta}>{say("ui.seeVerseAiInAction")} <ArrowRight size={17} aria-hidden="true" /></Link>
          <p className={styles.serviceNote}>{say("ui.verseAiRequiresAnInternetConnectionAnd")}</p>
        </div>

        <div className={styles.device}>
          <video autoPlay muted loop playsInline preload="metadata" poster={POSTER} aria-label={say("ui.verseAiHearingLetSGoTo")}>
            <source src={VIDEO_MP4} type="video/mp4" />
          </video>
        </div>
      </div>
    </section>
  );
}
