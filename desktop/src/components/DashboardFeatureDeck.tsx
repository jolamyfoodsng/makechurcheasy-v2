/**
 * DashboardFeatureDeck.tsx — the main features at the top of the dashboard.
 *
 * Verse AI is the wide card on top (what it does, with a sample detected verse beside it). Below it,
 * Broadcast Graphics is one card and Studio, Worship and Multi-Stream are a short list of
 * links. The deck sizes itself to the window so everything is visible without scrolling on a short
 * laptop screen and on a tall monitor alike; on a narrow page it is one column that scrolls with the
 * rest of the page. Styles: dashboardFeatureDeck.css (theme tokens only, see docs/DESIGN_SYSTEM.md).
 *
 * The waveform and the sample verse card are drawn with plain markup and never animate, and the
 * Broadcast Graphics picture is a still image, so the dashboard costs nothing while the app projects.
 */
import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  FileText,
  HelpCircle,
  Layers,
  Mic,
  Monitor,
  Music,
  Radio,
} from "./icons/NativeIcons";
import DeckAiUsage from "./DeckAiUsage";
import "./dashboardFeatureDeck.css";

interface DashboardFeatureDeckProps {
  onOpenVerseAi: () => void;
  onOpenTranscripts: () => void;
  onOpenStudio: () => void;
  onOpenWorship: () => void;
  onOpenGraphics: () => void;
  onOpenBroadcast: () => void;
  onHowItWorks: () => void;
}

const MIN_HEIGHT = 520;
const MAX_HEIGHT = 740;
/** Leaves room for the help strip under the deck. */
const BOTTOM_GAP = 96;
/** Deck width (px) below which the deck becomes one column. */
const STACK_WIDTH = 860;
/** At or above this height the link list also shows what each tool does. */
const ROOMY_HEIGHT = 600;

/** Bar heights (% of the waveform's height) for the two sides of the sample card. */
const WAVE_LEFT = [18, 30, 24, 46, 34, 62, 50, 78, 100, 70, 88, 56, 40, 26];
const WAVE_RIGHT = [24, 42, 66, 90, 100, 72, 54, 80, 46, 34, 22, 14];

/** Fits the deck between its top and the bottom of the scrolling page area. */
function useFitToWindow() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const deck = ref.current;
    if (!deck) return;
    const scroller = deck.closest<HTMLElement>(".app-main");
    const fit = () => {
      const width = deck.clientWidth;
      deck.dataset.layout = width < STACK_WIDTH ? "stack" : "split";
      if (deck.dataset.layout === "stack") {
        deck.style.removeProperty("--deck-height");
        deck.dataset.roomy = "true";
        return;
      }
      const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
      const viewHeight = scroller ? scroller.clientHeight : window.innerHeight;
      const scrolled = scroller ? scroller.scrollTop : window.scrollY;
      const top = deck.getBoundingClientRect().top - viewTop + scrolled;
      const height = Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, viewHeight - top - BOTTOM_GAP)));
      deck.style.setProperty("--deck-height", `${height}px`);
      deck.dataset.roomy = String(height >= ROOMY_HEIGHT);
    };
    fit();
    // Re-fit when the window resizes or something above the deck (a banner) appears or goes.
    const observer = new ResizeObserver(fit);
    if (scroller) observer.observe(scroller);
    if (deck.parentElement) observer.observe(deck.parentElement);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  return ref;
}

function Waveform({ bars }: { bars: number[] }) {
  return (
    <div className="deck-wave" aria-hidden="true">
      {bars.map((height, index) => (
        <span key={index} style={{ height: `${height}%` }} />
      ))}
    </div>
  );
}

function LinkRow({
  icon,
  title,
  note,
  onClick,
  extra,
}: {
  icon: ReactNode;
  title: string;
  note: string;
  onClick: () => void;
  extra?: ReactNode;
}) {
  return (
    <div className="deck-link">
      <button type="button" className="deck-link__main" onClick={onClick}>
        <span className="deck-tile" aria-hidden="true">{icon}</span>
        <span className="deck-link__copy">
          <span className="deck-link__title">{title}</span>
          <span className="deck-link__note">{note}</span>
        </span>
        <ChevronRight size={18} className="deck-link__chevron" />
      </button>
      {extra}
    </div>
  );
}

