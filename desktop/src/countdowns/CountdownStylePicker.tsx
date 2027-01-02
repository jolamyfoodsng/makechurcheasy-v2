/**
 * CountdownStylePicker — "Choose a style" gallery for new countdowns.
 * Every style is a layer design the user can edit freely afterwards.
 */
import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useMemo, useState } from "react";
import { Lock, X } from "../components/icons/NativeIcons";
import ThemeLayoutPreview from "../themes/layout/ThemeLayoutPreview";
import { COUNTDOWN_PRESETS, type CountdownPreset } from "./layouts/presets";
import PlanLimitModal from "../components/PlanLimitModal";
import { isCountdownPresetLocked, lockedTimeDesignMessage, openFirst } from "./timeLocks";
import { buildCountdownContent } from "./countdownTime";

interface Props {
  onPick: (presetId: string) => void;
  onClose: () => void;
  /** Ready-made designs the plan opens (-1 = all). */
  designLimit: number;
}

function Thumb({ preset }: { preset: CountdownPreset }) {
  const content = useMemo(
    () => buildCountdownContent({ ...preset.sample, speaker: i18n.t("ui.speakerName") }),
    [preset],
  );
  return (
    <div style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: 8, overflow: "hidden", background: "#000", position: "relative" }}>
      <ThemeLayoutPreview layout={preset.layout} content={content} />
    </div>
  );
}

export default function CountdownStylePicker({ onPick, onClose, designLimit }: Props) {
  const { t: tr } = useTranslation();
  const [askUpgrade, setAskUpgrade] = useState(false);
  const isLocked = (preset: CountdownPreset) => isCountdownPresetLocked(preset.id, designLimit);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr("ui.chooseACountdownStyle")}
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(5,8,16,0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "min(1180px, 100%)", maxHeight: "100%", display: "flex", flexDirection: "column", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, boxShadow: "0 30px 80px rgba(0,0,0,0.6)" }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 750, color: "var(--text-primary)" }}>{tr("ui.chooseAStyle")}</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>{tr("ui.everyStyleIsFullyEditableMoveResize")}</div>
          </div>
          <button type="button" onClick={onClose} aria-label={tr("ui.close")} style={{ background: "transparent", border: "none", color: "var(--text-secondary)", cursor: "pointer", padding: 6 }}>
            <X size={18} />
          </button>
        </div>
        <div style={{ overflowY: "auto", padding: 20, display: "grid", gridAutoRows: "max-content", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
          {openFirst(COUNTDOWN_PRESETS, isLocked).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => (isLocked(preset) ? setAskUpgrade(true) : onPick(preset.id))}
              style={{ textAlign: "left", background: "var(--surface-raised)", border: "1px solid var(--border)", borderRadius: 12, padding: 10, cursor: "pointer", color: "var(--text-primary)" }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "var(--primary)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--border)"; }}
            >
              <Thumb preset={preset} />
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 700, marginTop: 10 }}>
                {preset.name}
                {isLocked(preset) && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, marginLeft: "auto", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                    <Lock size={12} /> {tr("ui.growthPlan2")}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2, lineHeight: 1.4 }}>{preset.description}</div>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onPick("classic")}
            style={{ textAlign: "left", background: "var(--surface-raised)", border: "1px dashed var(--border-strong)", borderRadius: 12, padding: 10, cursor: "pointer", color: "var(--text-primary)", display: "flex", flexDirection: "column", justifyContent: "center" }}
          >
            <div style={{ fontSize: 14, fontWeight: 700 }}>{tr("ui.classicCountdown")}</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4, lineHeight: 1.4 }}>{tr("ui.simpleRingAndTimerTextWithA")}</div>
          </button>
        </div>
        <PlanLimitModal
          open={askUpgrade}
          onClose={() => setAskUpgrade(false)}
          title={tr("ui.thisDesignIsLocked")}
          message={lockedTimeDesignMessage("countdown", designLimit)}
          requiredPlan="growth"
          benefit={i18n.t("ui.everyCountdownAndClockDesign")}
          reason="countdown_design_locked"
        />
      </div>
    </div>
  );
}
