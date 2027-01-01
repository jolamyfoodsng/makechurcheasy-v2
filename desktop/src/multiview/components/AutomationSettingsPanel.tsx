import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useState } from "react";
import { Play, RefreshCw, Zap } from "../../components/icons/NativeIcons";
import {
  getAutomationRules,
  getMacros,
  setAutomationRuleEnabled,
  type StoredAutomationRule,
  type StoredMacro,
} from "../../services/automationStore";
import { automationRunner } from "../../services/automationRunner";

function describeStep(step: StoredMacro["steps"][number]): string {
  switch (step.type) {
    case "switch_scene": return i18n.t("ui.switchTo", { value: step.scene_name || i18n.t("ui.nounScene") });
    case "set_preview_scene": return i18n.t("ui.preview5", { value: step.scene_name || i18n.t("ui.nounScene") });
    case "start_stream": return i18n.t("ui.startStream");
    case "stop_stream": return i18n.t("ui.stopStream2");
    case "start_recording": return i18n.t("ui.startRecording2");
    case "stop_recording": return i18n.t("ui.stopRecording");
    case "toggle_mic": return i18n.t("ui.toggleMic");
    case "mute_mic": return i18n.t("ui.muteMic");
    case "unmute_mic": return i18n.t("ui.unmuteMic");
    case "enable_studio_mode": return i18n.t("ui.studioModeOn");
    case "disable_studio_mode": return i18n.t("ui.studioModeOff");
    case "delay": return i18n.t("ui.waitMs", { value: step.delay_ms ?? 1000 });
    case "run_macro": return i18n.t("ui.runAnotherMacro");
  }
}

function describeTrigger(rule: StoredAutomationRule): string {
  const scene = rule.trigger.scene_name;
  switch (rule.trigger.type) {
    case "scene_changed": return scene ? i18n.t("ui.sceneChangesTo", { scene }) : i18n.t("ui.anySceneChanges");
    case "stream_started": return i18n.t("ui.streamingStarts");
    case "stream_stopped": return i18n.t("ui.streamingStops");
    case "recording_started": return i18n.t("ui.recordingStarts");
    case "recording_stopped": return i18n.t("ui.recordingStops");
    case "time_reached": return i18n.t("ui.at", { value: rule.trigger.time || i18n.t("ui.theScheduledTime") });
    case "manual": return i18n.t("ui.manualOnly");
  }
}

export function AutomationSettingsPanel() {
  const { t: tr } = useTranslation();
  const [macros, setMacros] = useState<StoredMacro[]>([]);
  const [rules, setRules] = useState<StoredAutomationRule[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setMacros(getMacros());
    setRules(getAutomationRules());
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const runMacro = async (macro: StoredMacro) => {
    setStatus(tr("ui.running2", { name: macro.name }));
    try {
      await automationRunner.runMacro(macro.id);
      setStatus(tr("ui.completed2", { name: macro.name }));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <div className="settings-section">
      <div className="section-header">
        <h3 className="section-title">{tr("ui.automationLibrary")}</h3>
        <p className="section-desc">
          {tr("ui.macrosAndRulesAreStoredOnThis")}
        </p>
      </div>

      <div className="settings-card">
        <div className="switch-row">
          <div className="switch-left">
            <span className="switch-title">{tr("ui.desktopAutomationRunner")}</span>
            <span className="switch-subtitle">{tr("ui.enabledRulesWatchObsWhileMakechurcheazyIs")}</span>
          </div>
          <span className="mr-status-badge mr-status-on">{tr("ui.ready2")}</span>
        </div>
        {status && <p className="form-hint" style={{ margin: "12px 0 0" }}>{status}</p>}
        <div className="mr-status-actions" style={{ marginTop: 16 }}>
          <button className="action-btn secondary" onClick={refresh} type="button">
            <RefreshCw size={14} /> {tr("ui.refreshLibrary")}
          </button>
        </div>
      </div>

      <div className="section-header" style={{ marginTop: 24 }}>
        <h3 className="section-title">{tr("ui.macros")}{macros.length})</h3>
      </div>
      <div className="settings-card">
        {macros.length === 0 ? (
          <p className="mr-empty-state">{tr("ui.createTheFirstMacroFromTheMobile")}</p>
        ) : macros.map((macro) => (
          <div className="mr-device-item" key={macro.id}>
            <div className="mr-device-info">
              <Play size={16} className="mr-device-icon" />
              <span className="mr-device-name">{macro.name}</span>
              <span className="mr-device-last">{macro.steps.map(describeStep).join(" → ")}</span>
            </div>
            <div className="mr-device-actions">
              <button className="action-btn small primary" onClick={() => void runMacro(macro)} type="button">
                <Play size={13} /> {tr("ui.run")}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="section-header" style={{ marginTop: 24 }}>
        <h3 className="section-title">{tr("ui.automations2")}{rules.length})</h3>
      </div>
      <div className="settings-card">
        {rules.length === 0 ? (
          <p className="mr-empty-state">{tr("ui.createAnAutomationFromTheMobileApp")}</p>
        ) : rules.map((rule) => (
          <div className="mr-device-item" key={rule.id}>
            <div className="mr-device-info">
              <Zap size={16} className="mr-device-icon" />
              <span className="mr-device-name">{rule.name}</span>
              <span className="mr-device-last">{describeTrigger(rule)}</span>
            </div>
            <div className="mr-device-actions">
              <label className="switch-toggle-label" title={rule.enabled ? tr("ui.disableAutomation") : tr("ui.enableAutomation")}>
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={(event) => {
                    setAutomationRuleEnabled(rule.id, event.target.checked);
                    refresh();
                  }}
                />
                <span className="switch-slider"></span>
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
