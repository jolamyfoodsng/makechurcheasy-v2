/** VerseAiDiagnostics.tsx — hidden support panel (Ctrl+Alt+Shift+D) and the memory sample in the log. */
import { useEffect, useRef, useState } from "react";
import { usePerformanceMonitor } from "../../dock/usePerformanceMonitor";
import { lmDockService } from "../../services/lmDockService";

export default function VerseAiDiagnostics({ obsConnected }: { obsConnected: boolean }) {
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
    ["RAM", memorySupported ? `${perf.heapUsedMB} of ${perf.heapLimitMB} MB` : "Not available here"],
    ["Render", `${perf.fps} FPS, ${perf.avgFrameMs} ms a frame`],
    ["OBS", obsConnected ? "Connected" : "Not connected"],
    ["Speech", `${service.status}, session ${service.sessionToken}`],
    ["Timers", String(service.activeTimers)],
    ["Lines", `${service.entryCount} (${service.finalizedChunkCount} finished)`],
    ["Verses", `${service.queueCount} queued, ${service.suggestionCount} suggested`],
  ];
  return (
    <section className="vai-diagnostics" aria-label="Verse AI diagnostics">
      <header><h2>Verse AI diagnostics</h2><button type="button" className="app-btn" onClick={() => setOpen(false)}>Close</button></header>
      <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
  );
}