export default function DashboardFeatureDeck({
  onOpenVerseAi,
  onOpenTranscripts,
  onOpenStudio,
  onOpenWorship,
  onOpenGraphics,
  onOpenBroadcast,
  onHowItWorks,
}: DashboardFeatureDeckProps) {
  const { t: tr } = useTranslation();
  const { t } = useTranslation();
  const ref = useFitToWindow();
  return (
    <div ref={ref} className="dashboard-feature-deck">
      <section className="deck-hero" aria-label={tr("ui.verseAi")}>
        <div className="deck-hero__copy">
          <div className="deck-hero__head">
            <span className="deck-tile deck-tile--accent" aria-hidden="true"><Mic size={20} /></span>
            <h2 className="deck-hero__title">{tr("ui.verseAi")}</h2>
          </div>
          <p className="deck-hero__tagline">
            <span>{t("home.deck.taglineSpeaks")}</span>
            <span>{t("home.deck.taglineReady")}</span>
          </p>
          <p className="deck-hero__description">
            {t("home.deck.description")}
          </p>
          <div className="deck-hero__actions">
            <button type="button" className="deck-btn deck-btn--primary" onClick={onOpenVerseAi}>
              <span>{t("home.deck.openVerseAi")}</span>
              <ArrowRight size={16} />
            </button>
            <button type="button" className="deck-btn deck-btn--outline" onClick={onOpenTranscripts}>
              <FileText size={16} />
              <span>{t("home.deck.viewTranscripts")}</span>
            </button>
          </div>
        </div>

        {/* A sample of what Verse AI shows: decoration only, so it is hidden from screen readers. */}
        <div className="deck-hero__visual" aria-hidden="true">
          <Waveform bars={WAVE_LEFT} />
          <div className="deck-verse">
            <span className="deck-verse__badge">{t("home.deck.detectedVerse")}</span>
            <p className="deck-verse__ref">
              {tr("ui.john316")} <span>KJV</span>
            </p>
            <p className="deck-verse__text">{tr("ui.forGodSoLovedTheWorldThat")}</p>
            <p className="deck-verse__send">
              <Monitor size={16} />
              <span>{t("home.deck.sendToScreen")}</span>
            </p>
          </div>
          <Waveform bars={WAVE_RIGHT} />
        </div>

        <DeckAiUsage />
      </section>

      <h2 className="deck-heading">{t("home.deck.quickAccess")}</h2>

      <button type="button" className="deck-graphics" onClick={onOpenGraphics}>
        <span className="deck-graphics__head">
          <span className="deck-tile" aria-hidden="true"><Layers size={20} /></span>
          <span className="deck-link__copy">
            <span className="deck-link__title">{t("sidebar.broadcastGraphics")}</span>
            <span className="deck-graphics__tagline">{t("home.deck.graphicsText")}</span>
          </span>
          <ArrowUpRight size={18} className="deck-link__chevron" aria-hidden="true" />
        </span>
        {/* A picture of real templates from the Template Library (dark and light versions, chosen by the theme). */}
        <span className="deck-stage" aria-hidden="true" />
      </button>

      <nav className="deck-links" aria-label={t("home.deck.moreTools")}>
        <LinkRow
          icon={<Monitor size={20} />}
          title={t("sidebar.studio")}
          note={t("home.deck.studioNote")}
          onClick={onOpenStudio}
        />
        <LinkRow
          icon={<Music size={20} />}
          title={t("sidebar.worship")}
          note={t("home.deck.worshipNote")}
          onClick={onOpenWorship}
        />
        <LinkRow
          icon={<Radio size={20} />}
          title={t("sidebar.multiStream")}
          note={t("home.deck.multiStreamNote")}
          onClick={onOpenBroadcast}
          extra={
            <button
              type="button"
              className="deck-icon-btn"
              onClick={onHowItWorks}
              title={t("home.how.title")}
              aria-label={t("home.how.title")}
            >
              <HelpCircle size={16} />
            </button>
          }
        />
      </nav>
    </div>
  );
}
