/**
 * PreviewPanel.tsx — the Studio screen preview and controls.
 *
 *  Header    a quick toggle for the church logo.
 *  Screens   Preview (what is next) beside Live (what the congregation sees, always there).
 *  Buttons   Preview | Send to Screen (Space) with a menu (Preview first / Straight to screen, Logo,
 *            Previous / Next) | Clear | bigger view.
 *  Display   Full Screen / Lower Third tiles, and a small Options box (Fade / Cut, text size).
 *  Below     the Theme strip and the Camera card (passed in as children).
 *  Compare   (Bible) the previewed verse in every installed translation (button in the Bible bar).
 */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, Eye, Zap, Expand, Image as ImageIcon, Monitor, MonitorOff, MonitorPlay, PanelBottom, Pencil, Square, X } from "../../components/icons/NativeIcons";
import LiveMonitor from "./LiveMonitor";
import StudioModal from "./StudioModal";
import StudioMenu, { menuAt, type StudioMenuState } from "./StudioMenu";
import { slideLabel, type StudioCameraLayout, type StudioMode, type StudioScreen, type StudioSlide } from "../studioEngine";

/** The camera as drawn on a monitor: the Studio's own picture, so the camera is opened only once. */
export interface CamOverlay {
  enabled: boolean;
  layout: StudioCameraLayout;
  stream: MediaStream | null;
}

function CamVideo({ cam }: { cam: CamOverlay }) {
  const { t: tr } = useTranslation();
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return undefined;
    video.srcObject = cam.stream;
    if (cam.stream) void video.play().catch(() => undefined);
    return undefined;
  }, [cam.stream]);
  return (
    <div className={`st-frame__cam st-frame__cam--${cam.layout}`} aria-hidden="true">
      {cam.stream ? <video ref={ref} muted playsInline /> : <span>{tr("ui.camera")}</span>}
    </div>
  );
}

/** A 1920×1080 page scaled to fit its box, so the monitor looks exactly like the screen. */
export function ScaledFrame({ src, title, cam }: { src: string; title: string; cam?: CamOverlay }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.2);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const update = () => setScale(Math.max(0.05, box.clientWidth / 1920));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const showCam = Boolean(cam && cam.enabled && cam.layout !== "hidden");
  // With a camera overlay the page is told not to open the camera itself and to stay transparent.
  const frameSrc = cam && src ? `${src}${src.includes("?") ? "&" : "?"}nocam=1` : src;
  return (
    <div ref={boxRef} className="studio-frame st-frame">
      {showCam && cam && cam.layout !== "in-front" && <CamVideo cam={cam} />}
      {frameSrc && <iframe title={title} src={frameSrc} tabIndex={-1} style={{ transform: `scale(${scale})` }} />}
      {showCam && cam && cam.layout === "in-front" && <CamVideo cam={cam} />}
      {/* Catches clicks so right-click opens the Studio menu, not the webview's "Inspect" menu. */}
      <div className="studio-frame__shield" aria-hidden="true" />
    </div>
  );
}

/** The graphic being edited, drawn over Preview at 1920x1080 before it is shown. */
function DraftOverlay({ html, sandbox }: { html: string; sandbox: string }) {
  const { t: tr } = useTranslation();
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.2);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const update = () => setScale(Math.max(0.05, box.clientWidth / 1920));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={boxRef} className="st2-draft">
      <iframe title={tr("ui.graphicPreview")} sandbox={sandbox} srcDoc={html} tabIndex={-1} style={{ transform: `scale(${scale})` }} />
    </div>
  );
}

export type PreviewTab = "preview" | "alternate";

export interface CompareRow {
  translation: string;
  text: string;
}

