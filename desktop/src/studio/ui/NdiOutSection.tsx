/**
 * NdiOutSection.tsx — "Connect with NDI" in the Studio settings: send the Alternate output
 * (see-through, e.g. a Lower Third) or Program to vMix, OBS (DistroAV) and other NDI® receivers.
 */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Lock, Radio, Square } from "../../components/icons/NativeIcons";
import { isMacPlatform } from "../shortcuts";
import { useAuth } from "../../contexts/AuthContext";
import { getEffectivePlan } from "../../services/licenseService";
import { isProUnlocked } from "../../services/proLicense";
import { openDashboardSubscriptionPlans } from "../../services/subscriptionNavigation";
import {
  getNdiOutStatus,
  onNdiOutChange,
  readSavedNdiFeed,
  refreshNdiOut,
  startNdiOut,
  stopNdiOut,
  type NdiOutFeed,
} from "../studioNdiOut";

export default function NdiOutSection() {
  const { t: tr } = useTranslation();
  const { user } = useAuth();
  const canUseAlternateOutput = getEffectivePlan(user) !== "free" || isProUnlocked();
  const [status, setStatus] = useState(getNdiOutStatus);
  const [feed, setFeed] = useState<NdiOutFeed>(() => canUseAlternateOutput && getNdiOutStatus().feed !== "program" ? readSavedNdiFeed() : "program");
  const [busy, setBusy] = useState(false);
  const mac = isMacPlatform();

  useEffect(() => {
    const off = onNdiOutChange(setStatus);
    void refreshNdiOut();
    return off;
  }, []);

  useEffect(() => {
    if (!canUseAlternateOutput && feed === "alt") setFeed("program");
    if (!canUseAlternateOutput && status.running && status.feed === "alt") void stopNdiOut();
  }, [canUseAlternateOutput, feed, status.running, status.feed]);

  const connect = async (next: NdiOutFeed) => {
    if (next === "alt" && !canUseAlternateOutput) {
      void openDashboardSubscriptionPlans();
      return;
    }
    setBusy(true);
    try { await startNdiOut(next); } finally { setBusy(false); }
  };
  const disconnect = async () => {
    setBusy(true);
    try { await stopNdiOut(); } finally { setBusy(false); }
  };
  const pickFeed = (next: NdiOutFeed) => {
    if (next === "alt" && !canUseAlternateOutput) {
      void openDashboardSubscriptionPlans();
      return;
    }
    setFeed(next);
    // Already sending: switch over straight away.
    if (status.running) void connect(next);
  };

  const watching = status.connections === 1 ? "1 receiver is watching" : i18n.t("ui.receiversAreWatching", { connections: status.connections });

  return (
    <section className="st-set">
      <h3><Radio size={14} /> {tr("ui.connectWithNdi2")}</h3>
      <select value={feed} onChange={(e) => pickFeed(e.target.value as NdiOutFeed)} aria-label={tr("ui.whatToSendOverNdi")} disabled={!mac || busy}>
        <option value="alt" disabled={!canUseAlternateOutput}>{tr("ui.alternateOutputSeeThroughToLayOver")}</option>
        <option value="program">{tr("ui.programExactlyWhatTheScreenShows")}</option>
      </select>
      {!canUseAlternateOutput && (
        <p className="st-set__hint">{tr("ui.alternateOutputOverNdiIsAPro")} <button type="button" className="st-linkbtn" onClick={() => void openDashboardSubscriptionPlans()}><Lock size={12} /> {tr("ui.unlockPro")}</button></p>
      )}
      <div className="st-set__buttons">
        <button type="button" className="studio-btn studio-btn--primary" disabled={!mac || busy} onClick={() => void connect(feed)}>
          <Radio size={14} /> {status.running ? tr("ui.reconnect") : tr("ui.connectWithNdi")}
        </button>
        {status.running && (
          <button type="button" className="studio-btn" disabled={busy} onClick={() => void disconnect()}><Square size={14} /> {tr("ui.stopNdi")}</button>
        )}
      </div>
      {!mac ? (
        <p className="st-set__hint">{tr("ui.sendingOverNdiWorksOnMacFor")}</p>
      ) : status.error ? (
        <p className="st-set__hint" role="alert">{status.error}</p>
      ) : status.running ? (
        <p className="st-set__hint">
          {tr("ui.sendingAs")} <strong>{status.sourceName || "MakeChurchEazy"}</strong>. {status.connections > 0 ? `${watching}.` : tr("ui.noReceiverIsWatchingYet")}
        </p>
      ) : (
        <p className="st-set__hint">{tr("ui.notSendingInstallTheFreeNdiTools")}</p>
      )}
      <p className="st-set__hint">
        {tr("ui.onTheSwitcherSameNetworkInVmix")}
      </p>
    </section>
  );
}
