/** LivePreview.tsx — tries the screen with real words, then puts it in OBS. What is live never changes from here. */

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getInstalledTranslationsFast } from "../../bible/bibleDb";
import { getVerse, resolveBookName } from "../../bible/bibleData";
import type { BibleTranslation } from "../../bible/types";
import { ArrowLeft, BookOpen, Layers, Play, Video } from "./icons";
import type { LiveWords } from "../screens/livePacket";
import { fieldInfo, isCustomField, itemLabel, type CameraItem, type FieldId, type FieldItem, type ScreenDesign } from "../screens/screenModel";
import ScreenStage, { type CameraShot } from "../screens/ScreenStage";
import { Choice } from "./controls";
import { fieldName } from "./fieldChoices";

/** The words each field starts with. */
export function startWords(design: ScreenDesign): LiveWords {
  return Object.fromEntries(design.items.filter((item): item is FieldItem => item.kind === "field").map((item) => [item.field, item.sample ?? fieldInfo(item).sample]));
}

const REFERENCE = /^\s*(.+?)\s+(\d{1,3})\s*[:.\s]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*$/;

async function findWords(reference: string, version: string): Promise<{ reference: string; text: string } | null> {
  const match = REFERENCE.exec(reference);
  const book = match && resolveBookName(match[1]);
  if (!match || !book) return null;
  const [chapter, from] = [Number(match[2]), Number(match[3])];
  const to = Math.min(Math.max(from, Number(match[4] ?? from)), from + 9);
  const verses = [];
  for (let verse = from; verse <= to; verse += 1) {
    const found = await getVerse(book, chapter, verse, version as BibleTranslation);
    if (found) verses.push(found);
  }
  if (!verses.length) return null;
  const last = verses[verses.length - 1].verse;
  return { reference: `${book} ${chapter}:${from}${last > from ? `–${last}` : ""}`, text: verses.map((verse) => verse.text).join(" ") };
}

export function PreviewStage({ design, words, shots, connected, sending, sent, onBack, onSend }: {
  design: ScreenDesign; words: LiveWords; shots: Record<string, CameraShot>; connected: boolean; sending: boolean; sent: string; onBack: () => void; onSend: () => void;
}) {
  const { t } = useTranslation();
  return (
    <main className="mve-live-view">
      <header>
        <h2>{t("multiviewBuilder.livePreview", "Live preview")}</h2>
        <span className={`mve-badge${connected ? " mve-badge--on" : ""}`}>{connected ? t("multiviewBuilder.obsOn", "OBS connected") : t("multiviewBuilder.obsOff", "OBS is not connected")}</span>
        <button type="button" className="app-btn" onClick={onBack}><ArrowLeft size={16} />{t("multiviewBuilder.backToEditor", "Back to editor")}</button>
      </header>
      <div className="mve-live-view__screen">
        <p className="mve-badge mve-badge--wait">{t("multiviewBuilder.previewOnly", "Preview only")}</p>
        <ScreenStage moving items={design.items} groups={design.groups} words={words} shots={shots} />
      </div>
      <p role="status">{sent || t("multiviewBuilder.liveSame", "Your live output has not changed.")}</p>
      <button type="button" className="app-btn app-btn--primary mve-big" disabled={!connected || sending || !design.items.length} onClick={onSend}><Play size={18} />{sending ? t("multiviewBuilder.sending", "Sending…") : t("multiviewBuilder.sendToObs", "Send to OBS")}</button>
    </main>
  );
}

