/**
 * TextSlideTools.tsx — the "Lines per slide" row and the Translate button for songs and notes.
 *
 * The same two tools the Dock has. Lines: Original keeps the slides as written; 1–6 re-splits any
 * slide that is longer. Translate: the Dock's own translation panel (pick a language, show both or
 * only the translation, choose which comes first).
 */
import { useTranslation } from "react-i18next";
import DockTranslationControls, { type DockTranslationValue } from "../../dock/components/DockTranslationControls";
import { MAX_STUDIO_LINES } from "../studioTextLayout";
import "./TextSlideTools.css";

interface Props {
  /** 0 = Original. */
  lines: number;
  onLines: (lines: number) => void;
  /** The slides as they will be translated (after lines are applied). */
  sections: { id: string; text: string }[];
  translation: DockTranslationValue | null;
  onTranslation: (value: DockTranslationValue | null) => void;
}

export default function TextSlideTools({ lines, onLines, sections, translation, onTranslation }: Props) {
  const { t: tr } = useTranslation();
  const counts = Array.from({ length: MAX_STUDIO_LINES }, (_, i) => i + 1);
  return (
    // "dock-root" makes the translation panel keep its pop-up menus inside this box (where the colours are defined).
    <div className="st-texttools dock-root" role="group" aria-label={tr("ui.slideLayout2")}>
      <label className="st-minisel" title={tr("ui.howManyLinesGoOnEachSlide")}>
        <span className="st-minisel__long">{tr("ui.linesPerSlide")}</span><span className="st-minisel__short">{tr("ui.lines2")}</span>
        <select value={lines} onChange={(e) => onLines(Number(e.target.value))} aria-label={tr("ui.linesPerSlide")}>
          <option value={0}>{tr("ui.original")}</option>
          {counts.map((n) => <option key={n} value={n}>{tr("ui.nLines", { count: n })}</option>)}
        </select>
      </label>
      <DockTranslationControls compact compactLabel sections={sections} value={translation} onChange={onTranslation} />
    </div>
  );
}
