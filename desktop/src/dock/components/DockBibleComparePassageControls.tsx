import { useTranslation } from "react-i18next";
import type { ComparePassageDraft, ComparePassageNavigation, ComparePassagePreview } from "../bibleMultiPassage";
import Icon from "../DockIcon";
import DockCompactTranslationSelect from "./DockCompactTranslationSelect";

interface TranslationOption {
  value: string;
  label: string;
}

interface Props {
  compareEnabled: boolean;
  drafts: ComparePassageDraft[];
  previews: ComparePassagePreview[];
  activeIndex: number;
  navigationMode: ComparePassageNavigation;
  availableTranslations: TranslationOption[];
  onToggleCompare: (enabled: boolean) => void;
  onDraftReferenceChange: (id: string, value: string) => void;
  onDraftTranslationChange: (id: string, value: string) => void;
  onActiveIndexChange: (index: number) => void;
  onNavigationModeChange: (mode: ComparePassageNavigation) => void;
  onRemovePassage: (id: string) => void;
  onSendToObs: () => void;
}

export default function DockBibleComparePassageControls({
  compareEnabled,
  drafts,
  previews,
  activeIndex,
  navigationMode,
  availableTranslations,
  onToggleCompare,
  onDraftReferenceChange,
  onDraftTranslationChange,
  onActiveIndexChange,
  onNavigationModeChange,
  onRemovePassage,
  onSendToObs,
}: Props) {
  const { t: tr } = useTranslation();
  const { t } = useTranslation();
  const canSendToObs = compareEnabled
    && drafts.length >= 2
    && previews.length === drafts.length
    && previews.every((preview) => Boolean(preview.parsed && preview.text && !preview.loading && !preview.error));

  return (
    <>
      <div className={`dock-bible-compare-popover__status-banner ${compareEnabled ? "dock-bible-compare-popover__status-banner--on" : "dock-bible-compare-popover__status-banner--off"}`}>
        <div className="dock-bible-compare-popover__status-icon">
          <Icon name={compareEnabled ? "check_circle" : "info"} size={15} />
        </div>
        <div className="dock-bible-compare-popover__status-text">
          <div className="dock-bible-compare-popover__status-title">
            {compareEnabled ? t("dock.compare.passagesActive", "Passage Compare is ACTIVE") : t("dock.compare.passagesOff", "Passage Compare is OFF")}
          </div>
          <div className="dock-bible-compare-popover__status-desc">
            {compareEnabled
              ? t("dock.compare.passagesActiveHint", "Displaying multiple scripture passages on screen")
              : t("dock.compare.passagesOffHint", "Enable below to show different Bible references together")}
          </div>
        </div>
      </div>

      <div className="dock-bible-compare-popover__section">
        <div className="dock-bible-compare-popover__toggle-row">
          <div className="dock-bible-compare-popover__toggle-copy">
            <div className="dock-bible-compare-popover__label">
              {t("dock.compare.enablePassages", "Enable Compare Passages")}
            </div>
            <div className="dock-bible-compare-popover__hint">
              {t("dock.compare.passagesHint", "Show different Bible references together.")}
            </div>
          </div>
          <button
            type="button"
            className={`dtb-toggle${compareEnabled ? " dtb-toggle--on" : ""}`}
            onClick={() => onToggleCompare(!compareEnabled)}
            role="switch"
            aria-checked={compareEnabled}
            aria-label={t("dock.compare.enablePassages", "Enable Compare Passages")}
          >
            <span className="dtb-toggle__knob" />
          </button>
        </div>
      </div>

      <div className="dock-bible-compare-popover__row">
        <label className="dock-bible-compare-popover__label" htmlFor="dock-bible-active-passage">
          {t("dock.compare.activePassage", "Active passage")}
        </label>
        <select
          id="dock-bible-active-passage"
          className="dock-select dock-bible-compare-popover__select"
          value={activeIndex}
          onChange={(event) => onActiveIndexChange(Number(event.target.value))}
          disabled={!compareEnabled}
        >
          {drafts.map((draft, index) => (
            <option key={draft.id} value={index}>
              {t("dock.compare.passageNumber", "Passage {{number}}", { number: index + 1 })}
              {draft.reference.trim() ? ` — ${draft.reference.trim()}` : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="dock-bible-compare-popover__row">
        <label className="dock-bible-compare-popover__label" htmlFor="dock-bible-passage-navigation">
          {t("dock.compare.navigation", "Navigation")}
        </label>
        <select
          id="dock-bible-passage-navigation"
          className="dock-select dock-bible-compare-popover__select"
          value={navigationMode}
          onChange={(event) => onNavigationModeChange(event.target.value as ComparePassageNavigation)}
          disabled={!compareEnabled}
        >
          <option value="linked">{t("dock.compare.linkedNavigation", "Linked — move all passages")}</option>
          <option value="independent">{t("dock.compare.independentNavigation", "Independent — move active passage")}</option>
        </select>
      </div>

      <div className="dock-bible-compare-popover__passages" aria-label={t("dock.compare.passages", "Passages")}>
        {drafts.map((draft, index) => {
          const preview = previews[index];
          const hasInvalidReference = Boolean(draft.reference.trim()) && preview && !preview.parsed && !preview.loading;
          return (
            <div
              key={draft.id}
              className={`dock-bible-compare-popover__passage${activeIndex === index ? " dock-bible-compare-popover__passage--active" : ""}`}
            >
              <div className="dock-bible-compare-popover__passage-header">
                <span className="dock-bible-compare-popover__label">
                  {t("dock.compare.passageNumber", "Passage {{number}}", { number: index + 1 })}
                </span>
                {drafts.length > 2 && (
                  <button
                    type="button"
                    className="dock-bible-compare-popover__remove"
                    onClick={() => onRemovePassage(draft.id)}
                    disabled={!compareEnabled}
                    aria-label={t("dock.compare.removePassage", "Remove passage")}
                    title={t("dock.compare.removePassage", "Remove passage")}
                  >
                    <Icon name="close" size={12} />
                  </button>
                )}
              </div>
              <input
                className="dock-input dock-bible-compare-popover__input"
                value={draft.reference}
                onChange={(event) => onDraftReferenceChange(draft.id, event.target.value)}
                onFocus={() => onActiveIndexChange(index)}
                placeholder={index === 0 ? tr("ui.john316") : tr("ui.hebrews415")}
                aria-label={t("dock.compare.referenceInput", "Passage {{number}} reference", { number: index + 1 })}
                disabled={!compareEnabled}
              />
              <DockCompactTranslationSelect
                value={draft.translation}
                options={availableTranslations}
                onChange={(value) => onDraftTranslationChange(draft.id, value)}
                disabled={!compareEnabled}
                ariaLabel={t("dock.compare.passageTranslation", "Passage {{number}} translation", { number: index + 1 })}
              />
              {hasInvalidReference && (
                <div className="dock-bible-compare-popover__field-error">
                  {t("dock.compare.invalidReference", "Enter a reference like John 3:16.")}
                </div>
              )}
              {preview?.loading && (
                <div className="dock-bible-compare-popover__hint">{t("common.loading")}</div>
              )}
              {preview?.error && (
                <div className="dock-bible-compare-popover__field-error">{preview.error}</div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className="dock-bible-compare-popover__send"
        onClick={onSendToObs}
        disabled={!canSendToObs}
        title={t("common.save", "Save")}
      >
        <Icon name="check" size={15} />
        {t("common.save", "Save")}
      </button>
    </>
  );
}