export function TestContent({ design, words, setWords, scenes, inputs, onCamera }: {
  design: ScreenDesign; words: LiveWords; setWords: (change: (words: LiveWords) => LiveWords) => void; scenes: string[]; inputs: string[]; onCamera: (id: string, scene: string) => void;
}) {
  const { t } = useTranslation();
  const fields = [...new Map(design.items.filter((item): item is FieldItem => item.kind === "field").map((item) => [item.field, item])).values()];
  const cameras = design.items.filter((item): item is CameraItem => item.kind === "camera");
  const hasBible = fields.some((item) => item.field.startsWith("bible-"));
  const [versions, setVersions] = useState<string[]>([]);
  const [version, setVersion] = useState("KJV");
  const [reference, setReference] = useState(() => words["bible-reference"] ?? (words["bible-reference-version"] ?? "").replace(/\s*\(.*\)$/, ""));
  const [missing, setMissing] = useState(false);
  const asked = useRef(0);

  useEffect(() => {
    if (!hasBible) return;
    let gone = false;
    void getInstalledTranslationsFast().then((list) => {
      const names = list.map((entry) => entry.abbr).filter(Boolean);
      if (gone || !names.length) return;
      setVersions(names);
      setVersion((current) => (names.includes(current) ? current : names[0]));
    }, () => undefined);
    return () => { gone = true; };
  }, [hasBible]);

  const look = async (nextReference: string, nextVersion: string) => {
    const turn = asked.current += 1;
    const found = nextReference.trim() ? await findWords(nextReference, nextVersion).catch(() => null) : null;
    if (turn !== asked.current) return;
    setMissing(Boolean(nextReference.trim()) && !found);
    if (!found && nextReference.trim()) return;
    if (found) setReference(found.reference);
    const shown = found?.reference ?? "";
    setWords((current) => ({
      ...current, "bible-text": found?.text ?? "", "bible-reference": shown, "bible-version": shown && nextVersion, "bible-reference-version": shown && `${shown} (${nextVersion})`,
    }));
  };

  const box = (field: FieldId, label: string, long: boolean) => (
    <label key={field} className="mve-text">
      <span>{label}</span>
      {long
        ? <textarea rows={4} value={words[field] ?? ""} onChange={(event) => { const { value } = event.target; setWords((current) => ({ ...current, [field]: value })); }} />
        : <input type="text" value={words[field] ?? ""} onChange={(event) => { const { value } = event.target; setWords((current) => ({ ...current, [field]: value })); }} />}
    </label>
  );

  return (
    <aside className="mve-side mve-side--right" aria-label={t("multiviewBuilder.testContent", "Test content")}>
      <div className="mve-panel">
        <h2 className="mve-head"><Layers size={22} /><span>{t("multiviewBuilder.testContent", "Test content")}</span></h2>
        {hasBible && (
          <>
            <label className="mve-choice">
              <span>{t("multiviewBuilder.bibleReference", "Bible reference")}</span>
              <span className="mve-choice__box mve-choice__box--icon"><BookOpen size={16} /><input
                type="text" value={reference} placeholder="Psalm 23:1" onChange={(event) => { setReference(event.target.value); setMissing(false); }}
                onBlur={() => void look(reference, version)} onKeyDown={(event) => { if (event.key === "Enter") void look(reference, version); }}
              /></span>
            </label>
            {missing && <p className="mve-error" role="alert">{t("multiviewBuilder.verseMissing", "This verse was not found. Try “Psalm 23:1”.")}</p>}
            <Choice label={t("multiviewBuilder.field.bible-version", "Version")} value={version} options={(versions.length ? versions : [version]).map((name) => ({ id: name, label: name }))} onChange={(next) => { setVersion(next); void look(reference, next); }} />
            {box("bible-text", fieldName(t, "bible-text"), true)}
          </>
        )}
        {fields.filter((item) => !item.field.startsWith("bible-")).map((item) => box(item.field, isCustomField(item.field) ? itemLabel(item) : fieldName(t, item.field), /text|lyrics/.test(item.field)))}
        {cameras.length > 0 && <div className="mve-rule" />}
        {cameras.map((camera, index) => (
          <Choice
            key={camera.id} icon={<Video size={16} />} value={camera.scene} onChange={(scene) => onCamera(camera.id, scene)}
            label={cameras.length > 1 ? `${itemLabel(camera)} ${index + 1}` : itemLabel(camera)}
            options={[{ id: "", label: t("multiviewBuilder.chooseCamera", "Choose a camera") }, ...[...new Set([camera.scene, ...scenes, ...inputs])].filter(Boolean).map((name) => ({ id: name, label: name }))]}
          />
        ))}
      </div>
    </aside>
  );
}
