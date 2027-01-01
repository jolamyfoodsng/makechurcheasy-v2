/**
 * QuickEdits.tsx — the panel that opens under the screens: Text, Background and Theme, so the
 * operator never scrolls away from Preview and Live to change how the words look.
 */
import { useTranslation } from "react-i18next";
import { useState, type ReactNode } from "react";
import { Image as ImageIcon, Palette, Type, X } from "../../components/icons/NativeIcons";
import { TEXT_BACKGROUNDS } from "../textLook";

type Tab = "text" | "background" | "theme";

interface Props {
  text: ReactNode;
  theme: ReactNode;
  /** "theme" = the theme's own background. */
  background: string;
  onBackground: (id: string) => void;
  onClose: () => void;
}

export default function QuickEdits({ text, theme, background, onBackground, onClose }: Props) {
  const { t: tr } = useTranslation();
  const [tab, setTab] = useState<Tab>("text");
  const tabs = [
    { id: "text" as const, label: tr("ui.text"), icon: <Type size={14} /> },
    { id: "background" as const, label: tr("ui.background"), icon: <ImageIcon size={14} /> },
    { id: "theme" as const, label: tr("ui.theme"), icon: <Palette size={14} /> },
  ];
  return (
    <section className="st2-panel st2-quick" aria-label={tr("ui.quickEdits")}>
      <header className="st2-panel__head">
        <strong>{tr("ui.quickEdits")}</strong>
        <div className="st2-seg" role="tablist" aria-label={tr("ui.quickEdits")}>
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "is-on" : ""} onClick={() => setTab(t.id)}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="st-iconbtn st-iconbtn--sm" onClick={onClose} aria-label={tr("ui.closeQuickEdits")} title={tr("ui.close")}><X size={14} /></button>
      </header>
      <div className="st2-quick__body">
        {tab === "text" && (text ?? <div className="st-empty">{tr("ui.pickAVerseSongOrNoteTo")}</div>)}
        {tab === "background" && (
          <div className="st2-bgs" role="listbox" aria-label={tr("ui.background")}>
            {TEXT_BACKGROUNDS.map((preset) => (
              <button key={preset.id} type="button" role="option" aria-selected={background === preset.id} className={background === preset.id ? "is-on" : ""} onClick={() => onBackground(preset.id)}>
                <i style={{ background: preset.from === preset.to ? preset.from : `linear-gradient(135deg, ${preset.from}, ${preset.to})` }} />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        )}
        {tab === "theme" && (theme ?? <div className="st-empty">{tr("ui.themesApplyToBibleSongsAndNotes")}</div>)}
      </div>
    </section>
  );
}
