import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, MousePointerClick, RefreshCw, Wand2 } from "lucide-react";
import home from "./homepage.module.css";
import styles from "./no-setup-section.module.css";

const steps = (say: Translate): { icon: LucideIcon; title: string; text: string }[] => [
  { icon: MousePointerClick, title: say("ui.chooseWhatToShow"), text: say("ui.selectABibleVerseWorshipLyricMedia") },
  { icon: Wand2, title: say("ui.weSetItUpInObs"), text: say("ui.makechurcheazyCreatesTheMatchingSceneAndSource") },
  { icon: RefreshCw, title: say("ui.yourDisplayStaysInSync"), text: say("ui.changeTheContentInMakechurcheazyAndObs") },
];

export default function NoSetupSection() {
  const say = useTranslations();
  return (
    <section className={styles.section} id="how-it-works" aria-labelledby="setup-heading">
      <div className={styles.panel}>
        <div className={styles.copy}>
          <p className={home.eyebrow}>{say("ui.theMakechurcheazyAdvantage")}</p>
          <h2 id="setup-heading" className={styles.title}>{say.rich("ui.churchPresentationInObsWithoutBuildingScenes", { br: () => <br />, c1: (chunks) => <span>{chunks}</span> })}</h2>
          <p className={styles.text}>{say("ui.chooseABibleVerseWorshipLyricMedia")}</p>
          <p className={styles.compare}>{say.rich("ui.comparingEasyworshipPropresenterOrProclaimMakechurcheazyBrings", { c1: (chunks) => <strong>{chunks}</strong> })}</p>
          <p className={styles.note}>
            {say("ui.includedWithPaidPlans")}
            <Link href="/pricing">{say("ui.comparePlans")} <ArrowRight size={15} aria-hidden="true" /></Link>
          </p>
        </div>
        <ol className={styles.steps}>
          {steps(say).map(({ icon: Icon, title, text }, i) => (
            <li key={title}>
              <span className={styles.icon}><Icon size={20} aria-hidden="true" /></span>
              <div>
                <span className={styles.num}>{say("ui.step", { value: i + 1 })}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
