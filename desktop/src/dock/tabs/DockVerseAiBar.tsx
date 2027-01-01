import i18n from "../../i18n";
import { uiText } from "../../i18n/uiText";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type Ref } from "react";
import Icon from "../DockIcon";
import type { VerseAiChipVerse } from "../dockVerseAi";
import { shortReference } from "../shortReference";
import type { VerseAiActivity } from "./DockLmTab";

interface DockVerseAiBarProps {
  activity: VerseAiActivity;
  /** True when the suggestions drop-down is open. */
  open: boolean;
  onToggleOpen: () => void;
  onOpenSettings: () => void;
  /** Slides the full Verse AI panel in. */
  onOpenPanel: () => void;
  /** Newest heard verses, shown as a one-row strip while the drop-down is closed. */
  verses: readonly VerseAiChipVerse[];
  shownKeys: ReadonlySet<string>;
  onProject: (key: string) => void;
  /** The meter fill; the Dock sets --verse-ai-level on it directly so the bar never re-renders. */
  levelRef?: Ref<HTMLSpanElement>;
}

function statusLabel(status: VerseAiActivity["status"]): string {
  if (status === "listening") return uiText("dock.ui.listening", "Listening");
  if (status === "starting") return uiText("dock.ui.starting2", "Starting");
  if (status === "off") return i18n.t("ui.off");
  return uiText("dock.ui.appOffline", "App offline");
}

/**
 * The AI bar under the search row. "AI" with an icon and a notification-style number for verses heard; the
 * chevron opens and closes the suggestions drop-down. A dot shows whether it is listening.
 */
export function DockVerseAiBar({ activity, open, onToggleOpen, onOpenSettings, onOpenPanel, verses, shownKeys, onProject, levelRef }: DockVerseAiBarProps) {
  const { t } = useTranslation();
  const heard = activity.recent.length;
  const live = activity.status === "listening" || activity.status === "starting";
  return (
    <>
    <div className="dock-verse-ai-bar" data-testid="dock-verse-ai-bar">
      <button
        type="button"
        className={`dock-verse-ai-bar__title${live ? " dock-verse-ai-bar__title--live" : ""}`}
        onClick={onToggleOpen}
        aria-expanded={open}
        aria-label={i18n.t("ui.verseAi2", { value: statusLabel(activity.status), value2: heard > 0 ? `, ${t("dock.ui.versesHeard", "{{total}} heard", { total: heard })}` : "" })}
        title={t("dock.ui.verseAi2", "Verse AI: {{status}}", { status: statusLabel(activity.status) })}
        data-testid="dock-verse-ai-title"
      >
        <Icon name="graphic_eq" size={14} className="dock-verse-ai-bar__icon" />
        <span className="dock-verse-ai-bar__name">{t("dock.ui.ai", "AI")}</span>
        {heard > 0 && <span className="dock-verse-ai-bar__badge" data-testid="dock-verse-ai-badge">{heard}</span>}
      </button>
      {live && (
        <span className="dock-verse-ai-bar__meter" role="img" aria-label={t("dock.ui.voiceLevel", "Voice level")} title={t("dock.ui.voiceLevel", "Voice level")}>
          <span className="dock-verse-ai-bar__meter-fill" ref={levelRef} />
        </span>
      )}
      <span className="dock-verse-ai-bar__spacer" />
      <button
        type="button"
        className="dock-verse-ai-bar__btn"
        onClick={onOpenPanel}
        aria-label={t("dock.ui.openTheVerseAiPanel", "Open the Verse AI panel")}
        title={t("dock.ui.openTheVerseAiPanel", "Open the Verse AI panel")}
        data-testid="dock-verse-ai-open-panel"
      >
        <Icon name="open_in_full" size={14} />
      </button>
      <button
        type="button"
        className="dock-verse-ai-bar__btn"
        onClick={onOpenSettings}
        aria-label={t("dock.ui.verseAiSettings", "Verse AI settings")}
        title={t("dock.ui.verseAiSettings", "Verse AI settings")}
        data-testid="dock-verse-ai-settings-button"
      >
        <Icon name="settings" size={14} />
      </button>
      <button
        type="button"
        className="dock-verse-ai-bar__btn"
        onClick={onToggleOpen}
        aria-expanded={open}
        aria-label={open ? t("dock.ui.closeVerseAiBar", "Close Verse AI bar") : t("dock.ui.openVerseAiBar", "Open Verse AI bar")}
        title={open ? t("dock.ui.closeVerseAiBar", "Close Verse AI bar") : t("dock.ui.openVerseAiBar", "Open Verse AI bar")}
        data-testid="dock-verse-ai-bar-collapse"
      >
        <Icon name={open ? "expand_less" : "expand_more"} size={14} />
      </button>
    </div>
    {!open && verses.length > 0 && (
      <div className="dock-verse-ai-bar__below">
        <DockVerseAiStrip verses={verses} shownKeys={shownKeys} onProject={onProject} />
        <p className="dock-verse-ai-bar__note">{t("dock.ui.clickAVerseToProjectIt", "Click a verse to project it.")}</p>
      </div>
    )}
    </>
  );
}

