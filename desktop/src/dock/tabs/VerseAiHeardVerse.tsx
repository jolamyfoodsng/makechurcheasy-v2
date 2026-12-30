/**
 * Heard verses in the Dock's Verse AI tab.
 *
 * A heard verse works like a verse in the Bible tab: click selects it, a
 * double-click or Enter shows it, right-click (or "More") opens its menu, and a
 * misheard verse can be corrected in place before it goes on screen.
 */

import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import Icon from "../DockIcon";
import { useInstalledTranslations } from "../useInstalledTranslations";
import { parseScriptureReference } from "../../services/scriptureParser";
import { resolveScriptureProjection } from "../../services/scriptureProjection";
import type { VoiceBibleCandidate } from "../../services/voiceBibleTypes";
import type { VerseAiEditedCandidate } from "./DockLmTab";

export const VERSE_AI_TRANSLATIONS = ["KJV", "NKJV", "NIV", "ESV", "NLT"] as const;

/** "John 3:16 (KJV)" plus the verse text, for the clipboard. */
export function formatHeardVerseForCopy(candidate: VoiceBibleCandidate, translation: string): string {
  const reference = `${candidate.label} (${translation})`;
  const text = (candidate.snippet || "").trim();
  return text ? `${text}\n— ${reference}` : reference;
}

interface HeardVerseCardProps {
  /** The most recently heard verse: shown in the accent colour. */
  newest?: boolean;
  candidate: VoiceBibleCandidate;
  freshnessLabel: string;
  translation: string;
  selected: boolean;
  live: boolean;
  pinned: boolean;
  suggestion?: boolean;
  showDisabled: boolean;
  showLabel: string;
  onSelect: () => void;
  onShow: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onOpenInBible: () => void;
  onTogglePin: () => void;
  onOpenMenu: (x: number, y: number) => void;
}

export function HeardVerseCard({
  candidate,
  freshnessLabel,
  translation,
  selected,
  live,
  pinned,
  suggestion = false,
  newest = false,
  showDisabled,
  showLabel,
  onSelect,
  onShow,
  onEdit,
  onCopy,
  onOpenInBible,
  onTogglePin,
  onOpenMenu,
}: HeardVerseCardProps) {
  const { t } = useTranslation();
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter") {
      event.preventDefault();
      onShow();
    } else if (event.key === " ") {
      event.preventDefault();
      onSelect();
    } else if (event.key === "e" || event.key === "E") {
      event.preventDefault();
      onEdit();
    } else if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      onOpenMenu(rect.left + 24, rect.top + 24);
    }
  };

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    onSelect();
    onOpenMenu(event.clientX, event.clientY);
  };

  const status = live ? t("dock.ui.onScreen", "On screen") : selected ? t("dock.ui.selected", "Selected") : freshnessLabel;
  const edited = Boolean((candidate as VerseAiEditedCandidate).editedText || (candidate as VerseAiEditedCandidate).editedTranslation);

  return (
    <div
      className={[
        "verse-ai-card",
        selected ? "verse-ai-card--selected" : "",
        live ? "verse-ai-card--live" : "",
        pinned ? "verse-ai-card--pinned" : "",
        newest ? "verse-ai-card--newest" : "",
      ].filter(Boolean).join(" ")}
      role="option"
      aria-selected={selected}
      tabIndex={0}
      aria-label={t("dock.ui.enterToShowEToEdit", "{{label}}. {{status}}. Enter to show, E to edit.", { label: candidate.label, status })}
      onClick={onSelect}
      onDoubleClick={onShow}
      onKeyDown={handleKeyDown}
      onContextMenu={handleContextMenu}
    >
      <div className="verse-ai-card__head">
        <span className="verse-ai-card__ref">
          {pinned && <Icon name="push_pin" size={11} />}
          {candidate.label}
          {selected && <span className="verse-ai-card__version">{translation}</span>}
          {edited && <span className="verse-ai-card__tag">{t("dock.ui.edited", "Edited")}</span>}
        </span>
        <span className={`verse-ai-card__time${live ? " verse-ai-card__time--live" : selected ? " verse-ai-card__time--selected" : ""}`}>
          {status}
        </span>
      </div>
      {candidate.snippet && (
        <p className={`verse-ai-card__text${selected ? " verse-ai-card__text--full" : ""}`}>{candidate.snippet}</p>
      )}
      {suggestion && !selected && <span className="verse-ai-card__hint">{t("dock.ui.suggestedMatch", "Suggested match")}</span>}
      {/* Always rendered: a selected card shows its buttons, any other card reveals them on hover or keyboard focus. */}
      {(
        <div
          className={`verse-ai-card__actions${selected ? "" : " verse-ai-card__actions--on-hover"}`}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className="verse-ai-btn verse-ai-btn--primary"
            onClick={onShow}
            disabled={showDisabled}
            title={showLabel}
          >
            <Icon name="tv" size={13} />
            <span>{t("dock.ui.show", "Show")}</span>
          </button>
          <button type="button" className="verse-ai-btn verse-ai-btn--icon" onClick={onEdit} title={t("dock.ui.editVerseE", "Edit verse (E)")} aria-label={t("dock.ui.editVerse", "Edit verse")}>
            <Icon name="edit" size={13} />
          </button>
          <button type="button" className="verse-ai-btn verse-ai-btn--icon" onClick={onCopy} title={t("dock.ui.copyVerse", "Copy verse")} aria-label={t("dock.ui.copyVerse", "Copy verse")}>
            <Icon name="content_copy" size={13} />
          </button>
          <button type="button" className="verse-ai-btn verse-ai-btn--icon" onClick={onOpenInBible} title={t("dock.ui.openInBible", "Open in Bible")} aria-label={t("dock.ui.openInBible", "Open in Bible")}>
            <Icon name="menu_book" size={13} />
          </button>
          <button
            type="button"
            className={`verse-ai-btn verse-ai-btn--icon${pinned ? " verse-ai-btn--on" : ""}`}
            onClick={onTogglePin}
            aria-pressed={pinned}
            title={pinned ? t("dock.ui.unpin", "Unpin") : t("dock.ui.pinToTheTop", "Pin to the top")}
            aria-label={pinned ? t("dock.ui.unpinVerse", "Unpin verse") : t("dock.ui.pinVerse", "Pin verse")}
          >
            <Icon name="push_pin" size={13} />
          </button>
          <button
            type="button"
            className="verse-ai-btn verse-ai-btn--icon verse-ai-card__more"
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              onOpenMenu(rect.left, rect.bottom + 4);
            }}
            title={t("dock.ui.moreActions", "More actions")}
            aria-label={t("dock.ui.moreActions", "More actions")}
            aria-haspopup="menu"
          >
            <Icon name="more_horiz" size={13} />
          </button>
        </div>
      )}
    </div>
  );
}

