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
 * The verses Verse AI heard, as one row under the chapter bar. One tap puts a verse on screen,
 * so the Bible tab is never replaced by a panel.
 */
export function DockVerseAiChips({ verses, shownKeys, onShow, onClear }: DockVerseAiChipsProps) {
  if (verses.length === 0) return null;
  const newestPendingKey = verses.find((verse) => !shownKeys.has(verse.key))?.key ?? "";
  return (
    <div className="dock-verse-ai-chips" role="group" aria-label="Verses Verse AI heard" data-testid="dock-verse-ai-chips">
      <span className="dock-verse-ai-chips__label">
        <Icon name="auto_awesome" size={12} />
        AI suggestions
      </span>
      <div className="dock-verse-ai-chips__list">
        {verses.map((verse) => {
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
              {verse.label}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="dock-verse-ai-chips__clear"
        onClick={onClear}
        aria-label="Clear heard verses"
        title="Clear heard verses"
      >
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}