interface DockVerseAiStripProps {
  verses: readonly VerseAiChipVerse[];
  shownKeys: ReadonlySet<string>;
  onProject: (key: string) => void;
}

/**
 * The heard verses as one row of chips: a monitor icon (click to project), an amber number for the queue
 * order or a blue + for a suggestion, and a short reference. Arrows scroll the row and a thin bar under it
 * shows where you are. A new verse always scrolls the row back to the left.
 */
function DockVerseAiStrip({ verses, shownKeys, onProject }: DockVerseAiStripProps) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const measure = () => {
    const el = listRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft < max - 1;
    setEdges((current) => (current.left === left && current.right === right ? current : { left, right }));
    // The thumb is set straight on the element, so scrolling never re-renders the Dock.
    const thumb = thumbRef.current;
    if (thumb) {
      const width = max > 0 ? Math.max(0.12, el.clientWidth / el.scrollWidth) : 1;
      const offset = max > 0 ? (el.scrollLeft / max) * (1 - width) : 0;
      thumb.style.width = `${width * 100}%`;
      thumb.style.left = `${offset * 100}%`;
    }
  };

  const newestKey = verses[0]?.key ?? "";
  useEffect(() => {
    if (listRef.current) listRef.current.scrollLeft = 0;
    measure();
  }, [newestKey, verses.length]);

  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scrollBy = (direction: -1 | 1) => {
    const el = listRef.current;
    if (el) el.scrollBy({ left: direction * Math.max(120, el.clientWidth * 0.7) });
  };

  const newestPendingKey = verses.find((verse) => !shownKeys.has(verse.key))?.key ?? "";
  let queueNumber = 0;

  return (
    <div className="dock-verse-ai-strip" data-testid="dock-verse-ai-strip">
      <div className="dock-verse-ai-strip__row">
        <button
          type="button"
          className="dock-verse-ai-strip__arrow"
          onClick={() => scrollBy(-1)}
          disabled={!edges.left}
          aria-label={t("dock.ui.scrollVersesLeft", "Scroll verses left")}
        >
          <Icon name="chevron_left" size={16} />
        </button>
        <div className="dock-verse-ai-strip__list" ref={listRef} onScroll={measure} role="group" aria-label={t("dock.ui.versesVerseAiHeard", "Verses Verse AI heard")}>
          {verses.map((verse) => {
            const number = verse.suggestion ? null : ++queueNumber;
            const shown = shownKeys.has(verse.key);
            return (
              <button
                key={verse.key}
                type="button"
                className={`dock-verse-ai-strip__chip${verse.suggestion ? " dock-verse-ai-strip__chip--suggestion" : ""}${verse.key === newestPendingKey ? " dock-verse-ai-strip__chip--next" : ""}${shown ? " dock-verse-ai-strip__chip--shown" : ""}`}
                onClick={() => onProject(verse.key)}
                title={verse.snippet ? t("dock.ui.project", "Project {{label}}: {{snippet}}", { label: verse.label, snippet: verse.snippet }) : t("dock.ui.project2", "Project {{label}}", { label: verse.label })}
                data-testid="dock-verse-ai-strip-chip"
              >
                <Icon name="tv" size={14} />
                {number !== null
                  ? <span className="dock-verse-ai-strip__number">{number}</span>
                  : <Icon name="add" size={12} />}
                <span className="dock-verse-ai-strip__ref">{shortReference(verse.label)}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="dock-verse-ai-strip__arrow"
          onClick={() => scrollBy(1)}
          disabled={!edges.right}
          aria-label={t("dock.ui.scrollVersesRight", "Scroll verses right")}
        >
          <Icon name="chevron_right" size={16} />
        </button>
      </div>
      <span className="dock-verse-ai-strip__track" aria-hidden="true">
        <span className="dock-verse-ai-strip__thumb" ref={thumbRef} />
      </span>
    </div>
  );
}

interface DockVerseAiSuggestionsProps {
  status: VerseAiActivity["status"];
  verses: readonly VerseAiChipVerse[];
  shownKeys: ReadonlySet<string>;
  onProject: (key: string) => void;
}

/** The open state of the Verse AI card: what it is doing, then the suggested verses with a Project button each. */
export function DockVerseAiSuggestions({ status, verses, shownKeys, onProject }: DockVerseAiSuggestionsProps) {
  const { t } = useTranslation();
  const newestPendingKey = verses.find((verse) => !shownKeys.has(verse.key))?.key ?? "";
  const message = status === "listening"
    ? t("dock.ui.listeningForScriptureReferences", "Listening for scripture references")
    : status === "starting"
      ? t("dock.ui.starting", "Starting…")
      : status === "offline"
        ? t("dock.ui.verseAiIsNotConnectedGoTo", "Verse AI is not connected. Go to the MakeChurchEazy app to enable it.")
        : t("dock.ui.verseAiIsOffGoToThe", "Verse AI is off. Go to the MakeChurchEazy app to enable it.");
  return (
    <div className="dock-verse-ai-open" data-testid="dock-verse-ai-open">
      <p className="dock-verse-ai-open__message" data-testid="dock-verse-ai-empty">{message}</p>
      <div className="dock-verse-ai-open__head">
        <span className="dock-verse-ai-open__title">{t("dock.ui.suggestedVerses", "Suggested verses")}</span>
        <span className="dock-verse-ai-open__count">{verses.length}</span>
      </div>
      {verses.length === 0 && (
        <p className="dock-verse-ai-open__empty" data-testid="dock-verse-ai-nothing">
          {t("dock.ui.nothingRecordedYetTurnOnVerseAi", "Nothing recorded yet. Turn on Verse AI in the MakeChurchEazy app and press Start Listening. Verses it hears show here.")}
        </p>
      )}
      <ul className="dock-verse-ai-open__list" data-testid="dock-verse-ai-chips">
        {verses.map((verse) => {
          const isNew = verse.key === newestPendingKey;
          return (
            <li key={verse.key} className={`dock-verse-ai-open__row${isNew ? " dock-verse-ai-open__row--new" : ""}`}>
              <span className="dock-verse-ai-open__text">
                <span className="dock-verse-ai-open__ref">{shortReference(verse.label)}</span>
                {verse.snippet && <span className="dock-verse-ai-open__snippet">{verse.snippet}</span>}
              </span>
              <button
                type="button"
                className={`app-btn${isNew ? " app-btn--primary" : ""} dock-verse-ai-open__project`}
                onClick={() => onProject(verse.key)}
                data-testid="dock-verse-ai-chip"
              >
                <Icon name="tv" size={14} />
                {t("dock.ui.project3", "Project")}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface DockVerseAiToastProps {
  label: string;
  onProject: () => void;
  onGoBack: () => void;
  onDismiss: () => void;
}

/** Shown on another dock tab when Verse AI hears a verse: project it, or go back to the Bible tab. */
export function DockVerseAiToast({ label, onProject, onGoBack, onDismiss }: DockVerseAiToastProps) {
  const { t } = useTranslation();
  return (
    <div className="dock-verse-ai-toast" role="status" data-testid="dock-verse-ai-toast">
      <Icon name="graphic_eq" size={14} />
      <span className="dock-verse-ai-toast__text">{t("dock.ui.verseAiHeard", "Verse AI heard")}{" "}<b>{label}</b></span>
      <button type="button" className="app-btn app-btn--primary dock-verse-ai-toast__btn" onClick={onProject}>{t("dock.ui.project3", "Project")}</button>
      <button type="button" className="app-btn dock-verse-ai-toast__btn" onClick={onGoBack}>{t("dock.ui.goBack", "Go back")}</button>
      <button type="button" className="dock-verse-ai-toast__close" onClick={onDismiss} aria-label={t("dock.ui.dismiss", "Dismiss")}>
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}
