import Icon from "../DockIcon";
import type { VerseAiChipVerse } from "../dockVerseAi";

interface DockVerseAiChipsProps {
  verses: readonly VerseAiChipVerse[];
  /** Keys already put on screen, so the newest un-shown chip is the one that stands out. */
  shownKeys: ReadonlySet<string>;
  onShow: (key: string) => void;
  onClear: () => void;
}

/**
 * The verses Verse AI heard, under the chapter bar, in up to two short rows: the Queue (verses it is
 * confident about, numbered in the order they will go) and Suggestions (looser matches, one tap to add).
 * One tap puts a verse on screen, so the Bible tab is never replaced by a panel.
 */
export function DockVerseAiChips({ verses, shownKeys, onShow, onClear }: DockVerseAiChipsProps) {
  if (verses.length === 0) return null;
  const newestPendingKey = verses.find((verse) => !shownKeys.has(verse.key))?.key ?? "";
  const queue = verses.filter((verse) => !verse.suggestion);
  const suggestions = verses.filter((verse) => verse.suggestion);

  const clearButton = (
    <button
      type="button"
      className="dock-verse-ai-chips__clear"
      onClick={onClear}
      aria-label="Clear heard verses"
      title="Clear heard verses"
    >
      <Icon name="close" size={12} />
    </button>
  );

  const chip = (verse: VerseAiChipVerse, number?: number) => {
    const shown = shownKeys.has(verse.key);
    const isNew = verse.key === newestPendingKey;
    return (
      <button
        key={verse.key}
        type="button"
        className={`dock-verse-ai-chip${isNew ? " dock-verse-ai-chip--new" : ""}${shown ? " dock-verse-ai-chip--shown" : ""}${verse.suggestion ? " dock-verse-ai-chip--suggestion" : ""}`}
        onClick={() => onShow(verse.key)}
        title={verse.snippet ? `Show ${verse.label}: ${verse.snippet}` : `Show ${verse.label}`}
        data-testid="dock-verse-ai-chip"
      >
        {number !== undefined && <span className="dock-verse-ai-chip__number">{number}</span>}
        <span className="dock-verse-ai-chip__label">{verse.label}</span>
        {verse.suggestion && <Icon name="add" size={12} />}
      </button>
    );
  };

  return (
    <div className="dock-verse-ai-chips" role="group" aria-label="Verses Verse AI heard" data-testid="dock-verse-ai-chips">
      {queue.length > 0 && (
        <div className="dock-verse-ai-row dock-verse-ai-row--queue">
          <span className="dock-verse-ai-chips__label" title="Queue: verses in the order they will go" aria-label="Queue">
            <Icon name="playlist_play" size={16} />
          </span>
          <div className="dock-verse-ai-chips__list">{queue.map((verse, index) => chip(verse, index + 1))}</div>
          {suggestions.length === 0 && clearButton}
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="dock-verse-ai-row dock-verse-ai-row--suggestions">
          <span className="dock-verse-ai-chips__label" title="Suggestions: looser matches, tap to add" aria-label="Suggestions">
            <Icon name="auto_awesome" size={16} />
          </span>
          <div className="dock-verse-ai-chips__list">{suggestions.map((verse) => chip(verse))}</div>
          {clearButton}
        </div>
      )}
    </div>
  );
}
