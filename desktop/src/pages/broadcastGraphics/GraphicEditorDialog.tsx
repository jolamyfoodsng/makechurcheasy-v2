/**
 * The Customize / Edit window: words, colours and starting position on one side, a preview on the
 * other. The preview holds still and swaps the new words in while the person types.
 */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LargeDialog from "../../components/LargeDialog";
import ModalDialog from "../../components/ModalDialog";
import TextStyleControls from "../../components/TextStyleControls";
import { AlertTriangle, RotateCcw, Undo2 } from "../../components/icons/NativeIcons";
import GivingBankFields, { hasGivingBankFields, isGivingBankFieldKey } from "../../dock/components/GivingBankFields";
import { buildThemePreviewBody, buildThemePreviewHtml, isKineticObsTheme, obsPreviewSandbox, type BroadcastTheme } from "../../lowerthirds/broadcastPreviewHtml";
import { applyChurchDefaults, churchAwareDefaults, type ChurchThemeLike } from "../../lowerthirds/churchDefaults";
import { describeField } from "../../lowerthirds/fieldGuide";
import { looksLikeLongTextField } from "../../lowerthirds/graphicPackages";
import { speakerValuesFor } from "../../lowerthirds/speakerFill";
import { isSpeakerTheme } from "../../lowerthirds/speakerThemeUtils";
import { textStyleCapabilityFor, textStyleKey } from "../../lowerthirds/textStyle";
import { LT_POSITIONS, LT_POSITION_LABELS, type LowerThirdTheme } from "../../lowerthirds/types";
import { MV_SETTINGS_UPDATED_EVENT } from "../../multiview/mvStore";
import { buildSpeakerRoleMap, getMinistryData, refreshMinistry } from "../../services/ministryStore";
import { AnimateButtons, ShowLiveSteps } from "./GraphicDialogs";
import { readImageForGraphic, type GraphicCategory } from "./graphicLibrary";

export interface GraphicDraft {
  template: BroadcastTheme;
  /** Set when a saved graphic is being edited. */
  savedId?: string;
  name: string;
  category: GraphicCategory;
  displayType: "lower-third" | "fullscreen" | "overlay";
  variables: Record<string, string>;
  accentColor: string;
  backgroundColor: string;
  fontScale: number;
  position: string;
  speed: string;
}

interface FieldDef {
  key: string;
  label: string;
  type: string;
  defaultValue: string;
  placeholder: string;
  multiline: boolean;
  maxLength?: number;
  options: { label: string; value: string }[];
}

function fieldsOf(template: BroadcastTheme): FieldDef[] {
  return ((template.variables ?? []) as unknown as Record<string, unknown>[]).map((v) => ({
    key: String(v.key),
    label: String(v.label || v.key),
    type: String(v.type || "text"),
    defaultValue: String(v.defaultValue ?? ""),
    placeholder: String(v.placeholder || ""),
    multiline: v.multiline === true,
    maxLength: typeof v.maxLength === "number" ? v.maxLength : undefined,
    options: Array.isArray(v.options) ? (v.options as FieldDef["options"]) : [],
  }));
}

const PREVIEW_DELAY_MS = 250;

interface EditorProps {
  initial: GraphicDraft;
  /** The graphic being edited is already in the Dock. */
  inDock: boolean;
  saving: boolean;
  onSave: (draft: GraphicDraft, addToDock: boolean) => void;
  onClose: () => void;
  onProblem: (message: string) => void;
}

