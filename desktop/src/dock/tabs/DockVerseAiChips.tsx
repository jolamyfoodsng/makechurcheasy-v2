import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import Icon from "../DockIcon";
import type { VerseAiChipVerse } from "../dockVerseAi";
import { shortReference } from "../shortReference";

const COLLAPSED_KEY = "ocs-dock-verse-ai-chips-collapsed-v1";

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

interface DockVerseAiChipsProps {
  verses: readonly VerseAiChipVerse[];
  /** Keys already put on screen, so the newest un-shown chip is the one that stands out. */
  shownKeys: ReadonlySet<string>;
  onShow: (key: string) => void;
  onClear: () => void;
}

/**
 * The verses Verse AI heard, under the chapter bar, in ONE short row. Amber numbered chips are the queue
 * (verses it is confident about, in the order they will go); blue chips are suggestions (looser matches,
 * one tap to add). Book names are shortened to save room; hovering the help icon explains how it works.
 * One tap puts a verse on screen, so the Bible tab is never replaced by a panel.
 */
export function DockVerseAiChips({ verses, shownKeys, onShow, onClear }: DockVerseAiChipsProps) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState(readCollapsed);

  // A new verse always lands at the left, in view, even if the row had been scrolled along.
  const newestKey = verses[0]?.key ?? "";
  useEffect(() => {
    if (listRef.current) listRef.current.scrollLeft = 0;
  }, [newestKey, verses.length, collapsed]);

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      try {
        if (next) localStorage.setItem(COLLAPSED_KEY, "1");
        else localStorage.removeItem(COLLAPSED_KEY);
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  };

  if (verses.length === 0) return null;
  const newestPendingKey = verses.find((verse) => !shownKeys.has(verse.key))?.key ?? "";
  const queue = verses.filter((verse) => !verse.suggestion);
  const suggestions = verses.filter((verse) => verse.suggestion);

  const chip = (verse: VerseAiChipVerse, number?: number) => {
    const shown = shownKeys.has(verse.key);
    const isNew = verse.key === newestPendingKey;
    return (
      <button
        key={verse.key}
        type="button"
        className={`dock-verse-ai-chip${verse.suggestion ? " dock-verse-ai-chip--blue" : " dock-verse-ai-chip--amber"}${isNew ? " dock-verse-ai-chip--new" : ""}${shown ? " dock-verse-ai-chip--shown" : ""}${verse.suggestion ? " dock-verse-ai-chip--suggestion" : ""}`}
        onClick={() => onShow(verse.key)}
        title={verse.snippet ? t("dock.ui.show2", "Show {{label}}: {{snippet}}", { label: verse.label, snippet: verse.snippet }) : t("dock.ui.show3", "Show {{label}}", { label: verse.label })}
        data-testid="dock-verse-ai-chip"
      >
        {number !== undefined && <span className="dock-verse-ai-chip__number">{number}</span>}
        <span className="dock-verse-ai-chip__label">{shortReference(verse.label)}</span>
        {verse.suggestion && <Icon name="add" size={12} />}
      </button>
    );
  };

  const queuedCount = queue.length;
  const suggestedCount = suggestions.length;

  return (
    <div className="dock-verse-ai-chips" role="group" aria-label={t("dock.ui.versesVerseAiHeard", "Verses Verse AI heard")} data-testid="dock-verse-ai-chips">
      <div className="dock-verse-ai-row">
        <div className="dock-verse-ai-help">
          <button type="button" className="dock-verse-ai-help__button" aria-label={t("dock.ui.howVerseAiWorks", "How Verse AI works")} aria-describedby="dock-verse-ai-help-popover">
            <Icon name="info" size={16} />
          </button>
          <div className="dock-verse-ai-help__popover" id="dock-verse-ai-help-popover" role="tooltip">
            <strong>{t("dock.ui.howVerseAiWorks", "How Verse AI works")}</strong>
            <ol>
              <li>{t("dock.ui.tap", "Tap")}{" "}<b>{t("dock.ui.aiOff", "AI Off")}</b>{" "}{t("dock.ui.toOpenVerseAiThenPress", "to open Verse AI, then press")}{" "}<b>{t("dock.ui.startListening2", "Start Listening")}</b>.</li>
              <li>{t("dock.ui.preachOrReadAsNormalWhenA", "Preach or read as normal. When a verse is said, it appears here.")}</li>
              <li><span className="dock-verse-ai-help__amber">{t("dock.ui.amberNumbered", "Amber, numbered")}</span>{" "}{t("dock.ui.versesAreInYourQueueInThe", "verses are in your queue, in the order they will go. Tap one to put it on screen.")}</li>
              <li><span className="dock-verse-ai-help__blue">{t("dock.ui.blue2", "Blue +")}</span>{" "}{t("dock.ui.versesAreSuggestionsTheMessageSeemsTo", "verses are suggestions the message seems to be about. Tap one to add it.")}</li>
              <li>{t("dock.ui.sayAVersionNameLikeGiveMe", "Say a version name, like \"give me NLT\", to change the Bible version. It must be installed first.")}</li>
            </ol>
            <button type="button" className="dock-verse-ai-help__clear" onClick={onClear}>{t("dock.ui.clearList", "Clear list")}</button>
          </div>
        </div>
        {collapsed ? (
          <div className="dock-verse-ai-summary">
            {queuedCount > 0 && <span className="dock-verse-ai-summary__amber">{queuedCount} queued</span>}
            {suggestedCount > 0 && <span className="dock-verse-ai-summary__blue">{suggestedCount} suggested</span>}
          </div>
        ) : (
          <div className="dock-verse-ai-chips__list" ref={listRef}>
            {queue.map((verse, index) => chip(verse, index + 1))}
            {suggestions.map((verse) => chip(verse))}
          </div>
        )}
        <button
          type="button"
          className="dock-verse-ai-chips__collapse"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? t("dock.ui.showHeardVerses", "Show heard verses") : t("dock.ui.hideHeardVerses", "Hide heard verses")}
          title={collapsed ? t("dock.ui.showHeardVerses", "Show heard verses") : t("dock.ui.hideHeardVerses", "Hide heard verses")}
        >
          <Icon name={collapsed ? "expand_more" : "expand_less"} size={16} />
        </button>
      </div>
    </div>
  );
}
