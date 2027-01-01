/**
 * LiveMonitor.tsx — what the congregation sees right now, always in the same place beside Preview.
 *
 * The picture is the real output page and the name comes from the program state, so it is right whoever
 * changed the screen (the Studio, the Dock or Verse AI). When the screen is black it says so, and
 * pressing the notice brings the content back.
 */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { useSyncExternalStore, type MouseEvent } from "react";
import { getProgramState, subscribeProgram, type StudioProgramState } from "../studioEngine";
import { ScaledFrame, type CamOverlay } from "./PreviewPanel";

export type LiveTone = "live" | "black" | "logo" | "empty";

/** The tag and name shown under the Live screen. */
export function describeLive(state: Pick<StudioProgramState, "screen" | "active" | "media" | "live" | "camera">): { tone: LiveTone; tag: string; name: string } {
  const item = state.active || state.media ? state.live?.label || i18n.t("ui.onTheScreen") : "";
  if (state.screen === "black") return { tone: "black", tag: "BLACK", name: item ? i18n.t("ui.isHidden", { item }) : i18n.t("ui.theScreenIsBlack") };
  if (state.screen === "logo") return { tone: "logo", tag: "LOGO", name: item ? i18n.t("ui.isHidden", { item }) : i18n.t("ui.churchLogo") };
  if (item) return { tone: "live", tag: "LIVE", name: item };
  if (state.camera?.enabled && state.camera.layout !== "hidden") return { tone: "live", tag: "LIVE", name: i18n.t("ui.camera3") };
  return { tone: "empty", tag: "LIVE", name: i18n.t("ui.nothingOnTheScreen") };
}

type LiveSnapshot = ReturnType<typeof describeLive> & { covered: boolean };
let lastSnapshot: LiveSnapshot | null = null;

/** The same object until what is on the screen changes: every Preview click changes the program state too. */
export function liveSnapshot(): LiveSnapshot {
  const state = getProgramState();
  const next = { ...describeLive(state), covered: state.screen !== "live" };
  if (!lastSnapshot || lastSnapshot.tone !== next.tone || lastSnapshot.tag !== next.tag || lastSnapshot.name !== next.name || lastSnapshot.covered !== next.covered) lastSnapshot = next;
  return lastSnapshot;
}

interface LiveMonitorProps {
  url: string;
  cam?: CamOverlay;
  onLiftBlack: () => void;
  onContextMenu: (event: MouseEvent<HTMLDivElement>) => void;
}

export default function LiveMonitor({ url, cam, onLiftBlack, onContextMenu }: LiveMonitorProps) {
  const { t: tr } = useTranslation();
  const { tone, tag, name, covered } = useSyncExternalStore(subscribeProgram, liveSnapshot);
  return (
    <div className={`st-monitor st-livemon is-output is-${tone}`} onContextMenu={onContextMenu}>
      <div className="st-livemon__screen">
        {/* The camera is drawn over the page, so it goes away with the page when the screen is covered. */}
        <ScaledFrame title={tr("ui.liveWhatIsOnTheScreen")} src={url} cam={cam && covered ? { ...cam, enabled: false } : cam} />
        {tone === "black" && (
          <button type="button" className="st-livemon__black" onClick={onLiftBlack} title={tr("ui.showTheContentAgainAltB")}>
            <strong>{tr("ui.screenIsBlack")}</strong>
            <span>{tr("ui.pressToShowAgain")}</span>
          </button>
        )}
      </div>
      <div className="st-monitor__label" role="status">
        <span className={`st-tag ${tone === "live" ? "st-tag--live" : "st-tag--covered"}`}>{tag}</span>
        <span className="st-monitor__name" title={name}>{name}</span>
      </div>
    </div>
  );
}
