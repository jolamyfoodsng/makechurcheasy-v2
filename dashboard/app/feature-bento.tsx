import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import type { LucideIcon } from "lucide-react";
import { BookOpen, Cast, Megaphone, MonitorPlay, Music2, Sparkles, Type } from "lucide-react";
import styles from "./feature-bento.module.css";

const features = (say: Translate): { icon: LucideIcon; title: string; text: string; points: string[] }[] => [
  {
    icon: BookOpen,
    title: say("ui.bibleVersesInObs"),
    text: say("ui.searchByReferenceOrByAnyWords"),
    points: [say("ui.fullScreenOrLowerThird"), say("ui.compareTranslationsSideBySide")],
  },
  {
    icon: Music2,
    title: say("ui.worshipLyricsInsideObs"),
    text: say("ui.keepEverySongInOneLibraryAnd"),
    points: [say("ui.importFromEasyworshipOrPropresenter"), say("ui.noRetypingYourSongs")],
  },
  {
    icon: MonitorPlay,
    title: say("ui.studioMode2"),
    text: say("ui.sendScriptureLyricsAndMediaStraightTo"),
    points: [say("ui.churchScreensAndLivestreamFromOneApp"), say("ui.worksOnASecondScreen")],
  },
  {
    icon: Cast,
    title: "Multi-Stream",
    text: say("ui.goLiveEverywhereAtOnceOneClick"),
    points: [say("ui.youtubeFacebookAndTiktok"), say("ui.anyCustomRtmpDestination")],
  },
  {
    icon: Type,
    title: say("ui.lowerThirds"),
    text: say("ui.showSpeakerNamesSermonTitlesAndScripture"),
    points: [say("ui.themeStudioAndDesignStudio"), say("ui.readyMadeChurchTemplates")],
  },
  {
    icon: Megaphone,
    title: say("ui.tickersAndCountdowns"),
    text: say("ui.runAnnouncementsAlongTheBottomOfThe"),
    points: [say("ui.prayerSocialAndGivingBars"), say("ui.countdownAndServiceRundown")],
  },
];

export default function FeatureBento() {
  const say = useTranslations();
  return (
    <section id="overview" className={styles.bento} aria-labelledby="bento-heading">
      <div className={styles.inner}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>{say("ui.oneAppForTheWholeService")}</p>
          <h2 id="bento-heading" className={styles.title}>{say.rich("ui.everythingYourChurchTeamNeedsWithoutThe", { br: () => <br />, c1: (chunks) => <span>{chunks}</span> })}</h2>
          <p className={styles.subtitle}>{say("ui.fromBibleSearchToSundayServiceAnd")}</p>
        </header>
        <ul className={styles.grid}>
          {features(say).map(({ icon: Icon, title, text, points }) => (
            <li key={title} className={styles.card}>
              <span className={styles.icon}><Icon size={22} aria-hidden="true" /></span>
              <h3>{title}</h3>
              <p>{text}</p>
              <ul className={styles.points}>
                {points.map(point => <li key={point}>{point}</li>)}
              </ul>
            </li>
          ))}
        </ul>
        <p className={styles.note}>
          <Sparkles size={16} aria-hidden="true" />
          <span>{say("ui.noScenesOrSourcesToCreateMakechurcheazy")}</span>
        </p>
      </div>
    </section>
  );
}