interface PreviewPanelProps {
  tab: PreviewTab;
  onTab: (tab: PreviewTab) => void;
  /** An alternate output is running: only then is there an Alternate tab. */
  alternateOpen: boolean;
  previewUrl: string;
  alternateUrl: string;
  /** The real output page, for the Live screen. */
  programUrl: string;
  canUseAlternateOutput: boolean;
  onUpgradeAlternate: () => void;
  previewSlide: StudioSlide | null;
  liveSlide: StudioSlide | null;
  screen: StudioScreen;
  displayMode: StudioMode;
  onDisplayMode: (mode: StudioMode) => void;
  alternateMode: StudioMode;
  onAlternateMode: (mode: StudioMode) => void;
  /** Bible / Worship / Notes have looks; pictures and videos don't. */
  hasLook: boolean;
  onMonitorMenu: (feed: "preview" | "program" | "alt", event: React.MouseEvent<HTMLDivElement>) => void;
  /** Playback bars for the video / sound on the screen (shown under the screen). */
  playback?: React.ReactNode;
  /** A short line when something hides the words on the screen (e.g. Camera Only). */
  notice?: string;
  /** "Preview first" (check it, then Go Live) or "Straight to screen" (what you pick goes live at once). */
  previewFirst: boolean;
  onPreviewFirst: (value: boolean) => void;
  /** Go Live (big, beside Preview) and Clear (kept apart from it). */
  canGoLive: boolean;
  onGoLive: () => void;
  onClear: () => void;
  onPrev: () => void;
  onNext: () => void;
  /** Black screen (button at the top, Alt+B). */
  blackOn: boolean;
  onBlack: () => void;
  /** The logo on the screen (button at the top). */
  logoOn: boolean;
  onLogo: () => void;
  canSchedule: boolean;
  onSchedule: () => void;
  /** The camera as arranged in Preview, and as it is on the screen now. */
  previewCam?: CamOverlay;
  liveCam?: CamOverlay;
  /** The camera card: sits under the Show Bible / Text card. */
  cameraCard?: React.ReactNode;
  /** "What's on the screen" (Bible / Camera / Camera + lower third). Replaces the words switch and look tiles. */
  scenePicker?: React.ReactNode;
  /** A broadcast graphic is on the screen: shown above the picker with a button to take it off. */
  graphicLive?: { name: string } | null;
  onCloseGraphic?: () => void;
  /** A document page is showing: the mouse wheel over the monitor scrolls it (deltaY in pixels). */
  onWheelScroll?: (deltaY: number) => void;
  /** A tall page fills the screen: a scrollbar on the monitor moves it on the Preview and on the Output together (0 top, 100 bottom). */
  pageScroll?: { value: number; onChange: (percent: number) => void } | null;
  /** The Quick edits panel under the screens is open. */
  quickOpen: boolean;
  onQuickEdits: () => void;
  /** Graphics tab: the two big buttons show / hide the overlay instead of sending slides. */
  overlay?: { onShow: () => void; onHide: () => void; canShow: boolean; canHide: boolean; draft: { html: string; sandbox: string } | null };
}

/** A slim vertical scrollbar drawn over the monitor. Drag the thumb or click the track. */
function PageScroller({ value, onChange }: { value: number; onChange: (percent: number) => void }) {
  const { t: tr } = useTranslation();
  const trackRef = useRef<HTMLDivElement>(null);
  const move = (clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return;
    onChange(Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)));
  };
  return (
    <div
      className="st-pagescroll"
      role="scrollbar"
      aria-orientation="vertical"
      aria-label={tr("ui.scrollThePageOnThePreviewAnd")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      title={tr("ui.scrollThePageAlsoMouseWheelOver")}
      ref={trackRef}
      onWheel={(e) => e.stopPropagation()}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e.clientY); }}
      onPointerMove={(e) => { if (e.buttons === 1) move(e.clientY); }}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); onChange(Math.min(100, value + 5)); }
        if (e.key === "ArrowUp") { e.preventDefault(); onChange(Math.max(0, value - 5)); }
      }}
    >
      <span className="st-pagescroll__thumb" style={{ top: `${value * 0.78}%` }} />
    </div>
  );
}

const slideName = slideLabel;

