import { useTranslations } from "next-intl";
import { BookOpen, Check, Mic, Timer } from "lucide-react";
import type { PresentationFeature } from "./feature-content";
import styles from "./homepage.module.css";

export default function FeatureVisual({ feature, priority = false }: { feature: PresentationFeature; priority?: boolean }) {
  const say = useTranslations();
  const dimensions: Record<string, [number, number]> = { bible: [1024, 640], worship: [1024, 640], "lower-thirds": [1280, 720], media: [1024, 640], countdowns: [1024, 640], multiview: [1024, 640] };
  const [width, height] = dimensions[feature.id] || [1280, 720];
  if (feature.image) return <img src={`/homepage/${feature.image}.webp`} alt={feature.alt} width={width} height={height} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} />;
  if (feature.id === "voice-bible") return <div className={styles.voiceArtwork} role="img" aria-label={feature.alt}>
    <div className={styles.voiceTop}><Mic size={20} /><span>{say("ui.speechScripture")}</span><span className={styles.exampleLabel}>{say("ui.example")}</span></div>
    <div className={styles.voiceWave} aria-hidden="true">{Array.from({ length: 39 }, (_, i) => <i key={i} style={{ height: `${12 + ((i * 17 + i * i * 7) % 53)}px` }} />)}</div>
    <div className={styles.spokenWords}>{say.rich("ui.johnChapterThreeVerseSixteen", { br: () => <br /> })}</div>
    <div className={styles.scriptureSuggestion}><div><BookOpen size={19} /><strong>{say("ui.john316")}</strong><span>KJV</span></div><p>{say("ui.forGodSoLovedTheWorldThat")}</p><span className={styles.readyLabel}><Check size={14} /> {say("ui.readyToReviewAndPresent")}</span></div>
  </div>;
  return <div className={styles.countdownExample} role="img" aria-label={feature.alt}>
    <Timer size={28} /><span>{say("ui.preServiceCountdown")}</span><strong>15:00</strong><p>{say("ui.aClearStartAReadyTeam")}</p>
    <div><span>{say.rich("ui.worshipSet0500", { c1: (chunks) => <b>{chunks}</b> })}</span><span>{say.rich("ui.sermonStart1000", { c1: (chunks) => <b>{chunks}</b> })}</span></div>
    <small>{say("ui.welcomeWeReGladYouReHere")}</small>
  </div>;
}