interface HeardVerseMenuProps {
  x: number;
  y: number;
  pinned: boolean;
  showDisabled: boolean;
  onClose: () => void;
  onShow: () => void;
  onOpenInBible: () => void;
  onTogglePin: () => void;
  onEdit: () => void;
  onCopyVerse: () => void;
  onCopyReference: () => void;
  onRemove: () => void;
}

/** The right-click menu for a heard verse. Esc or a click outside closes it. */
export function HeardVerseMenu({
  x,
  y,
  pinned,
  showDisabled,
  onClose,
  onShow,
  onOpenInBible,
  onTogglePin,
  onEdit,
  onCopyVerse,
  onCopyReference,
  onRemove,
}: HeardVerseMenuProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
    setPosition({ left, top });
    el.querySelector<HTMLButtonElement>("button")?.focus();
  }, [x, y]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onPointer = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, [onClose]);

  const run = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <div ref={ref} className="verse-ai-menu" role="menu" aria-label={t("dock.ui.verseActions", "Verse actions")} style={position}>
      <div className="verse-ai-menu__grid">
        <button type="button" role="menuitem" className="verse-ai-menu__tile verse-ai-menu__tile--primary" onClick={run(onShow)} disabled={showDisabled}>
          <Icon name="tv" size={16} />
          <span>{t("dock.ui.show", "Show")}</span>
        </button>
        <button type="button" role="menuitem" className="verse-ai-menu__tile" onClick={run(onOpenInBible)}>
          <Icon name="menu_book" size={16} />
          <span>{t("dock.ui.openInBible", "Open in Bible")}</span>
        </button>
      </div>
      <button type="button" role="menuitem" className="verse-ai-menu__item" onClick={run(onEdit)}>
        <Icon name="edit" size={14} />
        <span>{t("dock.ui.editVerse2", "Edit verse…")}</span>
        <kbd>E</kbd>
      </button>
      <button type="button" role="menuitem" className="verse-ai-menu__item" onClick={run(onCopyVerse)}>
        <Icon name="content_copy" size={14} />
        <span>{t("dock.ui.copyVerseAndReference", "Copy verse and reference")}</span>
      </button>
      <button type="button" role="menuitem" className="verse-ai-menu__item" onClick={run(onCopyReference)}>
        <Icon name="link" size={14} />
        <span>{t("dock.ui.copyReferenceOnly", "Copy reference only")}</span>
      </button>
      <button type="button" role="menuitem" className="verse-ai-menu__item" onClick={run(onTogglePin)}>
        <Icon name="push_pin" size={14} />
        <span>{pinned ? t("dock.ui.unpin", "Unpin") : t("dock.ui.pinToTheTop", "Pin to the top")}</span>
      </button>
      <div className="verse-ai-menu__divider" role="separator" />
      <button type="button" role="menuitem" className="verse-ai-menu__item verse-ai-menu__item--danger" onClick={run(onRemove)}>
        <Icon name="close" size={14} />
        <span>{t("dock.ui.removeFromList", "Remove from list")}</span>
      </button>
    </div>
  );
}

