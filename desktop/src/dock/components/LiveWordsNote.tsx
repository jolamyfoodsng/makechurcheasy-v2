/**
 * LiveWordsNote.tsx — on a Multi-View card: which Dock tab fills the words on this screen.
 * They are not typed on the card, so without this nobody knows where they come from.
 */

import { useTranslation } from "react-i18next";
import type { FieldSource } from "../../multiview/screens/screenModel";
import DockIcon from "../DockIcon";
import { DOCK_TABS } from "../dockTypes";

export default function LiveWordsNote({ sources }: { sources: FieldSource[] }) {
  const { t } = useTranslation();
  if (!sources.length) return null;
  const note = (source: FieldSource): string => {
    const tab = DOCK_TABS.find((entry) => entry.id === (source === "bible" ? "bible" : "worship"))?.label;
    if (source === "bible") return t("multiview.liveFrom.bible", "Go to {{tab}}. Any verse you click there shows here.", { tab });
    if (source === "worship") return t("multiview.liveFrom.worship", "Go to {{tab}}. Any lyrics you click there show here.", { tab });
    return t("multiview.liveFrom.notes", "Go to {{tab}}. Any note you click there shows here.", { tab });
  };
  return (
    <div className="dock-mv-live-note">
      {sources.map((source) => (
        <p key={source}>
          <DockIcon name={source === "bible" ? "menu_book" : source === "worship" ? "music_note" : "text_fields"} size={16} />
          <span>{note(source)}</span>
        </p>
      ))}
    </div>
  );
}
