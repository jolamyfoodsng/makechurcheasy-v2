/** VerseAiDiagnostics.tsx — hidden support panel (Ctrl+Alt+Shift+D) and the memory sample in the log. */
import i18n from "../../i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { usePerformanceMonitor } from "../../dock/usePerformanceMonitor";
import { lmDockService } from "../../services/lmDockService";

export default function VerseAiDiagnostics({ obsConnected }: { obsConnected: boolean }) {
  const { t: tr } = useTranslation();
  const [open, setOpen] = useState(false);
  const { current: perf, memorySupported } = usePerformanceMonitor(open);
  const perfRef = useRef(perf);
  perfRef.current = perf;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.altKey && event.shiftKey && event.key.toLowerCase() === "d") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const sample = () => {
      const now = perfRef.current;
      if (!memorySupported || now.heapUsedMB <= 0) return;
      const { status, activeTimers, entryCount } = lmDockService.getDiagnostics();
      const log = now.heapUsedMB >= 2000 ? console.error : now.heapUsedMB >= 1500 ? console.warn : console.info;
      log("[SpeechToScripture] Memory sample", { ...now, obsConnected, status, activeTimers, entryCount });
    };
    sample();
    const interval = window.setInterval(sample, 60_000);
    return () => window.clearInterval(interval);
  }, [obsConnected, memorySupported]);

  if (!open) return null;
  const service = lmDockService.getDiagnostics();
  const rows: Array<[string, string]> = [
    ["RAM", memorySupported ? i18n.t("ui.ofMb", { heapUsedMB: perf.heapUsedMB, heapLimitMB: perf.heapLimitMB }) : i18n.t("ui.notAvailableHere")],
    [i18n.t("ui.render"), i18n.t("ui.fpsMsAFrame", { fps: perf.fps, avgFrameMs: perf.avgFrameMs })],
    ["OBS", obsConnected ? i18n.t("ui.connected") : i18n.t("ui.notConnected")],
    [i18n.t("ui.speech"), i18n.t("ui.session", { status: service.status, sessionToken: service.sessionToken })],
    [i18n.t("ui.timers"), String(service.activeTimers)],
    [i18n.t("ui.lines2"), i18n.t("ui.finished2", { entryCount: service.entryCount, finalizedChunkCount: service.finalizedChunkCount })],
    [i18n.t("ui.verses2"), i18n.t("ui.queuedSuggested", { queueCount: service.queueCount, suggestionCount: service.suggestionCount })],
  ];
  return (
    <section className="vai-diagnostics" aria-label={tr("ui.verseAiDiagnostics")}>
      <header><h2>{tr("ui.verseAiDiagnostics")}</h2><button type="button" className="app-btn" onClick={() => setOpen(false)}>{tr("ui.close")}</button></header>
      <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
  );
}