interface HeardVerseEditFormProps {
  candidate: VoiceBibleCandidate;
  translation: string;
  showDisabled: boolean;
  onCancel: () => void;
  onSave: (edited: VerseAiEditedCandidate, show: boolean) => void;
}

/** Correct a misheard verse: change the reference or version, trim the text. */
export function HeardVerseEditForm({ candidate, translation, showDisabled, onCancel, onSave }: HeardVerseEditFormProps) {
  const { t } = useTranslation();
  const installedTranslations = useInstalledTranslations();
  const original = candidate as VerseAiEditedCandidate;
  const heardLabel = useRef(candidate.label).current;
  const [reference, setReference] = useState(candidate.label);
  const [version, setVersion] = useState(original.editedTranslation || translation);
  const [text, setText] = useState(original.editedText || candidate.snippet || "");
  const [textTouched, setTextTouched] = useState(Boolean(original.editedText));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resolved, setResolved] = useState<VoiceBibleCandidate | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const parsed = useMemo(() => {
    const result = parseScriptureReference(reference.trim());
    if (!result?.book || !result.chapter || !result.verse) return null;
    const endVerse = result.endVerse && result.endVerse > result.verse ? result.endVerse : undefined;
    return { book: result.book, chapter: result.chapter, verse: result.verse, endVerse };
  }, [reference]);

  // Load the verse text for the typed reference and version.
  useEffect(() => {
    if (!parsed) {
      setResolved(null);
      setError(reference.trim() ? t("dock.ui.typeAReferenceLikeRomans828", "Type a reference like Romans 8:28 or John 3:16-17.") : "");
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      resolveScriptureProjection({ ...candidate, ...parsed, endVerse: parsed.endVerse }, version)
        .then((next) => {
          if (cancelled) return;
          setResolved(next);
          if (!textTouched) setText(next.snippet);
        })
        .catch((err) => {
          if (cancelled) return;
          setResolved(null);
          setError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [candidate, parsed, reference, textTouched, version]);

  const canSave = Boolean(resolved) && !loading && text.trim().length > 0;

  const save = (show: boolean) => {
    if (!resolved) return;
    const trimmed = text.trim();
    const edited: VerseAiEditedCandidate = {
      ...resolved,
      detectedAt: candidate.detectedAt,
      source: candidate.source,
      editedTranslation: version !== translation ? version : undefined,
      editedText: trimmed && trimmed !== resolved.snippet.trim() ? trimmed : undefined,
    };
    onSave(edited, show);
  };

  return (
    <form
      className="verse-ai-edit"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) save(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onCancel();
        }
      }}
    >
      <div className="verse-ai-edit__head">
        <span className="verse-ai-edit__title">{t("dock.ui.editVerse", "Edit verse")}</span>
        <span className="verse-ai-edit__heard">{t("dock.ui.aiHeard", "AI heard:")}{" "}{heardLabel}</span>
      </div>
      <div className="verse-ai-edit__row">
        <label className="verse-ai-edit__field verse-ai-edit__field--grow">
          <span>{t("dock.ui.reference", "Reference")}</span>
          <input
            ref={inputRef}
            value={reference}
            onChange={(event) => {
              setReference(event.target.value);
              setTextTouched(false);
            }}
            aria-invalid={Boolean(error) || undefined}
          />
        </label>
        <label className="verse-ai-edit__field verse-ai-edit__field--version">
          <span>{t("dock.ui.version", "Version")}</span>
          <select
            value={version}
            onChange={(event) => {
              setVersion(event.target.value);
              setTextTouched(false);
            }}
          >
            {(installedTranslations.some((o) => o.value === version)
              ? installedTranslations.map((o) => o.value)
              : [...installedTranslations.map((o) => o.value), version]
            ).map((code) => (
              <option key={code} value={code}>{code}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="verse-ai-edit__field">
        <span>{t("dock.ui.textShownOnScreen", "Text shown on screen")}{loading ? t("dock.ui.loading3", " · Loading…") : ""}</span>
        <textarea
          rows={4}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setTextTouched(true);
          }}
        />
      </label>
      {error ? (
        <p className="verse-ai-edit__error" role="alert">{error}</p>
      ) : (
        <p className="verse-ai-edit__note">{t("dock.ui.changeTheReferenceAndTheTextUpdates", "Change the reference and the text updates. You can trim the text before showing it. Your fix only changes this list, not the Bible.")}</p>
      )}
      <div className="verse-ai-edit__actions">
        <button type="button" className="verse-ai-btn" onClick={onCancel}>{t("dock.ui.cancel", "Cancel")}</button>
        <span className="verse-ai-edit__spacer" />
        <button type="submit" className="verse-ai-btn" disabled={!canSave}>{t("dock.ui.save", "Save")}</button>
        <button
          type="button"
          className="verse-ai-btn verse-ai-btn--primary"
          disabled={!canSave || showDisabled}
          onClick={() => save(true)}
        >
          <Icon name="tv" size={13} />
          <span>{t("dock.ui.saveAndShow", "Save and show")}</span>
        </button>
      </div>
    </form>
  );
}
