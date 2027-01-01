import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import Link from "next/link";
import { ArrowRight, BookOpen, Image as ImageIcon, Monitor, Music2, Projector, Tv } from "lucide-react";
import styles from "./homepage.module.css";

/**
 * Put a real Studio mode screenshot in /public/homepage (e.g. "/homepage/studio-mode.webp") and set
 * its path here. Until then the section shows a simple illustration of the operator screen and the
 * projector.
 */
const STUDIO_SCREENSHOT = "";

const points = (say: Translate) => [
  { icon: BookOpen, text: say("ui.scriptureFrom1000BibleVersionsIn") },
  { icon: Music2, text: say("ui.worshipLyricsFromYourSongLibrary") },
  { icon: ImageIcon, text: say("ui.picturesVideosAndSlidesFromYourMedia") },
  { icon: Monitor, text: say("ui.straightToAProjectorTvOrSecond") },
];

function Illustration() {
  const say = useTranslations();
  return (
    <div className={styles.studioArt} role="img" aria-label={say("ui.illustrationTheOperatorSScreenSendsA")}>
      <div className={styles.studioArtOperator}>
        <div className={styles.studioArtBar}><i /><i /><i /><span>{say("ui.studioMode")}</span></div>
        <div className={styles.studioArtBody}>
          <div className={styles.studioArtList}><span className={styles.isOn}>{say("ui.john316")}</span><span>{say("ui.john317")}</span><span>{say("ui.amazingGraceV1")}</span><span>{say("ui.welcomeMp4")}</span></div>
          <div className={styles.studioArtPreview}><b>{say("ui.forGodSoLovedTheWorld2")}</b><small>{say("ui.john316")}</small></div>
        </div>
      </div>
      <div className={styles.studioArtLink} aria-hidden="true"><ArrowRight size={22} /></div>
      <div className={styles.studioArtScreen}>
        <div className={styles.studioArtScreenInner}><b>{say("ui.forGodSoLovedTheWorldThat")}</b><small>{say("ui.john316")}</small></div>
        <span className={styles.studioArtLabel}><Projector size={14} /> {say("ui.projector")}</span>
      </div>
    </div>
  );
}

export default function StudioModeSection() {
  const say = useTranslations();
  return (
    <section className={`${styles.section} ${styles.studioSection}`} id="studio-mode" aria-labelledby="studio-heading">
      <div className={styles.studioCopy}>
        <p className={styles.eyebrow}><Tv size={15} /> {say("ui.studioModeNoObsRequired")}</p>
        <h2 id="studio-heading">{say.rich("ui.noObsProjectStraightToYourScreens", { br: () => <br />, c1: (chunks) => <span>{chunks}</span> })}</h2>
        <p>{say("ui.notEveryChurchStreamsStudioModeSends")}</p>
        <ul className={styles.studioPoints}>
          {points(say).map(({ icon: Icon, text }) => <li key={text}><Icon size={18} aria-hidden="true" /><span>{text}</span></li>)}
        </ul>
        <p className={styles.studioNote}>{say("ui.openStudioModeFromTheDashboardFeature")} <a href="#plans">{say("ui.findYourFit")} <ArrowRight size={13} /></a></p>
        <Link href="/download" className={styles.textLink}>{say("ui.downloadAndOpenStudioMode")} <ArrowRight size={17} /></Link>
      </div>
      <div className={styles.studioVisual}>
        {STUDIO_SCREENSHOT
          ? <img src={STUDIO_SCREENSHOT} alt={say("ui.makechurcheazyStudioModeSendingABibleVerse")} width={1280} height={800} loading="lazy" />
          : <Illustration />}
      </div>
    </section>
  );
}
