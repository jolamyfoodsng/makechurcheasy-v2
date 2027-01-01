/**
 * SettingsModal.tsx — Studio settings in one dialog: quick controls (what a click does, the
 * change between slides, text size) and the Output (projector / TV, Wi-Fi link, NDI in and out).
 */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Check, Copy, Image as ImageIcon, Minus, Monitor, MonitorOff, Plus, Radio, RotateCcw, Wifi } from "../../components/icons/NativeIcons";
import type { StudioTransition } from "../studioEngine";
import { monitorLabel, type StudioMonitor } from "../studioOutputWindow";
import StudioModal from "./StudioModal";
import ShortcutsPanel from "./ShortcutsPanel";
import NdiOutSection from "./NdiOutSection";
import "./ShortcutsPanel.css";

export type SettingsTab = "general" | "shortcuts";

export interface SettingsOutputProps {
  monitors: StudioMonitor[];
  monitorKey: string;
  onMonitorKey: (key: string) => void;
  outputOpen: boolean;
  outputName: string;
  busy: boolean;
  onOpen: (target: string) => void;
  onCloseOutput: () => void;
  wifiLink: string;
  copied: boolean;
  onCopy: () => void;
  /** Keep the camera running while an output is open, so it goes on the screen at once. */
  cameraReady: boolean;
  onCameraReady: (on: boolean) => void;
}

/** What is behind the logo on the screen. */
export interface LogoBg {
  kind: "default" | "color" | "image";
  /** The colour used when kind is "color" (also the colour picker's last value). */
  color: string;
  /** A picture (data URL) used when kind is "image". */
  image: string;
}

const BG_SWATCHES: Array<{ name: string; color: string }> = [
  { get name() { return i18n.t("ui.white"); }, color: "#ffffff" },
  { get name() { return i18n.t("ui.navy"); }, color: "#0b1f4d" },
  { get name() { return i18n.t("ui.blue"); }, color: "#0a3be8" },
  { get name() { return i18n.t("ui.grey"); }, color: "#1f2937" },
  { get name() { return i18n.t("ui.green"); }, color: "#0f5132" },
  { get name() { return i18n.t("ui.maroon"); }, color: "#6b1020" },
];

function bgStyle(bg: LogoBg): React.CSSProperties {
  if (bg.kind === "color") return { background: bg.color };
  if (bg.kind === "image" && bg.image) return { background: `center / cover no-repeat url("${bg.image}")` };
  return {};
}

export interface SettingsLogoProps {
  /** The logo shown by the Logo button ("" = none, so the MakeChurchEazy picture shows). */
  url: string;
  /** Picked here in the Studio (not the church profile logo). */
  custom: boolean;
  onPick: (file: File) => void;
  onReset: () => void;
  /** Logo size on the screen in percent (100 = normal). */
  scale: number;
  onScale: (percent: number) => void;
  /** What is behind the logo. */
  bg: LogoBg;
  onBg: (bg: LogoBg) => void;
  onPickBgImage: (file: File) => void;
}

interface SettingsModalProps {
  logo: SettingsLogoProps;
  previewFirst: boolean;
  onPreviewFirst: (value: boolean) => void;
  transition: StudioTransition;
  onTransition: (value: StudioTransition) => void;
  textScale: number;
  onTextScale: (percent: number) => void;
  onResetLayout: () => void;
  output: SettingsOutputProps;
  /** Which tab opens first (Ctrl/Cmd+/ opens the shortcuts one). */
  initialTab?: SettingsTab;
  /** Scroll to this part when the window opens ("logo" from the Logo button's Edit). */
  focus?: "logo";
  onClose: () => void;
}