export default function PreviewPanel(props: PreviewPanelProps) {
  const { t: tr } = useTranslation();
  const { tab, onTab, previewSlide, liveSlide, screen } = props;
  const [max, setMax] = useState(false);
  const [menu, setMenu] = useState<StudioMenuState | null>(null);

  const liveText = screen === "black" ? i18n.t("ui.blackScreen") : screen === "logo" ? i18n.t("ui.logo") : slideName(liveSlide) || i18n.t("ui.nothingOnTheScreen");
  const hasLive = Boolean(liveSlide) || screen !== "live";
  const onAir = hasLive || Boolean(props.liveCam?.enabled);
  const isAlternate = tab === "alternate" && props.alternateOpen;
  const isLiveFeed = isAlternate;
  const showFrame = true;
  const frameUrl = isAlternate ? props.alternateUrl : props.previewUrl;
  const frameTitle = isAlternate ? i18n.t("ui.alternateOutput") : i18n.t("ui.preview");
  const contextFeed = isAlternate ? "alt" : "preview";

  const openSendMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenu(menuAt({ clientX: rect.right - 215, clientY: rect.bottom + 6 }, [
      { label: tr("ui.previewFirst"), icon: props.previewFirst ? <Check size={14} /> : <Eye size={14} />, hint: props.previewFirst ? tr("ui.on2") : undefined, onSelect: () => props.onPreviewFirst(true) },
      { label: tr("ui.straightToScreen"), icon: !props.previewFirst ? <Check size={14} /> : <Zap size={14} />, hint: !props.previewFirst ? tr("ui.on2") : undefined, onSelect: () => props.onPreviewFirst(false) },
      { label: tr("ui.previousOnTheScreen"), icon: <ChevronLeft size={14} />, divider: true, hint: tr("ui.pageUp"), onSelect: props.onPrev },
      { label: tr("ui.nextOnTheScreen"), icon: <ChevronRight size={14} />, hint: tr("ui.pageDown"), onSelect: props.onNext },
    ]));
  };

  const overlay = props.overlay;
  const cameraScene = Boolean(props.previewCam?.enabled && props.previewCam.layout !== "hidden");

  return (
    <section className="st-preview st-lo st2-stage" aria-label={tr("ui.studioScreen")}>
      <div className="st2-screens">
        <div className="st2-screen">
          <div className="st2-screen__head">
            <div className="st-lo__feedtabs" role="tablist" aria-label={tr("ui.studioOutputPreview")}>
              <button type="button" role="tab" aria-selected={!isAlternate} className={!isAlternate ? "is-on" : ""} onClick={() => onTab("preview")} title={tr("ui.previewTheNextSlide")}>
                {tr("ui.preview")}
              </button>
              {props.alternateOpen && (
                <button type="button" role="tab" aria-selected={isAlternate} className={isAlternate ? "is-on" : ""} onClick={() => onTab("alternate")} title={tr("ui.alternateOutput")}>
                  {tr("ui.alternate")}
                </button>
              )}
            </div>
            <span className="st2-screen__name">{isAlternate ? liveText : slideName(previewSlide) || tr("ui.onlyYou")}</span>
            <button type="button" className="st-iconbtn st-iconbtn--sm" disabled={!props.canSchedule} onClick={props.onSchedule} title={tr("ui.addToServiceQueue")} aria-label={tr("ui.addToServiceQueue")}><CalendarPlus size={14} /></button>
            {/* The bottom row has this button; the Graphics tab has no bottom row, so it stays here. */}
            {overlay && <button type="button" className="st-iconbtn st-iconbtn--sm" onClick={() => setMax(true)} title={tr("ui.biggerView")} aria-label={tr("ui.biggerView")}><Expand size={14} /></button>}
          </div>
          <div className={`st-monitor${isLiveFeed ? " is-output" : ""}`} onWheel={props.onWheelScroll ? (e) => props.onWheelScroll?.(e.deltaY) : undefined} onContextMenu={(e) => props.onMonitorMenu(contextFeed, e)}>
            <ScaledFrame title={frameTitle} src={frameUrl} cam={isLiveFeed ? props.liveCam : props.previewCam} />
            {overlay?.draft && !isAlternate && <DraftOverlay html={overlay.draft.html} sandbox={overlay.draft.sandbox} />}
            {props.pageScroll && <PageScroller value={props.pageScroll.value} onChange={props.pageScroll.onChange} />}
            {isLiveFeed && !hasLive && !props.liveCam?.enabled && (
              <span className="st-livemini__empty" aria-label={tr("ui.nothingLiveYet")}><MonitorOff size={22} /></span>
            )}
          </div>
        </div>
        <div className="st2-screen st2-screen--live">
          <LiveMonitor url={props.programUrl} cam={props.liveCam} onLiftBlack={props.onBlack} onContextMenu={(e) => props.onMonitorMenu("program", e)} />
        </div>
      </div>

      {isAlternate && props.hasLook && (
        <div className="st-altlook" role="group" aria-label={tr("ui.alternateOutputLook")}>
          <span>{tr("ui.alternateLook")}</span>
          <button type="button" className={props.alternateMode === "fullscreen" ? "is-on" : ""} aria-pressed={props.alternateMode === "fullscreen"} onClick={() => props.onAlternateMode("fullscreen")} title={tr("ui.useFullScreenWordsOnTheAlternate")}>
            <Monitor size={14} /> {tr("ui.fullScreen2")}
          </button>
          <button type="button" className={props.alternateMode === "lower-third" ? "is-on" : ""} aria-pressed={props.alternateMode === "lower-third"} onClick={() => props.onAlternateMode("lower-third")} title={tr("ui.useLowerThirdWordsOnTheAlternate")}>
            <PanelBottom size={14} /> {tr("ui.lowerThird")}
          </button>
        </div>
      )}

      <div className="st2-actions">
        {overlay ? (
          <>
            <button type="button" className="st2-send" onClick={overlay.onShow} disabled={!overlay.canShow}>
              <MonitorPlay size={17} /> <span>{tr("ui.showOverlay")}</span>
            </button>
            <button type="button" className="st2-clear" onClick={overlay.onHide} disabled={!overlay.canHide}>
              <X size={16} /> <span>{tr("ui.hideOverlay")}</span>
            </button>
          </>
        ) : (
          <>
            <div className="st2-sendwrap">
              <button type="button" className="st2-send" onClick={props.onGoLive} disabled={!props.canGoLive} title={props.previewFirst ? tr("ui.showPreviewOnTheScreenSpace") : tr("ui.sendToTheScreenSpace")}>
                <Monitor size={17} /> <span>{tr("ui.sendToScreen")}</span> <kbd>Space</kbd>
              </button>
              <button type="button" className="st2-sendmenu" onClick={openSendMenu} aria-haspopup="menu" aria-label={tr("ui.sendOptions")} title={props.previewFirst ? tr("ui.previewFirstIsOnChangeItHere") : tr("ui.showImmediatelyIsOnChangeItHere")}>
                <ChevronDown size={15} />
              </button>
            </div>
            <button type="button" className="st2-clear" onClick={props.onClear} disabled={!onAir} title={tr("ui.takeEverythingOffTheScreenItFades")}>
              <X size={16} /> <span>{tr("ui.clearScreen")}</span>
            </button>
          </>
        )}
      </div>

      {!overlay && (
        <div className="st2-display">
          <button type="button" className="st2-step" onClick={props.onPrev} title={tr("ui.previousOnTheScreenPageUp")} aria-label={tr("ui.previousSlide")}><ChevronLeft size={15} /></button>
          <button type="button" className="st2-step" onClick={props.onNext} title={tr("ui.nextOnTheScreenPageDown")} aria-label={tr("ui.nextSlide")}><ChevronRight size={15} /></button>
          {props.scenePicker}
          <span className="st2-display__gap" />
          <button type="button" className={`st2-toggle${props.blackOn ? " is-on" : ""}`} onClick={props.onBlack} aria-pressed={props.blackOn} title={props.blackOn ? tr("ui.showTheContentAgainAltB") : tr("ui.makeTheScreenBlackAltB")}>
            <Square size={14} /> <span>{tr("ui.black")}</span>
          </button>
          <button type="button" className={`st2-toggle${props.logoOn ? " is-on" : ""}`} onClick={props.onLogo} aria-pressed={props.logoOn} title={props.logoOn ? tr("ui.hideTheChurchLogo") : tr("ui.showTheChurchLogoOnTheScreen")}>
            <ImageIcon size={14} /> <span>{tr("ui.logo")}</span>
          </button>
          <button type="button" className="st2-toggle" onClick={() => setMax(true)} title={tr("ui.biggerView")} aria-label={tr("ui.biggerView")}>
            <Expand size={14} /> <span>{tr("ui.biggerView")}</span>
          </button>
          <button type="button" className={`st2-toggle${props.quickOpen ? " is-on" : ""}`} onClick={props.onQuickEdits} aria-pressed={props.quickOpen}>
            <Pencil size={14} /> <span>{tr("ui.quickEdits")}</span>
          </button>
        </div>
      )}

      {!overlay && cameraScene && props.cameraCard}
      {!overlay && props.notice && <p className="st2-notice" role="status">{props.notice}</p>}

      {props.graphicLive && props.onCloseGraphic && !overlay && (
        <div className="st-lo__gfx" role="status">
          <span className="st-lo__gfxdot" aria-hidden="true" />
          <span className="st-lo__gfxname" title={props.graphicLive.name}><small>{tr("ui.graphicOnTheScreen")}</small>{props.graphicLive.name}</span>
          <button type="button" className="st-lo__gfxclose" onClick={props.onCloseGraphic} title={tr("ui.takeTheGraphicOffTheScreenAlt")}>
            <X size={14} /> {tr("ui.remove")}
          </button>
        </div>
      )}

      {max && showFrame && (
        <StudioModal
          big
          title={isLiveFeed ? `${isAlternate ? i18n.t("ui.alternateOutput") : i18n.t("ui.mainOutput")} · ${liveText}` : tr("ui.preview4", { value: slideName(previewSlide) || tr("ui.nothingChosenYet") })}
          onClose={() => setMax(false)}
        >
          <div className="st-bigview">
            <ScaledFrame title={tr("ui.big", { frameTitle })} src={frameUrl} cam={isLiveFeed ? props.liveCam : props.previewCam} />
          </div>
        </StudioModal>
      )}

      {props.playback}
      <StudioMenu menu={menu} onClose={() => setMenu(null)} />
    </section>
  );
}