export default function GraphicEditorDialog({ initial, inDock, saving, onSave, onClose, onProblem }: EditorProps) {
  const { t: tr } = useTranslation();
  const [draft, setDraft] = useState(initial);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  /** The words before "Use my church info" or "Reset all". */
  const [undoValues, setUndoValues] = useState<Record<string, string> | null>(null);
  const openedAs = useRef(JSON.stringify(initial));
  const { template } = draft;
  const church = template as unknown as ChurchThemeLike;
  const fields = useMemo(() => fieldsOf(template), [template]);
  const hasBanks = hasGivingBankFields(fields.map((f) => f.key));
  const colours = fields.filter((f) => f.type === "color" && f.key !== "kxColor");
  const hasAccent = fields.some((f) => f.key === "kxColor");

  const setValues = useCallback((patch: Record<string, string>) => {
    setDraft((prev) => ({ ...prev, variables: { ...prev.variables, ...patch } }));
  }, []);

  const requestClose = () => {
    if (saving) return;
    if (JSON.stringify(draft) !== openedAs.current) setConfirmDiscard(true);
    else onClose();
  };

  // ── Church profile ──
  const [speakers, setSpeakers] = useState(() => getMinistryData().speakers.filter((s) => s.name.trim()));
  const [ministry, setMinistry] = useState(getMinistryData);
  useEffect(() => {
    const reload = () => {
      refreshMinistry();
      setMinistry(getMinistryData());
      setSpeakers(getMinistryData().speakers.filter((s) => s.name.trim()));
    };
    window.addEventListener(MV_SETTINGS_UPDATED_EVENT, reload);
    return () => window.removeEventListener(MV_SETTINGS_UPDATED_EVENT, reload);
  }, []);
  const defaults = useMemo(() => churchAwareDefaults(church, ministry), [church, ministry]);

  const pickSpeaker = (index: number) => {
    const speaker = speakers[index];
    if (!speaker) return;
    const role = speaker.role || buildSpeakerRoleMap().get(speaker.name.trim().toLowerCase()) || "";
    setValues(speakerValuesFor((template.variables ?? []) as unknown as Parameters<typeof speakerValuesFor>[0], speaker, getMinistryData().churchName || "", role));
  };

  const fillChurchInfo = () => {
    refreshMinistry();
    const info = getMinistryData();
    const known = [info.churchName, info.mainPastorName, info.website, info.phone, info.email, info.address].some((v) => (v ?? "").trim())
      || Object.keys(info.socials ?? {}).length > 0;
    if (!known) {
      onProblem(i18n.t("ui.yourChurchProfileIsEmptyFillIt"));
      return;
    }
    setUndoValues(draft.variables);
    setValues(applyChurchDefaults(church, draft.variables, info, { onlyUntouched: false }));
  };

  const resetAllText = () => {
    setUndoValues(draft.variables);
    setValues(Object.fromEntries(fields
      .filter((f) => !f.key.startsWith("kx") && (f.type === "text" || f.type === "list"))
      .map((f) => [f.key, defaults[f.key] ?? f.defaultValue])));
  };

  // ── Preview ──
  const frameRef = useRef<HTMLIFrameElement>(null);
  const live = isKineticObsTheme(template);
  const [settled, setSettled] = useState({ variables: initial.variables, position: initial.position });
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled({ variables: draft.variables, position: draft.position }), PREVIEW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [draft.variables, draft.position]);
  const build = (values: Record<string, string>, position: string) => buildThemePreviewHtml(template, {
    startHeld: true,
    customVariables: values,
    position,
    backdrop: draft.backgroundColor === "transparent" ? undefined : draft.backgroundColor,
  });
  // Motion designs load once and then take new words by message; plain HTML ones are rebuilt.
  const [firstHtml] = useState(() => build(initial.variables, initial.position));
  const html = live ? firstHtml : build(settled.variables, settled.position);
  const sendDraft = useCallback(() => {
    if (!live) return;
    frameRef.current?.contentWindow?.postMessage({
      type: "mce-kx-update",
      html: buildThemePreviewBody(template, settled.variables),
      position: settled.position,
    }, "*");
  }, [live, template, settled]);
  const firstSend = useRef(true);
  useEffect(() => {
    if (firstSend.current) { firstSend.current = false; return; }
    sendDraft();
  }, [sendDraft]);

  const renderField = (field: FieldDef) => {
    const { key, label, type, options } = field;
    // The giving board's bank fields have their own rows. Speed, size and hold are set in the Dock.
    if (key.startsWith("kx") || type === "color" || (hasBanks && isGivingBankFieldKey(key))) return null;
    const id = `bg-field-${key}`;
    const value = draft.variables[key] ?? "";
    const set = (next: string) => setValues({ [key]: next });

    if (type === "select" && options.length) {
      return (
        <div key={key} className="bg-form-group">
          <label className="bg-form-group__label" htmlFor={id}>{label}</label>
          <select id={id} className="bg-form-group__select" value={value} onChange={(e) => set(e.target.value)}>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      );
    }

    if (type === "list" && options.length) {
      // Pick several (e.g. social icons): stored as a comma list, in the order picked.
      const picked = value.split(/[\s,]+/).filter(Boolean);
      return (
        <div key={key} className="bg-form-group" role="group" aria-labelledby={id}>
          <span id={id} className="bg-form-group__label">{label.replace(/\s*\(comma list\)/i, "")}</span>
          <div className="bg-chips">
            {options.map((o) => {
              const on = picked.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  className={`bg-chip${on ? " bg-chip--on" : ""}`}
                  aria-pressed={on}
                  onClick={() => set((on ? picked.filter((p) => p !== o.value) : [...picked, o.value]).join(","))}
                >
                  {on ? `${picked.indexOf(o.value) + 1}. ` : ""}{o.label}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (type === "image") {
      return (
        <div key={key} className="bg-form-group" role="group" aria-labelledby={id}>
          <span id={id} className="bg-form-group__label">{label}</span>
          <div className="bg-image-field">
            <div className="bg-image-field__thumb">{value ? <img src={value} alt="" /> : tr("ui.churchLogo")}</div>
            <label className="app-btn bg-file-btn">
              {tr("ui.upload")}
              <input
                type="file"
                accept="image/*"
                aria-label={tr("ui.upload2", { label })}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void readImageForGraphic(file).then(set).catch(() => onProblem(i18n.t("ui.couldnTReadThatPictureTryAnother")));
                }}
              />
            </label>
            {value && <button type="button" className="app-btn" onClick={() => set("")}>{tr("ui.remove")}</button>}
          </div>
          <span className="bg-form-group__hint">{tr("ui.leaveItEmptyToUseYourChurch")}</span>
        </div>
      );
    }

    const guide = describeField({ key, label, type });
    const original = defaults[key] ?? field.defaultValue;
    const long = field.multiline || looksLikeLongTextField(key, label) || value.length > 60;
    const common = {
      id,
      className: "bg-form-group__input",
      value,
      placeholder: field.placeholder,
      maxLength: field.maxLength,
      "aria-describedby": guide.hint ? `${id}-hint` : undefined,
    };
    return (
      <div key={key} className="bg-form-group">
        <div className="bg-field-head">
          <label className="bg-form-group__label" htmlFor={id}>{guide.heading}</label>
          {value !== original && (
            <button type="button" className="bg-text-btn" onClick={() => set(original)} aria-label={tr("ui.reset2", { heading: guide.heading })}>
              <RotateCcw size={12} />{tr("ui.reset")}
            </button>
          )}
        </div>
        {guide.hint && <span id={`${id}-hint`} className="bg-form-group__hint">{guide.hint}</span>}
        {long
          ? <textarea {...common} rows={5} onChange={(e) => set(e.target.value)} />
          : <input {...common} type="text" onChange={(e) => set(e.target.value)} />}
        <TextStyleControls
          value={draft.variables[textStyleKey(key)]}
          capability={textStyleCapabilityFor(template)}
          onChange={(next) => setValues({ [textStyleKey(key)]: next })}
        />
      </div>
    );
  };

  const colourField = (key: string, label: string, value: string, set: (next: string) => void) => (
    <div key={key} className="bg-form-group">
      <label className="bg-form-group__label" htmlFor={`bg-colour-${key}`}>{label}</label>
      <div className="bg-colour-row">
        <input
          type="color"
          className="bg-colour-row__swatch"
          aria-label={tr("ui.pickAColor", { label })}
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"}
          onChange={(e) => set(e.target.value)}
        />
        <input id={`bg-colour-${key}`} type="text" className="bg-form-group__input" value={value} onChange={(e) => set(e.target.value)} />
      </div>
    </div>
  );

  return (
    <>
      <LargeDialog
        title={draft.savedId ? tr("ui.editGraphic") : tr("ui.customizeGraphic")}
        subtitle={tr("ui.design2", { name: template.name })}
        width={1180}
        tall
        closeOnBackdrop={false}
        onClose={requestClose}
        bodyClassName="bg-editor"
        footer={
          <>
            <button type="button" className="app-btn" onClick={requestClose} disabled={saving}>{tr("ui.cancel")}</button>
            {inDock ? (
              <button type="button" className="app-btn app-btn--primary" onClick={() => onSave(draft, true)} disabled={saving}>
                {saving ? tr("ui.saving") : tr("ui.saveChanges")}
              </button>
            ) : (
              <>
                <button type="button" className="app-btn" onClick={() => onSave(draft, false)} disabled={saving}>
                  {draft.savedId ? tr("ui.saveChanges") : tr("ui.saveToMyGraphics2")}
                </button>
                <button type="button" className="app-btn app-btn--primary" onClick={() => onSave(draft, true)} disabled={saving}>
                  {saving ? tr("ui.saving") : tr("ui.saveAddToDock")}
                </button>
              </>
            )}
          </>
        }
      >
        <div className="bg-editor__form">
          <div className="bg-form-group">
            <label className="bg-form-group__label" htmlFor="bg-graphic-name">{tr("ui.graphicName")}</label>
            <input
              id="bg-graphic-name"
              type="text"
              className="bg-form-group__input"
              value={draft.name}
              placeholder={tr("ui.eGSundaySpeaker")}
              onChange={(e) => { const name = e.target.value; setDraft((prev) => ({ ...prev, name })); }}
            />
          </div>

          <div className="bg-section-head">
            <h3>{tr("ui.words")}</h3>
            {undoValues && (
              <button type="button" className="bg-text-btn" onClick={() => { setDraft((prev) => ({ ...prev, variables: undoValues })); setUndoValues(null); }}>
                <Undo2 size={12} />{tr("ui.undo")}
              </button>
            )}
            <button type="button" className="bg-text-btn" onClick={fillChurchInfo}>{tr("ui.useMyChurchInfo")}</button>
            <button type="button" className="bg-text-btn" onClick={resetAllText}>{tr("ui.resetAll")}</button>
          </div>

          {speakers.length > 0 && isSpeakerTheme(template as unknown as LowerThirdTheme) && (
            <div className="bg-form-group">
              <label className="bg-form-group__label" htmlFor="bg-speaker-pick">{tr("ui.pastorSpeaker")}</label>
              <select
                id="bg-speaker-pick"
                className="bg-form-group__select"
                defaultValue=""
                onChange={(e) => { if (e.target.value !== "") pickSpeaker(Number(e.target.value)); }}
              >
                <option value="">{tr("ui.chooseFromYourChurchProfile")}</option>
                {speakers.map((speaker, i) => (
                  <option key={`${speaker.name}-${i}`} value={i}>
                    {speaker.name}{speaker.role ? `, ${speaker.role}` : ""}{speaker.isMain ? ` ${tr("ui.mainPastor")}` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {hasBanks && (
            <GivingBankFields
              variant="app"
              values={draft.variables}
              defaults={Object.fromEntries(fields.map((f) => [f.key, f.defaultValue]))}
              onChange={setValues}
            />
          )}

          {fields.map(renderField)}

          {(colours.length > 0 || hasAccent) && <div className="bg-section-head"><h3>{tr("ui.colors")}</h3></div>}
          {colours.map((f) => colourField(f.key, f.label, draft.variables[f.key] || f.defaultValue || "#000000", (next) => setValues({ [f.key]: next })))}
          {hasAccent && colourField("kxColor", i18n.t("ui.accentColor"), draft.accentColor, (next) => setDraft((prev) => ({
            ...prev, accentColor: next, variables: { ...prev.variables, kxColor: next },
          })))}

          <div className="bg-section-head"><h3>{tr("ui.startingPosition")}</h3></div>
          <div className="bg-form-group">
            <label className="bg-form-group__label" htmlFor="bg-position">{tr("ui.whereItAppearsOnScreen")}</label>
            <select
              id="bg-position"
              className="bg-form-group__select"
              value={draft.position}
              aria-describedby="bg-position-hint"
              onChange={(e) => { const position = e.target.value; setDraft((prev) => ({ ...prev, position })); }}
            >
              {LT_POSITIONS.map((p) => <option key={p} value={p}>{LT_POSITION_LABELS[p]}</option>)}
            </select>
            <span id="bg-position-hint" className="bg-form-group__hint">{tr("ui.youCanMoveItLaterInThe")}</span>
          </div>

          <div className="bg-section-head"><h3>{tr("ui.showItLive")}</h3></div>
          <ShowLiveSteps name={draft.name.trim() || template.name} />
        </div>

        <div className="bg-editor__preview">
          <div className="bg-stage">
            {/* Sends the latest words again in case they changed while the preview was loading. */}
            <iframe ref={frameRef} srcDoc={html} sandbox={obsPreviewSandbox(template)} title={tr("ui.graphicPreview")} tabIndex={-1} onLoad={sendDraft} />
          </div>
          {live && <AnimateButtons post={(type) => frameRef.current?.contentWindow?.postMessage({ type }, "*")} />}
        </div>
      </LargeDialog>

      {confirmDiscard && (
        <ModalDialog
          tone="warning"
          icon={<AlertTriangle size={26} />}
          title={tr("ui.discardYourChanges")}
          onClose={() => setConfirmDiscard(false)}
          actions={[
            { label: tr("ui.keepEditing"), onClick: () => setConfirmDiscard(false), variant: "ghost", autoFocus: true },
            { label: tr("ui.discardChanges"), onClick: onClose, variant: "danger" },
          ]}
        >
          {tr("ui.whatYouChangedIn")}{draft.name.trim() || template.name}{tr("ui.hasnTBeenSaved")}
        </ModalDialog>
      )}
    </>
  );
}
