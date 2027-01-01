/** HistoryPanel.tsx — earlier versions of this screen, newest first. */

import { useTranslation } from "react-i18next";
import { History } from "./icons";
import ScreenStage from "../screens/ScreenStage";
import type { ScreenVersion } from "../screens/screenHistory";

export const versionTime = (at: string, language: string) => new Date(at).toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" });

export default function HistoryPanel({ versions, viewing, onView }: { versions: ScreenVersion[]; viewing: ScreenVersion | null; onView: (version: ScreenVersion | null) => void }) {
  const { t, i18n } = useTranslation();
  const day = (at: string) => {
    const date = new Date(at), today = new Date(), yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return t("multiviewBuilder.today", "Today");
    if (date.toDateString() === yesterday.toDateString()) return t("multiviewBuilder.yesterday", "Yesterday");
    return date.toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long" });
  };
  const kinds = { saved: t("multiviewBuilder.savedVersion", "Saved"), auto: t("multiviewBuilder.autosaved", "Autosaved"), before: t("multiviewBuilder.beforeChange", "Before layout change") };
  return (
    <div className="mve-history">
      <h2 className="mve-head"><History size={22} /><span>{t("multiviewBuilder.versionHistory", "Version history")}</span></h2>
      {!versions.length && <p className="mve-note">{t("multiviewBuilder.noHistory", "Versions show here as you work. Your screen saves itself.")}</p>}
      <ol>
        {versions.map((version, index) => (
          <li key={version.at}>
            {(index === 0 || day(version.at) !== day(versions[index - 1].at)) && <h3>{day(version.at)}</h3>}
            <button type="button" aria-pressed={viewing ? viewing.at === version.at : index === 0} onClick={() => onView(index === 0 ? null : version)}>
              <i aria-hidden="true" />
              <span><b>{versionTime(version.at, i18n.language)}</b><small>{index === 0 ? t("multiviewBuilder.currentVersion", "Current version") : kinds[version.kind]}</small></span>
              <span className="mve-history__picture" aria-hidden="true"><ScreenStage items={version.items} groups={version.groups} /></span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
