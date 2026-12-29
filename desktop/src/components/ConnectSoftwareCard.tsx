/**
 * ConnectSoftwareCard.tsx — "Connect to OBS or vMix", at the top of the dashboard.
 *
 * Shown until the streaming software is connected. Each button opens that software's setup page.
 * Hidden for churches that chose Studio, which needs no other software.
 * Styles: connectSoftwareCard.css (theme tokens only, see docs/DESIGN_SYSTEM.md).
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "./icons/NativeIcons";
import { ChurchMark, VmixMark } from "./icons/AppMarks";
import { OBS_LOGO_BASE64 } from "../assets/obsLogoBase64";
import type { PreferredWorkspace } from "../services/workspacePreference";
import "./connectSoftwareCard.css";

/** Time for the app's own automatic OBS connection, so the card does not flash on every visit. */
const SETTLE_MS = 2500;

/** One look at vMix when the dashboard opens, only for churches that use it. */
async function isVmixReachable(): Promise<boolean> {
  try {
    const { VmixClient, loadVmixSettings } = await import("../services/vmixClient");
    await new VmixClient(loadVmixSettings()).getStatus();
    return true;
  } catch {
    return false;
  }
}

/** Whether the dashboard should ask the user to connect their streaming software. */
export function useNeedsConnection(workspace: PreferredWorkspace | null, obsConnected: boolean): boolean {
  const [settled, setSettled] = useState(false);
  const [vmixConnected, setVmixConnected] = useState(false);

  useEffect(() => {
    if (workspace === "studio") return;
    let active = true;
    const wait = new Promise((resolve) => window.setTimeout(resolve, SETTLE_MS));
    const check = workspace === "vmix"
      ? isVmixReachable().then((reachable) => { if (active) setVmixConnected(reachable); })
      : Promise.resolve();
    void Promise.all([wait, check]).then(() => { if (active) setSettled(true); });
    return () => { active = false; };
  }, [workspace]);

  return settled && workspace !== "studio" && !obsConnected && !vmixConnected;
}

/** MakeChurchEazy joined by lines to OBS and vMix. Decoration only. */
function ConnectionDrawing() {
  return (
    <div className="connect-card__drawing" aria-hidden="true">
      <span className="connect-card__node connect-card__node--app">
        <ChurchMark height={56} />
      </span>
      <svg className="connect-card__lines" viewBox="0 0 72 136" width="72" height="136" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M0 68h16c14 0 14-8 14-20s0-20 16-20h26M16 68c14 0 14 8 14 20s0 20 16 20h26" />
      </svg>
      <span className="connect-card__apps">
        <span className="connect-card__node"><img src={OBS_LOGO_BASE64} alt="" width={36} height={36} /></span>
        <span className="connect-card__node"><VmixMark size={30} /></span>
      </span>
    </div>
  );
}

export default function ConnectSoftwareCard({
  workspace,
  onSetUp,
}: {
  workspace: PreferredWorkspace | null;
  onSetUp: (software: "obs" | "vmix") => void;
}) {
  const { t } = useTranslation();
  // One filled button: the software this church uses, OBS until they choose.
  const main = workspace === "vmix" ? "vmix" : "obs";
  const button = (id: "obs" | "vmix") => `connect-card__btn${main === id ? " connect-card__btn--primary" : ""}`;
  return (
    <section className="connect-card" aria-labelledby="connect-card-title">
      <div className="connect-card__copy">
        <h2 id="connect-card-title" className="connect-card__title">{t("home.connect.title")}</h2>
        <p className="connect-card__text">{t("home.connect.text")}</p>
        <div className="connect-card__actions">
          <button type="button" className={button("obs")} onClick={() => onSetUp("obs")}>
            <img src={OBS_LOGO_BASE64} alt="" width={26} height={26} />
            <span>{t("home.connect.setUpObs")}</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          <button type="button" className={button("vmix")} onClick={() => onSetUp("vmix")}>
            <VmixMark size={22} />
            <span>{t("home.connect.setUpVmix")}</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <ConnectionDrawing />
    </section>
  );
}
