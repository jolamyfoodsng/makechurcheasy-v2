/** PropertiesPanel.tsx — settings for what is selected. Only what fits that kind of layer is shown. */

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowLeftRight, ArrowUpDown, BookOpen, Camera, CheckCircle, Circle, FileText, Image as ImageIcon, Info, Layers,
  Link, Move, Music, Pencil, Play, Plus, RefreshCw, RotateCcw, Scan, Square, Type, Upload, Video, VolumeX, Wand2, Zap,
} from "./icons";
import { AngledIcon, BurstIcon, CustomShapeIcon, DotsIcon, LineIcon, LoopIcon, maxPoints, RibbonIcon, RingIcon, SlantIcon, StarIcon, SwooshIcon, TornIcon, TriangleIcon } from "./shapeIcons";
import ScreenStage from "../screens/ScreenStage";
import { mediaBoxUrl } from "../screens/mediaUrl";
import {
  fieldInfo, FULL_BOX, isCustomField, itemLabel, keepOnScreen, WORD_FONTS,
  type Box, type CameraItem, type CameraMask, type CountdownLook, type FieldId, type FieldItem, type MediaBoxItem, type PanelItem, type PanelShape, type ScreenItem, type ShowWhen, type TextAlign, type TextItem, type WordFont,
} from "../screens/screenModel";
import { boundsOf, DEFAULT_POINTS, DEFAULT_SLANT } from "../screens/screenShapes";
import { reshape } from "../screens/screenLayers";
import { Choice, ColourBox, NumberBox, Section, Segmented, Slider, Toggle } from "./controls";
import { fieldChoices, fieldName } from "./fieldChoices";
import type { EditorTools } from "./tools";

const SOURCE_ICONS = { bible: BookOpen, worship: Music, notes: FileText, custom: Type };
const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];
const WEIGHT_NAMES: Record<number, string> = { 300: "Light", 400: "Regular", 500: "Medium", 600: "Semi-bold", 700: "Bold", 800: "Extra bold", 900: "Black" };

export function useWordOptions() {
  const { t } = useTranslation();
  return {
    fonts: (Object.keys(WORD_FONTS) as WordFont[]).map((id) => ({ id, label: id === "app" ? t("multiviewBuilder.fontNormal", "Normal") : WORD_FONTS[id] })),
    aligns: [
      { id: "left" as TextAlign, label: t("multiviewBuilder.alignTo.left", "Left"), icon: <AlignLeft size={18} /> },
      { id: "center" as TextAlign, label: t("multiviewBuilder.alignTo.center", "Centre"), icon: <AlignCenter size={18} /> },
      { id: "right" as TextAlign, label: t("multiviewBuilder.alignTo.right", "Right"), icon: <AlignRight size={18} /> },
    ],
  };
}

