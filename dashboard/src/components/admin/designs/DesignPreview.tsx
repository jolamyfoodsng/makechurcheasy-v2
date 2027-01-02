"use client";

/** A design at 1920×1080, scaled to its space, with the words it is given and its cameras marked. */
import { Camera } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Design } from "@/lib/designPackage";

const LENGTH = 300;
const LIVE_SAMPLES: Record<string, string> = {
  "bible-text": "Serve the LORD with gladness: come before his presence with singing.", "bible-reference": "Psalm 100:2", "bible-version": "KJV", "bible-reference-version": "Psalm 100:2 (KJV)",
  "worship-title": "Amazing Grace", "worship-lyrics": "Amazing grace! how sweet the sound,\nthat saved a wretch like me!", "worship-section": "Verse 1",
  "notes-heading": "Prayer for our city", "notes-text": "Lord, give us courage to love our neighbours.", "notes-footer": "1 Timothy 2:1–2",
};
const two = (value: number) => String(value).padStart(2, "0");

export function DesignPreview({ design, words }: { design: Pick<Design, "kind" | "html" | "cameras" | "fields" | "name">; words?: Record<string, string> }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0);
  const [ready, setReady] = useState(0);
  const [left, setLeft] = useState(LENGTH);
  const counts = design.kind === "countdown";

  useLayoutEffect(() => {
    const box = boxRef.current!;
    const measure = () => setScale(box.clientWidth / 1920);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const listen = (event: MessageEvent) => { if (event.source === frameRef.current?.contentWindow && event.data?.type === "mce-design-ready") setReady((count) => count + 1); };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);

  useEffect(() => {
    if (!counts) return;
    const timer = setInterval(() => setLeft((value) => (value > 0 ? value - 1 : LENGTH)), 1000);
    return () => clearInterval(timer);
  }, [counts]);

  useEffect(() => {
    if (!ready) return;
    const typed = Object.fromEntries(design.fields.map((field) => [field.key, words?.[field.key] ?? field.sample]));
    const minutes = two(Math.floor(left / 60)), seconds = two(left % 60);
    const live: Record<string, string> = counts ? { time: `${minutes}:${seconds}`, hours: "00", minutes, seconds, status: "" } : LIVE_SAMPLES;
    frameRef.current?.contentWindow?.postMessage({ type: "mce-design", values: { ...live, ...typed }, ...(counts ? { state: "running", progress: 1 - left / LENGTH } : {}) }, "*");
  }, [ready, words, design.fields, counts, left]);

  return (
    <div ref={boxRef} className="relative aspect-video w-full overflow-hidden rounded-lg border border-[var(--mce-admin-border)] bg-black">
      <div className="absolute left-0 top-0 h-[1080px] w-[1920px] origin-top-left" style={{ transform: `scale(${scale})` }}>
        {/* Closed off: the page cannot reach the dashboard or its sign-in. */}
        <iframe ref={frameRef} title={`Preview of ${design.name}`} sandbox="allow-scripts" srcDoc={design.html} className="h-full w-full border-0" style={{ colorScheme: "light" }} />
        {design.cameras.map((camera) => (
          <div
            key={camera.id}
            className="pointer-events-none absolute flex flex-col items-center justify-center gap-3 text-4xl font-semibold text-white"
            style={{
              left: camera.x, top: camera.y, width: camera.width, height: camera.height, borderRadius: camera.circle ? "50%" : camera.radius,
              background: camera.behind ? "transparent" : "#3f4650", outline: "4px dashed rgba(255,255,255,0.6)", outlineOffset: -4,
            }}
          >
            <Camera className="h-14 w-14" aria-hidden="true" />{camera.label}
          </div>
        ))}
      </div>
    </div>
  );
}
