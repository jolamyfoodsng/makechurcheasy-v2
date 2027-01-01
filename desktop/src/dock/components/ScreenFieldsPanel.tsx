/**
 * ScreenFieldsPanel.tsx — on a Multi-View card that shows a screen from the app: type the words of
 * the church's own fields, and step through lyrics that are longer than the screen's space for them.
 */

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { packetWords, type LiveWords } from "../../multiview/screens/livePacket";
import {
  CUSTOM_FIELDS_KEY, customFieldId, FIELD_VALUES_KEY, fieldsOnScreen, loadCustomFields, loadFieldWords, missingFields, publishLyricPart, saveFieldWords,
  type CustomField,
} from "../../multiview/screens/screenFields";
import type { MultiviewScreen } from "../../multiview/screens/screenModel";
import { lyricParts, splitsLyrics } from "../../multiview/screens/screenWords";
import { reloadNativeDockSettings } from "../../services/localDockSettings";
import DockIcon from "../DockIcon";
import { overlayBridge } from "../dockOverlayBridge";

export default function ScreenFieldsPanel({ screen }: { screen: MultiviewScreen }) {
  const { t } = useTranslation();
  const [fields, setFields] = useState<CustomField[]>([]);
  const [saved, setSaved] = useState<LiveWords>({});
  const [draft, setDraft] = useState<LiveWords>({});
  const [failed, setFailed] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [part, setPart] = useState(0);
  const shown = useMemo(() => fieldsOnScreen(screen.items, fields), [screen.items, fields]);
  const longest = screen.items.find((item) => item.kind === "field" && splitsLyrics(item));
  const parts = longest?.kind === "field" ? lyricParts(lyrics, longest.maxLines).length : 1;

  useEffect(() => {
    let gone = false;
    void (async () => {
      await reloadNativeDockSettings([CUSTOM_FIELDS_KEY, FIELD_VALUES_KEY]).catch(() => undefined);
      const [nextFields, words] = await Promise.all([loadCustomFields(), loadFieldWords()]);
      if (gone) return;
      setFields(nextFields);
      setSaved(words);
    })();
    return () => { gone = true; };
  }, [screen]);

  const splits = Boolean(longest);
  useEffect(() => {
    if (!splits) return;
    return overlayBridge.follow("worship", (packet) => {
      const words = packetWords("worship", (packet.data ?? {}) as Record<string, unknown>);
      if (words) { setLyrics(words["worship-lyrics"] ?? ""); setPart(0); }
    });
  }, [splits]);

  const words = { ...saved, ...draft };
  const changed = Object.entries(draft).some(([id, value]) => value !== (saved[id as keyof LiveWords] ?? ""));

  const update = async () => {
    const missing = missingFields(screen.items, fields, words);
    if (missing.length) { setFailed(t("multiview.fieldRequired", "Fill in {{name}} first.", { name: missing.join(", ") })); return; }
    try {
      // Another screen's words may have changed since this card opened.
      const next = { ...await loadFieldWords(), ...draft };
      await saveFieldWords(next);
      setSaved(next);
      setDraft({});
      setFailed("");
    } catch {
      setFailed(t("multiview.fieldsFailed", "The words were not updated. Please try again."));
    }
  };

  const step = (by: 1 | -1) => {
    const next = Math.min(parts - 1, Math.max(0, part + by));
    setPart(next);
    publishLyricPart(lyrics, next);
  };

  return (
    <>
      {parts > 1 && (
        <div className="dock-mv-fields__parts">
          <span>{t("multiview.lyricPart", "Lyrics: part {{part}} of {{parts}}", { part: part + 1, parts })}</span>
          <button type="button" className="dock-mv-quick__small" disabled={part === 0} onClick={() => step(-1)} aria-label={t("multiview.previousPart", "Previous part")} title={t("multiview.previousPart", "Previous part")}><DockIcon name="chevron_left" size={16} /></button>
          <button type="button" className="dock-mv-quick__small" disabled={part >= parts - 1} onClick={() => step(1)} aria-label={t("multiview.nextPart", "Next part")} title={t("multiview.nextPart", "Next part")}><DockIcon name="chevron_right" size={16} /></button>
        </div>
      )}
      {shown.length > 0 && (
        <form className="dock-mv-fields" onSubmit={(event) => { event.preventDefault(); void update(); }}>
          <div className="dock-mv-section-head"><span>{t("multiview.fields", "Words on this screen")}</span></div>
          {shown.map((field) => {
            const id = customFieldId(field);
            const common = {
              value: words[id] ?? "", placeholder: field.sample, maxLength: 400, required: false,
              onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [id]: event.target.value }),
            };
            return (
              <label key={field.id} className="dock-mv-fields__field">
                <span>{field.name}{field.required && " *"}</span>
                {field.type === "long" ? <textarea rows={2} {...common} /> : <input type="text" inputMode={field.type === "number" ? "numeric" : undefined} {...common} />}
                {field.helper && <small>{field.helper}</small>}
              </label>
            );
          })}
          {failed && <span className="dock-mv-fields__error" role="alert">{failed}</span>}
          <button type="submit" className="dock-mv-fields__update" disabled={!changed}>{t("multiview.updateFields", "Update on screen")}</button>
        </form>
      )}
    </>
  );
}