function Head({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <h2 className="mve-head">{icon}<span>{children}</span></h2>;
}

function Position({ tools, folded }: { tools: EditorTools; folded?: boolean }) {
  const { t } = useTranslation();
  const { editor, ids, selected, locked } = tools;
  const from = boundsOf(selected);
  const set = (key: keyof Box) => (value: number) => {
    const to = keepOnScreen({ ...from, [key]: value });
    const chosen = new Set(ids);
    editor.change({ ...editor.ref.current, items: editor.ref.current.items.map((item) => (chosen.has(item.id) ? reshape(item, from, to) : item)) }, `box:${key}`);
  };
  return (
    <Section title={t("multiviewBuilder.positionSize", "Position & size")} folded={folded}>
      <div className="mve-grid mve-grid--numbers">
        <NumberBox label="X" value={from.x} onChange={set("x")} disabled={locked} />
        <NumberBox label="Y" value={from.y} onChange={set("y")} disabled={locked} />
        <NumberBox label="W" value={from.width} onChange={set("width")} min={20} max={1920} disabled={locked} />
        <NumberBox label="H" value={from.height} onChange={set("height")} min={4} max={1080} disabled={locked} />
      </div>
      <Toggle label={t("multiviewBuilder.lockPosition", "Lock position")} checked={locked} onChange={tools.toggleLock} />
    </Section>
  );
}

function Visibility({ tools }: { tools: EditorTools }) {
  const { t } = useTranslation();
  const { group, item, custom, editor } = tools;
  const target = group ?? item;
  if (!target || (!group && item?.kind === "camera")) return null;
  const inGroup = !group && item?.groupId ? editor.design.groups?.find((entry) => entry.id === item.groupId) : undefined;
  const rule = target.showWhen ?? inGroup?.showWhen;
  const whole = Boolean(group || (!target.showWhen && inGroup?.showWhen));
  const set = (showWhen: ShowWhen | undefined, forGroup = whole) => {
    const { items, groups = [] } = editor.ref.current;
    const groupId = group?.id ?? inGroup?.id;
    editor.change({
      items: items.map((entry) => (!group && entry.id === item?.id ? { ...entry, showWhen: forGroup ? undefined : showWhen } as ScreenItem : entry)),
      groups: groups.map((entry) => (entry.id === groupId ? { ...entry, showWhen: forGroup ? showWhen : group ? undefined : entry.showWhen && whole ? undefined : entry.showWhen } : entry)),
    });
  };
  const members = tools.selected.find((entry): entry is FieldItem => entry.kind === "field");
  const start: FieldId = members?.field ?? "bible-text";
  const sample = (filled: boolean) => {
    if (!rule) return {};
    const words = Object.fromEntries(editor.design.items.flatMap((entry) => (entry.kind === "field" ? [[entry.field, entry.sample ?? fieldInfo(entry).sample]] : [])));
    return { ...words, [rule.field]: filled ? words[rule.field] || "•" : "" };
  };
  return (
    <Section title={t("multiviewBuilder.visibility", "Visibility")} folded={!rule}>
      <Toggle label={t("multiviewBuilder.showOnlyWhen", "Show only when")} checked={Boolean(rule)} onChange={(on) => set(on ? { field: start, is: "filled" } : undefined)} />
      {rule && (
        <>
          <Choice hideLabel label={t("multiviewBuilder.showOnlyWhen", "Show only when")} icon={<Zap size={16} />} value={rule.field} options={fieldChoices(t, custom)} onChange={(field) => set({ ...rule, field })} />
          <Choice hideLabel label={t("multiviewBuilder.condition", "Condition")} value={rule.is} onChange={(is) => set({ ...rule, is })} options={[
            { id: "filled", label: t("multiviewBuilder.isFilled", "Is not empty") }, { id: "empty", label: t("multiviewBuilder.isEmpty", "Is empty") },
          ]} />
          {inGroup && (
            <label className="mve-check">
              <input type="checkbox" checked={whole} onChange={(event) => set(rule, event.target.checked)} />
              {t("multiviewBuilder.wholeGroup", "Include all layers in group")}
            </label>
          )}
          {group && <p className="mve-note">{t("multiviewBuilder.groupRule", "All layers in this group follow this rule, except cameras.")}</p>}
          <h4>{t("multiviewBuilder.testCondition", "Test condition")}</h4>
          <div className="mve-tests">
            {[true, false].map((filled) => (
              <figure key={String(filled)}>
                <ScreenStage items={editor.design.items} groups={editor.design.groups} words={sample(filled)} />
                <figcaption>{filled ? t("multiviewBuilder.withWords", "With words") : t("multiviewBuilder.noWords", "No words")}</figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
    </Section>
  );
}

function CountdownSettings({ tools, item }: { tools: EditorTools; item: TextItem }) {
  const { t } = useTranslation();
  const look = item.countdown!;
  const set = (values: Partial<CountdownLook>) => tools.patch({ countdown: { ...look, ...values } } as Partial<ScreenItem>);
  return (
    <>
      <Segmented label={t("multiviewBuilder.countdown", "Countdown")} value={look.mode} onChange={(mode) => set({ mode })} options={[
        { id: "length", label: t("multiviewBuilder.countLength", "For a length") }, { id: "clock", label: t("multiviewBuilder.countClock", "To a time") },
      ]} />
      {look.mode === "length"
        ? <NumberBox label={t("multiviewBuilder.minutes", "Minutes")} value={look.minutes} min={1} max={180} onChange={(minutes) => set({ minutes })} />
        : <label className="mve-text"><span>{t("multiviewBuilder.startTime", "Time it reaches zero")}</span><input type="time" value={look.at} onChange={(event) => { if (event.target.value) set({ at: event.target.value }); }} /></label>}
      <label className="mve-text"><span>{t("multiviewBuilder.atZero", "Words at zero")}</span><input type="text" maxLength={40} placeholder="00:00" value={look.done ?? ""} onChange={(event) => set({ done: event.target.value || undefined })} /></label>
      <p className="mve-note">{look.mode === "length"
        ? t("multiviewBuilder.countLengthHelp", "Starts when this screen goes live in OBS. You can start it again from the Dock.")
        : t("multiviewBuilder.countClockHelp", "Counts to this time every day, using this computer's clock.")}</p>
    </>
  );
}

function Words({ tools, item }: { tools: EditorTools; item: FieldItem | TextItem }) {
  const { t } = useTranslation();
  const { patch, custom } = tools;
  const { fonts, aligns } = useWordOptions();
  const info = item.kind === "field" ? fieldInfo(item) : undefined;
  const Icon = info ? SOURCE_ICONS[info.source] : Link;
  const choices = fieldChoices(t, custom);
  const lyrics = item.kind === "field" && item.field === "worship-lyrics";
  const connect = (field: FieldId | "") => {
    const { kind: _kind, text: _text, logo: _logo, field: _field, sample: _sample, ...rest } = item as unknown as Record<string, unknown>;
    const own = isCustomField(field) ? custom.find((entry) => `custom:${entry.id}` === field) : undefined;
    const next = field === ""
      ? { ...rest, kind: "text", text: item.kind === "field" ? item.sample ?? info!.sample : item.text, name: undefined }
      : { ...rest, kind: "field", field, whenEmpty: item.kind === "field" ? item.whenEmpty : "keep", name: own?.name, ...(own ? { sample: own.sample } : {}) };
    const { editor } = tools;
    editor.change({ ...editor.ref.current, items: editor.ref.current.items.map((entry) => (entry.id === item.id ? next as ScreenItem : entry)) });
  };
  return (
    <>
      <Head icon={item.kind === "field" ? <Zap size={22} /> : <Type size={22} />}>{item.kind === "field" ? fieldName(t, item.field, custom) : item.countdown ? t("multiviewBuilder.countdown", "Countdown") : t("multiviewBuilder.fixedText", "Fixed text")}</Head>
      {item.kind === "field" ? (
        <div className="mve-connected">
          <Choice label={t("multiviewBuilder.connectedTo", "Connected to")} icon={<Icon size={16} />} value={item.field as string} options={[
            ...(choices.some((entry) => entry.id === item.field) ? [] : [{ id: item.field as string, label: itemLabel(item) }]),
            ...choices, { id: "", label: t("multiviewBuilder.disconnect", "Nothing (fixed text)") },
          ]} onChange={(field) => connect(field as FieldId | "")} />
          <p>{t("multiviewBuilder.changesFromDock", "Changes from the Dock.")}</p>
        </div>
      ) : item.countdown ? <CountdownSettings tools={tools} item={item} /> : (
        <>
          <label className="mve-text">
            <span>{t("multiviewBuilder.textLabel", "Text")}</span>
            <textarea rows={3} maxLength={600} value={item.text} onChange={(event) => patch({ text: event.target.value } as Partial<ScreenItem>)} />
          </label>
          <p className="mve-note">{t("multiviewBuilder.staysSame", "Stays the same in every service.")}</p>
          <label className="mve-connect">
            <Link size={16} /><span>{t("multiviewBuilder.connect", "Connect to dynamic field")}</span>
            <select aria-label={t("multiviewBuilder.connect", "Connect to dynamic field")} value="" onChange={(event) => connect(event.target.value as FieldId)}>
              <option value="" disabled>{t("multiviewBuilder.chooseField", "Choose a field")}</option>
              {choices.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </label>
        </>
      )}
      <Section title={t("multiviewBuilder.textStyle", "Text style")}>
        <Choice hideLabel label={t("multiviewBuilder.font", "Font")} value={item.font ?? "app"} options={fonts} onChange={(font) => patch({ font })} />
        <div className="mve-grid">
          <Choice hideLabel label={t("multiviewBuilder.weight", "Weight")} value={String(item.weight ?? info?.weight ?? 800)} options={WEIGHTS.map((weight) => ({ id: String(weight), label: t(`multiviewBuilder.weights.${weight}`, WEIGHT_NAMES[weight]) }))} onChange={(weight) => patch({ weight: Number(weight) })} />
          <NumberBox hideLabel label={t("multiviewBuilder.textSize", "Text size")} value={item.size} min={10} max={400} onChange={(size) => patch({ size })} />
        </div>
        <ColourBox label={t("multiviewBuilder.colour", "Text colour")} value={item.color} onChange={(color) => patch({ color })} />
        <Segmented label={t("multiviewBuilder.align", "Align")} value={item.align} options={aligns} onChange={(align) => patch({ align })} />
      </Section>
      {item.kind === "field" && (
        <Section title={lyrics ? t("multiviewBuilder.field.worship-lyrics", "Lyrics") : t("multiviewBuilder.wordsFit", "Words")}>
          <label className="mve-text">
            <span><Pencil size={14} />{t("multiviewBuilder.previewWords", "Preview words")}</span>
            <textarea rows={2} maxLength={600} value={item.sample ?? info!.sample} onChange={(event) => patch({ sample: event.target.value })} />
          </label>
          {isCustomField(item.field) && <Toggle label={t("multiviewBuilder.startsWith", "Show in OBS until changed in the Dock")} checked={Boolean(item.starts)} onChange={(starts) => patch({ starts })} />}
          <Toggle label={t("multiviewBuilder.autoFit", "Auto-fit text")} checked={item.autoFit !== false} onChange={(autoFit) => patch({ autoFit })} />
          {item.autoFit !== false && <NumberBox label={t("multiviewBuilder.minSize", "Minimum size")} value={item.minSize ?? 14} min={10} max={item.size} onChange={(minSize) => patch({ minSize })} />}
          {item.field === "bible-text" && (
            <button type="button" className="mve-wide mve-wide--accent" aria-pressed={tools.longVerse} onClick={() => tools.setLongVerse(!tools.longVerse)}>
              <Scan size={16} />{tools.longVerse ? t("multiviewBuilder.shortVerse", "Back to the sample verse") : t("multiviewBuilder.longVerse", "Preview long verse")}
            </button>
          )}
          {lyrics && (
            <>
              <Choice row label={t("multiviewBuilder.maxLines", "Max lines")} value={String(item.maxLines ?? 0)} onChange={(lines) => patch({ maxLines: Number(lines) })} options={[
                { id: "0", label: t("multiviewBuilder.allLines", "All") }, ...[1, 2, 3, 4, 5, 6].map((lines) => ({ id: String(lines), label: String(lines) })),
              ]} />
              {Boolean(item.maxLines) && <Choice row label={t("multiviewBuilder.overflow", "Overflow")} value={item.overflow ?? "next"} onChange={(overflow) => patch({ overflow })} options={[
                { id: "next", label: t("multiviewBuilder.nextSlide", "Next slide") }, { id: "shrink", label: t("multiviewBuilder.shrink", "Show all, smaller") },
              ]} />}
            </>
          )}
          <Choice row label={t("multiviewBuilder.whenEmpty", "When empty")} value={item.whenEmpty} onChange={(whenEmpty) => patch({ whenEmpty })} options={[
            { id: "keep", label: t("multiviewBuilder.hideField", "Hide field") }, { id: "hide", label: t("multiviewBuilder.hideGraphic", "Hide the graphic too") },
          ]} />
        </Section>
      )}
      <Section title={t("multiviewBuilder.spacing", "Spacing")} folded={item.kind === "field"}>
        <div className="mve-grid mve-grid--numbers">
          <NumberBox label={t("multiviewBuilder.letters", "Letters")} value={item.spacing ?? 0} min={-20} max={100} onChange={(spacing) => patch({ spacing })} />
          <NumberBox label={t("multiviewBuilder.lines", "Lines")} value={item.lineHeight ?? 1.25} min={0.7} max={3} step={0.1} onChange={(lineHeight) => patch({ lineHeight })} />
        </div>
        <Slider label={t("multiviewBuilder.stretch", "Letter width")} value={item.stretch ?? 100} min={50} max={120} step={2} suffix="%" onChange={(stretch) => patch({ stretch })} />
        <NumberBox label={t("multiviewBuilder.turn", "Turn")} suffix="°" value={item.rotate ?? 0} min={-180} max={180} step={0.1} onChange={(rotate) => patch({ rotate: rotate || undefined })} />
        <Toggle label={t("multiviewBuilder.capitals", "All capitals")} checked={Boolean(item.upper)} onChange={(upper) => patch({ upper })} />
      </Section>
    </>
  );
}

function Framing({ tools, item }: { tools: EditorTools; item: CameraItem | MediaBoxItem }) {
  const { t } = useTranslation();
  const { patch } = tools;
  return (
    <>
      <Segmented label={t("multiviewBuilder.display", "Display")} value={item.fit ?? "cover"} onChange={(fit) => patch({ fit } as Partial<ScreenItem>)} options={[
        { id: "contain", label: t("multiviewBuilder.fitAll", "Fit") }, { id: "cover", label: t("multiviewBuilder.fillBox", "Fill") },
      ]} />
      <Slider label={t("multiviewBuilder.zoom", "Zoom")} value={Math.round((item.zoom ?? 1) * 100)} min={100} max={300} step={5} suffix="%" onChange={(zoom) => patch({ zoom: zoom / 100 })} />
      <button type="button" className="mve-wide" aria-pressed={tools.cropping} onClick={() => tools.setCropping(!tools.cropping)}>
        {tools.cropping ? <CheckCircle size={16} /> : <Move size={16} />}{tools.cropping ? t("multiviewBuilder.cropDone", "Done moving") : t("multiviewBuilder.reposition", "Reposition")}
      </button>
      {((item.zoom ?? 1) !== 1 || (item.focalX ?? 0.5) !== 0.5 || (item.focalY ?? 0.5) !== 0.5) && (
        <button type="button" className="mve-wide" onClick={() => patch({ zoom: 1, focalX: 0.5, focalY: 0.5 })}><RotateCcw size={16} />{t("multiviewBuilder.resetCrop", "Reset crop")}</button>
      )}
      <Toggle icon={<ArrowLeftRight size={16} />} label={t("multiviewBuilder.mirror", "Mirror horizontally")} checked={Boolean(item.flipX)} onChange={(flipX) => patch({ flipX })} />
      <Toggle icon={<ArrowUpDown size={16} />} label={t("multiviewBuilder.flipVertical", "Flip upside down")} checked={Boolean(item.flipY)} onChange={(flipY) => patch({ flipY })} />
    </>
  );
}

function Border({ tools, item }: { tools: EditorTools; item: CameraItem | PanelItem }) {
  const { t } = useTranslation();
  const { patch } = tools;
  return (
    <>
      <Toggle label={t("multiviewBuilder.border", "Border")} checked={Boolean(item.border)} onChange={(on) => patch({ border: on ? { color: "#F3C969", width: 6 } : undefined })} />
      {item.border && (
        <div className="mve-grid">
          <ColourBox label={t("multiviewBuilder.borderColour", "Border colour")} value={item.border.color} onChange={(color) => patch({ border: { ...item.border!, color } })} />
          <NumberBox hideLabel label={t("multiviewBuilder.borderWidth", "Border width")} suffix=" px" value={item.border.width} min={1} max={60} onChange={(width) => patch({ border: { ...item.border!, width } })} />
        </div>
      )}
    </>
  );
}

function CameraSettings({ tools, item }: { tools: EditorTools; item: CameraItem }) {
  const { t } = useTranslation();
  const { patch, scenes, inputs, connected, obs } = tools;
  const found = scenes.includes(item.scene) || inputs.includes(item.scene);
  const mask = item.mask ?? "rect";
  const masks: Array<{ id: CameraMask; label: string; icon: ReactNode }> = [
    { id: "rect", label: t("multiviewBuilder.mask.rect", "Rectangle"), icon: <Square size={26} /> }, { id: "circle", label: t("multiviewBuilder.mask.circle", "Circle"), icon: <Circle size={26} /> },
    { id: "angled", label: t("multiviewBuilder.mask.angled", "Angled"), icon: <AngledIcon /> }, { id: "custom", label: t("multiviewBuilder.mask.custom", "Custom"), icon: <CustomShapeIcon /> },
  ];
  const points = item.points ?? DEFAULT_POINTS;
  return (
    <>
      <Head icon={<Camera size={22} />}>{t("multiviewBuilder.camera", "Camera")}</Head>
      <label className="mve-choice">
        <span>{t("multiviewBuilder.source", "Source")}</span>
        <span className="mve-choice__box">
          <select value={item.scene} onChange={(event) => tools.pickCamera(item.id, event.target.value)}>
            <option value="">{t("multiviewBuilder.chooseScene", "Choose an OBS scene or camera")}</option>
            {item.scene && !found && <option value={item.scene}>{item.scene}</option>}
            {scenes.length > 0 && <optgroup label={t("multiviewBuilder.scenes", "Scenes")}>{scenes.map((name) => <option key={name} value={name}>{name}</option>)}</optgroup>}
            {inputs.length > 0 && <optgroup label={t("multiviewBuilder.sources", "Sources")}>{inputs.map((name) => <option key={name} value={name}>{name}</option>)}</optgroup>}
          </select>
        </span>
      </label>
      <p className={`mve-status${connected && found ? " mve-status--on" : ""}`}>
        {!connected ? t("multiviewBuilder.obsOff", "OBS is not connected") : found ? t("multiviewBuilder.connected", "Connected") : item.scene ? t("multiviewBuilder.sourceGone", "Not found in OBS") : t("multiviewBuilder.noSource", "No camera chosen yet")}
      </p>
      <button type="button" className="mve-wide" disabled={obs.loading} onClick={obs.load}><RefreshCw size={16} />{obs.loading ? t("multiviewBuilder.loadingScenes", "Loading…") : t("multiviewBuilder.loadScenes", "Load scenes from OBS")}</button>
      {connected && item.scene && (
        <button type="button" className="mve-wide mve-wide--accent" disabled={obs.sending} onClick={obs.send}>
          <Play size={16} />{obs.sending ? t("multiviewBuilder.sending", "Sending…") : obs.inObs ? t("multiviewBuilder.updateObs", "Update in OBS") : t("multiviewBuilder.sendToObs", "Send to OBS")}
        </button>
      )}
      <p className="mve-note" role="status">{obs.sent}</p>
      <Section title={t("multiviewBuilder.display", "Display")}><Framing tools={tools} item={item} /></Section>
      <Section title={t("multiviewBuilder.cameraShape", "Camera shape")}>
        <div className="mve-tiles mve-tiles--two">
          {masks.map(({ id, label, icon }) => (
            <button key={id} type="button" aria-pressed={mask === id} onClick={() => patch({ mask: id, ...(id === "custom" && !item.points ? { points: DEFAULT_POINTS } : {}) })}>{icon}<span>{label}</span></button>
          ))}
        </div>
        {mask === "rect" && <NumberBox label={t("multiviewBuilder.radius", "Corner radius")} value={item.radius ?? 0} min={0} max={540} onChange={(radius) => patch({ radius })} />}
        {mask === "angled" && <Slider label={t("multiviewBuilder.slant", "Slant")} value={Math.round((item.slant ?? DEFAULT_SLANT) * 100)} min={-60} max={60} suffix="%" onChange={(slant) => patch({ slant: slant / 100 })} />}
        {mask === "custom" && !item.maskImage && (
          <>
            <p className="mve-note">{t("multiviewBuilder.pointsHelp", "Drag the round handles on the screen to change the shape.")}</p>
            <div className="mve-grid">
              <button type="button" className="mve-wide" disabled={points.length >= maxPoints} onClick={() => patch({ points: addPoint(points) })}><Plus size={16} />{t("multiviewBuilder.addCorner", "Add corner")}</button>
              <button type="button" className="mve-wide" disabled={points.length <= 3} onClick={() => patch({ points: points.slice(0, -1) })}>{t("multiviewBuilder.removeCorner", "Remove corner")}</button>
            </div>
          </>
        )}
        {mask === "custom" && item.maskImage && <button type="button" className="mve-wide" onClick={() => patch({ maskImage: undefined })}><RotateCcw size={16} />{t("multiviewBuilder.removeMask", "Remove mask picture")}</button>}
        {mask === "custom" && <button type="button" className="mve-wide" onClick={tools.uploadMask}><Upload size={16} />{t("multiviewBuilder.uploadMask", "Upload mask")}</button>}
        {!(mask === "custom" && item.maskImage) && <Border tools={tools} item={item} />}
      </Section>
      <Section title={t("multiviewBuilder.fallback", "Fallback image")}>
        <div className="mve-fallback">
          <span>{item.fallback ? <img src={mediaBoxUrl(item.fallback)} alt="" /> : <ImageIcon size={22} />}</span>
          <div>
            <button type="button" className="mve-wide" onClick={tools.chooseFallback}><ImageIcon size={16} />{t("multiviewBuilder.chooseImage", "Choose image")}</button>
            {item.fallback && <button type="button" className="mve-link" onClick={() => patch({ fallback: undefined })}>{t("multiviewBuilder.removeImage", "Remove")}</button>}
            <p className="mve-note">{t("multiviewBuilder.fallbackHelp", "Shown while the camera gives no picture.")}</p>
          </div>
        </div>
      </Section>
    </>
  );
}

/** Puts a new corner in the middle of the longest side. */
function addPoint(points: Array<[number, number]>): Array<[number, number]> {
  let at = 0, longest = -1;
  points.forEach(([x, y], index) => {
    const [nx, ny] = points[(index + 1) % points.length];
    const length = Math.hypot(nx - x, ny - y);
    if (length > longest) { longest = length; at = index; }
  });
  const [a, b] = [points[at], points[(at + 1) % points.length]];
  return [...points.slice(0, at + 1), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...points.slice(at + 1)];
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

function MediaSettings({ tools, item }: { tools: EditorTools; item: MediaBoxItem }) {
  const { t } = useTranslation();
  const { patch, media, editor } = tools;
  const video = item.kind === "video";
  const size = [media?.width && media.height ? `${media.width} × ${media.height}` : "", media?.durationSec ? clock(media.durationSec) : ""].filter(Boolean).join(" • ");
  const setBackground = () => {
    const { items } = editor.ref.current;
    const back = { ...item, ...FULL_BOX, fit: "cover", locked: true, groupId: undefined } as ScreenItem;
    editor.change({ ...editor.ref.current, items: [back, ...items.filter((entry) => entry.id !== item.id)] });
  };
  return (
    <>
      <Head icon={video ? <Video size={22} /> : <ImageIcon size={22} />}>{video ? t("multiviewBuilder.video", "Video") : t("multiviewBuilder.image", "Image")}</Head>
      <div className="mve-file">
        <span>{media?.thumbnailUrl || !video ? <img src={media?.thumbnailUrl ?? mediaBoxUrl(item)} alt="" /> : <Video size={22} />}</span>
        <div><b title={item.label}>{item.label}</b>{size && <small>{size}</small>}</div>
        <button type="button" className="mve-wide mve-wide--accent" onClick={tools.replaceMedia}><RefreshCw size={16} />{t("multiviewBuilder.replaceMedia", "Replace media")}</button>
      </div>
      <Section title={t("multiviewBuilder.display", "Display")}><Framing tools={tools} item={item} /></Section>
      {video && (
        <Section title={t("multiviewBuilder.playback", "Playback")}>
          <Toggle icon={<LoopIcon />} label={t("multiviewBuilder.loop", "Loop")} checked={item.loop !== false} onChange={(loop) => patch({ loop })} />
          <Toggle icon={<VolumeX size={16} />} label={t("multiviewBuilder.mute", "Mute audio")} checked={item.muted !== false} onChange={(muted) => patch({ muted })} />
          {item.muted === false && <Slider label={t("multiviewBuilder.volume", "Volume")} value={item.volume ?? 100} min={0} max={100} suffix="%" onChange={(volume) => patch({ volume })} />}
          <Toggle icon={<RotateCcw size={16} />} label={t("multiviewBuilder.restart", "Restart when shown")} checked={Boolean(item.restart)} onChange={(restart) => patch({ restart })} />
        </Section>
      )}
      <button type="button" className="mve-wide" onClick={setBackground}><Layers size={16} />{t("multiviewBuilder.setBackground", "Set as background")}</button>
    </>
  );
}

export const shapeOptions = (t: (key: string, text: string) => string): Array<{ id: PanelShape; label: string; icon: ReactNode }> => [
  { id: "rect", label: t("multiviewBuilder.shape.rect", "Rectangle"), icon: <Square size={18} /> }, { id: "circle", label: t("multiviewBuilder.shape.circle", "Circle"), icon: <Circle size={18} /> },
  { id: "line", label: t("multiviewBuilder.shape.line", "Line"), icon: <LineIcon /> }, { id: "triangle", label: t("multiviewBuilder.shape.triangle", "Triangle"), icon: <TriangleIcon /> },
  { id: "ring", label: t("multiviewBuilder.shape.ring", "Ring"), icon: <RingIcon /> }, { id: "star", label: t("multiviewBuilder.shape.star", "Star"), icon: <StarIcon /> },
  { id: "burst", label: t("multiviewBuilder.shape.burst", "Asterisk"), icon: <BurstIcon /> }, { id: "swoosh", label: t("multiviewBuilder.shape.swoosh", "Brush strokes"), icon: <SwooshIcon /> },
  { id: "torn", label: t("multiviewBuilder.shape.torn", "Torn paper"), icon: <TornIcon /> }, { id: "dots", label: t("multiviewBuilder.shape.dots", "Dots"), icon: <DotsIcon /> },
  { id: "slant", label: t("multiviewBuilder.shape.slant", "Slanted box"), icon: <SlantIcon /> }, { id: "ribbon", label: t("multiviewBuilder.shape.ribbon", "Ribbon"), icon: <RibbonIcon /> },
];
const PLAIN_SHAPES: PanelShape[] = ["rect", "circle", "triangle"];

function ShapeSettings({ tools, item }: { tools: EditorTools; item: PanelItem }) {
  const { t } = useTranslation();
  const { patch } = tools;
  const shape = item.shape ?? "rect";
  const option = shapeOptions(t).find((entry) => entry.id === shape)!;
  return (
    <>
      <Head icon={option.icon}>{option.label}</Head>
      <Section title={t("multiviewBuilder.look", "Look")}>
        <ColourBox showLabel label={t("multiviewBuilder.fill", "Fill")} value={item.fill} onChange={(fill) => patch({ fill })} />
        {shape === "rect" && <NumberBox label={t("multiviewBuilder.radius", "Corner radius")} value={item.radius ?? 0} min={0} max={540} onChange={(radius) => patch({ radius })} />}
        {shape === "ring" && <NumberBox label={t("multiviewBuilder.thickness", "Thickness")} suffix=" px" value={item.thick ?? 6} min={1} max={200} onChange={(thick) => patch({ thick })} />}
        {shape !== "circle" && <NumberBox label={t("multiviewBuilder.turn", "Turn")} suffix="°" value={item.rotate ?? 0} min={-180} max={180} step={0.1} onChange={(rotate) => patch({ rotate: rotate || undefined })} />}
        {(shape === "rect" || shape === "circle" || shape === "torn") && <Toggle label={t("multiviewBuilder.paper", "Paper texture")} checked={Boolean(item.paper)} onChange={(paper) => patch({ paper })} />}
        {PLAIN_SHAPES.includes(shape) && <Border tools={tools} item={item} />}
        {shape !== "torn" && <Toggle label={t("multiviewBuilder.shadow", "Shadow")} checked={Boolean(item.shadow)} onChange={(shadow) => patch({ shadow })} />}
        {shape === "rect" && !item.border && (
          <div className="mve-grid">
            <Choice label={t("multiviewBuilder.lineSide", "Edge line")} value={item.lineSide} onChange={(lineSide) => patch({ lineSide })} options={[
              { id: "none", label: t("multiviewBuilder.lineOn.none", "No line") }, { id: "left", label: t("multiviewBuilder.lineOn.left", "Left") }, { id: "right", label: t("multiviewBuilder.lineOn.right", "Right") },
              { id: "top", label: t("multiviewBuilder.lineOn.top", "Top") }, { id: "bottom", label: t("multiviewBuilder.lineOn.bottom", "Bottom") },
            ]} />
            {item.lineSide !== "none" && <ColourBox showLabel label={t("multiviewBuilder.line", "Line colour")} value={item.line} onChange={(line) => patch({ line })} />}
          </div>
        )}
      </Section>
      <button type="button" className="mve-wide" onClick={() => tools.arrange("backward")}><Layers size={16} />{t("multiviewBuilder.backward", "Send backward")}</button>
    </>
  );
}

export function SnapSection({ tools }: { tools: Pick<EditorTools, "snap" | "setSnap"> }) {
  const { t } = useTranslation();
  const { snap, setSnap } = tools;
  return (
    <Section title={t("multiviewBuilder.snapping", "Smart snapping")} folded={false}>
      <Toggle icon={<Wand2 size={16} />} label={t("multiviewBuilder.snapOn", "Snap while moving")} checked={snap.on} onChange={(on) => setSnap({ ...snap, on })} />
      {snap.on && (
        <>
          <Toggle label={t("multiviewBuilder.snapCenter", "Snap to canvas centre")} checked={snap.center} onChange={(center) => setSnap({ ...snap, center })} />
          <Toggle label={t("multiviewBuilder.snapEdges", "Snap to edges")} checked={snap.edges} onChange={(edges) => setSnap({ ...snap, edges })} />
          <Toggle label={t("multiviewBuilder.snapObjects", "Snap to objects")} checked={snap.objects} onChange={(objects) => setSnap({ ...snap, objects })} />
          <Toggle label={t("multiviewBuilder.snapSpacing", "Equal spacing")} checked={snap.spacing} onChange={(spacing) => setSnap({ ...snap, spacing })} />
          <Slider label={t("multiviewBuilder.sensitivity", "Sensitivity")} value={snap.reach} min={2} max={24} suffix=" px" onChange={(reach) => setSnap({ ...snap, reach })} />
          <p className="mve-info"><Info size={16} />{t("multiviewBuilder.snapAlt", "Hold Alt to turn snapping off for a moment.")}</p>
        </>
      )}
    </Section>
  );
}

export default function PropertiesPanel({ tools }: { tools: EditorTools }) {
  const { t } = useTranslation();
  const { item, group, selected } = tools;
  const cameras = tools.editor.design.items.filter((entry) => entry.kind === "camera");
  if (!selected.length) {
    return (
      <>
        <p className="mve-note mve-note--top">{t("multiviewBuilder.nothing", "Click something on the screen to change it.")}</p>
        {/* A camera behind a colour or graphic cannot be clicked on the screen. */}
        {cameras.map((camera, index) => (
          <button key={camera.id} type="button" className="mve-wide" onClick={() => tools.select([camera.id])}>
            <Camera size={16} />{t("multiviewBuilder.chooseCamera", "Choose a camera")}{cameras.length > 1 ? ` ${index + 1}` : ""}
          </button>
        ))}
        <SnapSection tools={tools} />
      </>
    );
  }
  const opacities = new Set(selected.map((entry) => entry.opacity ?? 100));
  return (
    <>
      {!item && <Head icon={<Layers size={22} />}>{group?.name ?? t("multiviewBuilder.manySelected", { defaultValue: "{{count}} layers", count: selected.length })}</Head>}
      {!item && !group && <button type="button" className="mve-wide mve-wide--accent" onClick={tools.makeGroup}><Layers size={16} />{t("multiviewBuilder.group", "Group")}</button>}
      {item && (item.kind === "field" || item.kind === "text") && <Words key={item.id} tools={tools} item={item} />}
      {item?.kind === "camera" && <CameraSettings key={item.id} tools={tools} item={item} />}
      {item && (item.kind === "image" || item.kind === "video") && <MediaSettings key={item.id} tools={tools} item={item} />}
      {item?.kind === "panel" && <ShapeSettings key={item.id} tools={tools} item={item} />}
      {item?.kind !== "camera" && <Slider label={t("multiviewBuilder.opacity", "Opacity")} value={opacities.size === 1 ? [...opacities][0] : 100} min={0} max={100} suffix="%" onChange={(opacity) => tools.patch({ opacity })} />}
      <Position tools={tools} />
      <Visibility key={`${group?.id ?? item?.id}-show`} tools={tools} />
      <SnapSection tools={tools} />
    </>
  );
}
