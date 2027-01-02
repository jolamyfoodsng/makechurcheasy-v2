/** DesignFrame.tsx — an uploaded design's page, closed off from the app, with the words it is given. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getOverlayBaseUrlSync } from "../services/overlayUrl";

export default function DesignFrame({ page, message }: {
  page: string;
  /** Sent when the page opens and each time it changes, so keep it the same object while nothing changed. */
  message: object;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [opened, setOpened] = useState(0);
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source === ref.current?.contentWindow && (event.data as { type?: unknown } | null)?.type === "mce-design-ready") setOpened((count) => count + 1);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);
  useEffect(() => { if (opened) ref.current?.contentWindow?.postMessage(message, "*"); }, [opened, message]);
  return (
    <iframe
      ref={ref} src={`${getOverlayBaseUrlSync()}${page}`} sandbox="allow-scripts" loading="lazy" tabIndex={-1} aria-hidden="true" title=""
      // Dark mode would otherwise paint a white page behind a see-through design.
      style={{ width: "100%", height: "100%", border: 0, display: "block", pointerEvents: "none", colorScheme: "light" }}
    />
  );
}

/** The page at 1920×1080, scaled to the width it is given. */
export function DesignPicture(props: { page: string; message: object }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const box = ref.current!;
    const measure = () => setScale(box.clientWidth / 1920);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      <div style={{ position: "absolute", width: 1920, height: 1080, transform: `scale(${scale})`, transformOrigin: "0 0" }}><DesignFrame {...props} /></div>
    </div>
  );
}