export default function SettingsModal(props: SettingsModalProps) {
  const { t: tr } = useTranslation();
  const { output } = props;
  const [tab, setTab] = useState<SettingsTab>(props.initialTab ?? "general");
  useEffect(() => {
    if (props.focus !== "logo") return undefined;
    const timer = window.setTimeout(() => document.getElementById("st-set-logo")?.scrollIntoView({ block: "start", behavior: "smooth" }), 80);
    return () => window.clearTimeout(timer);
  }, [props.focus]);
  const size = (delta: number) => props.onTextScale(Math.max(70, Math.min(160, props.textScale + delta)));
  return (
    <StudioModal title={tr("ui.studioSettings")} onClose={props.onClose} wide>
      <div className="st-settabs" role="tablist" aria-label={tr("ui.settings2")}>
        <button type="button" role="tab" aria-selected={tab === "general"} className={tab === "general" ? "is-on" : ""} onClick={() => setTab("general")}>{tr("ui.general")}</button>
        <button type="button" role="tab" aria-selected={tab === "shortcuts"} className={tab === "shortcuts" ? "is-on" : ""} onClick={() => setTab("shortcuts")}>{tr("ui.keyboardShortcuts")}</button>
      </div>

      {tab === "shortcuts" && <ShortcutsPanel />}

      {tab === "general" && (<>
      <section className="st-set">
        <h3>{tr("ui.quickControls")}</h3>
        <div className="st-set__row">
          <span>{tr("ui.clickingAnItem")}</span>
          <div className="st-seg" role="group" aria-label={tr("ui.clickingAnItem")}>
            <button type="button" className={props.previewFirst ? "is-on" : ""} onClick={() => props.onPreviewFirst(true)}>{tr("ui.previewsIt")}</button>
            <button type="button" className={!props.previewFirst ? "is-on" : ""} onClick={() => props.onPreviewFirst(false)}>{tr("ui.showsItAtOnce")}</button>
          </div>
        </div>
        <div className="st-set__row">
          <span>{tr("ui.changeBetweenSlides")}</span>
          <div className="st-seg" role="group" aria-label={tr("ui.changeBetweenSlides")}>
            <button type="button" className={props.transition === "fade" ? "is-on" : ""} onClick={() => props.onTransition("fade")}>{tr("ui.fadeAnimated")}</button>
            <button type="button" className={props.transition === "cut" ? "is-on" : ""} onClick={() => props.onTransition("cut")}>{tr("ui.cut")}</button>
          </div>
        </div>
        <div className="st-set__row">
          <span>{tr("ui.textSize")}</span>
          <div className="st-stepper st-stepper--size">
            <button type="button" className="st-iconbtn" onClick={() => size(-5)} aria-label={tr("ui.smallerText")}><Minus size={14} /></button>
            <input
              type="range"
              min={70}
              max={160}
              step={5}
              value={props.textScale}
              onChange={(e) => props.onTextScale(Number(e.target.value))}
              aria-label={tr("ui.textSize")}
            />
            <button type="button" className="st-iconbtn" onClick={() => size(5)} aria-label={tr("ui.biggerText")}><Plus size={14} /></button>
            <output>{props.textScale}%</output>
            <button type="button" className="st-iconbtn" onClick={() => props.onTextScale(100)} disabled={props.textScale === 100} aria-label={tr("ui.backToTheThemeSSize")} title={tr("ui.backToTheThemeSSize")}><RotateCcw size={13} /></button>
          </div>
        </div>
        <div className="st-set__row">
          <span>{tr("ui.panelSizes")}</span>
          <button type="button" className="studio-btn" onClick={props.onResetLayout}>{tr("ui.resetPanelSizes")}</button>
        </div>
        <p className="st-set__hint">
          {tr("ui.keysForEverythingAreInThe")} <button type="button" className="st-linkbtn" onClick={() => setTab("shortcuts")}>{tr("ui.keyboardShortcuts")}</button> {tr("ui.tabTheMainOnesSpaceOrPage")}
        </p>
      </section>

      <section className="st-set" id="st-set-logo">
        <h3><ImageIcon size={14} /> {tr("ui.logoOnTheScreen")}</h3>
        <div className="st-logoset">
          <div className={`st-logoset__img${props.logo.bg.kind === "default" ? "" : " has-bg"}`} style={bgStyle(props.logo.bg)}>{props.logo.url ? <img src={props.logo.url} alt={tr("ui.logo")} /> : <span>MakeChurchEazy</span>}</div>
          <div className="st-set__buttons">
            <label className="studio-btn studio-btn--primary st-logoset__pick">
              <input type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) props.logo.onPick(file); }} />
              {tr("ui.chooseALogo")}
            </label>
            {props.logo.custom && <button type="button" className="studio-btn" onClick={props.logo.onReset}>{tr("ui.useMyChurchLogo")}</button>}
          </div>
        </div>
        <div className="st-set__row st-logosize">
          <span>{tr("ui.logoSize")}</span>
          <div className="st-stepper st-stepper--size">
            <button type="button" className="st-iconbtn" onClick={() => props.logo.onScale(props.logo.scale - 10)} aria-label={tr("ui.smallerLogo")}><Minus size={14} /></button>
            <input type="range" min={30} max={250} step={5} value={props.logo.scale} onChange={(e) => props.logo.onScale(Number(e.target.value))} aria-label={tr("ui.logoSize")} />
            <button type="button" className="st-iconbtn" onClick={() => props.logo.onScale(props.logo.scale + 10)} aria-label={tr("ui.biggerLogo")}><Plus size={14} /></button>
            <output>{props.logo.scale}%</output>
            <button type="button" className="st-iconbtn" onClick={() => props.logo.onScale(100)} disabled={props.logo.scale === 100} aria-label={tr("ui.normalSize")} title={tr("ui.normalSize")}><RotateCcw size={13} /></button>
          </div>
        </div>
        <div className="st-logobg" role="group" aria-label={tr("ui.logoBackground")}>
          <span className="st-logobg__label">{tr("ui.background")}</span>
          <div className="st-logobg__row">
            <button type="button" className={`st-logobg__chip${props.logo.bg.kind === "default" ? " is-on" : ""}`} onClick={() => props.logo.onBg({ ...props.logo.bg, kind: "default" })} aria-pressed={props.logo.bg.kind === "default"}>{tr("ui.default")}</button>
            {BG_SWATCHES.map((sw) => (
              <button
                key={sw.color}
                type="button"
                className={`st-logobg__swatch${props.logo.bg.kind === "color" && props.logo.bg.color.toLowerCase() === sw.color ? " is-on" : ""}`}
                style={{ background: sw.color }}
                onClick={() => props.logo.onBg({ ...props.logo.bg, kind: "color", color: sw.color })}
                title={sw.name}
                aria-label={tr("ui.background2", { name: sw.name })}
              />
            ))}
            <label className="st-logobg__chip st-logobg__custom" title={tr("ui.pickAnyColour")}>
              <input type="color" value={props.logo.bg.color} onChange={(e) => props.logo.onBg({ ...props.logo.bg, kind: "color", color: e.target.value })} aria-label={tr("ui.pickABackgroundColour")} />
              <span>{tr("ui.anyColour")}</span>
            </label>
            <label className={`st-logobg__chip${props.logo.bg.kind === "image" ? " is-on" : ""}`}>
              <input type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) props.logo.onPickBgImage(file); }} />
              {tr("ui.picture2")}
            </label>
          </div>
        </div>
        <p className="st-set__hint">{tr("ui.theLogoButtonShowsThisOnThe")} {props.logo.custom ? tr("ui.youPickedThisOneForTheStudio") : props.logo.url ? tr("ui.itComesFromYourChurchProfile") : tr("ui.noChurchLogoIsSetYetSo")}</p>
      </section>

      <section className="st-set st-set--share">
        <h3><Wifi size={14} /> {tr("ui.shareOverWiFi2")}</h3>
        {output.wifiLink ? (
          <div className="studio-link">
            <code>{output.wifiLink}</code>
            <button type="button" className="studio-btn" onClick={output.onCopy}>
              {output.copied ? <Check size={14} /> : <Copy size={14} />} {output.copied ? tr("ui.copied") : tr("ui.copy2")}
            </button>
          </div>
        ) : (
          <p className="st-set__hint">{tr("ui.connectThisComputerToWiFiOr")}</p>
        )}
        <p className="st-set__hint">
          {tr("ui.openThisLinkOnASmartTv")}
        </p>
        <p className="st-set__hint"><Radio size={12} /> {tr("ui.ndiInNdiCamerasAndOtherComputers")}</p>
      </section>

      <NdiOutSection />

      <section className="st-set">
        <h3><Monitor size={14} /> {tr("ui.outputProjectorOrTvHdmi")}</h3>
        <select value={output.monitorKey} onChange={(e) => output.onMonitorKey(e.target.value)} aria-label={tr("ui.screen")}>
          {output.monitors.length === 0 && <option value="">{tr("ui.noScreensFound")}</option>}
          {output.monitors.map((m) => (
            <option key={m.key} value={m.key}>{monitorLabel(m)}{m.isControlScreen ? ` ${tr("ui.thisScreen2")}` : ""}</option>
          ))}
        </select>
        <div className="st-set__buttons">
          <button type="button" className="studio-btn studio-btn--primary" disabled={output.busy || !output.monitorKey} onClick={() => output.onOpen(output.monitorKey)}>
            <Monitor size={14} /> {output.outputOpen ? tr("ui.moveOutputHere") : tr("ui.openOutput")}
          </button>
          <button type="button" className="studio-btn" disabled={output.busy} onClick={() => output.onOpen("window")}>{tr("ui.newWindow")}</button>
          {output.outputOpen && (
            <button type="button" className="studio-btn" onClick={output.onCloseOutput}><MonitorOff size={14} /> {tr("ui.closeOutput")}</button>
          )}
        </div>
        <p className="st-set__hint">
          {output.outputOpen ? tr("ui.outputIsOn", { value: output.outputName || tr("ui.aScreen") }) : `${tr("ui.noOutputIsOpenYet")} `}
          {tr("ui.itIsDrawnAt19201080Press")}
        </p>
        <label className="st-set__check">
          <input type="checkbox" checked={output.cameraReady} onChange={(e) => output.onCameraReady(e.target.checked)} />
          <span>{tr("ui.keepTheCameraReadyWhileTheOutput")}</span>
        </label>
        <p className="st-set__hint">
          {tr("ui.likeObsTheCameraKeepsRunningIn")}
        </p>
      </section>

      </>)}
    </StudioModal>
  );
}
