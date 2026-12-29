import { useEffect, useRef, useState } from "react";

/**
 * A preview iframe that only exists while it is on (or near) the screen.
 *
 * The Broadcast Graphics library shows dozens of previews. Starting them all at once froze
 * the page the first time it opened. This frame:
 *  - builds its preview page only when it first scrolls near the screen,
 *  - starts frames one at a time with a short gap, so the page stays responsive,
 *  - holds a still picture, and only moves while the pointer or keyboard focus is on its card,
 *  - removes the iframe again when it scrolls far away, to keep memory low.
 */

interface LazyPreviewFrameProps {
  /** Builds the preview page. Called when the frame is first needed. */
  buildHtml: () => string;
  /** Build the page again when this changes (for example a saved graphic was edited). */
  cacheKey: string;
  className?: string;
  sandbox?: string;
  title: string;
}

/** Gap between two frames starting up. */
const MOUNT_GAP_MS = 90;
/** How far outside the scrolling area a frame is already prepared. */
const PRELOAD_MARGIN = "200px 0px";

let nextMountAt = 0;

/** Milliseconds from now at which the next frame may start. */
function reserveMountSlot(): number {
  const now = Date.now();
  nextMountAt = Math.max(nextMountAt, now) + MOUNT_GAP_MS;
  return nextMountAt - now - MOUNT_GAP_MS;
}

/**
 * The element this one scrolls in. The app scrolls inside its layout, not the window. A wrapper
 * that may scroll but is as tall as its content doesn't count: everything in it would be "visible".
 */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    if (/(auto|scroll|overlay)/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

export default function LazyPreviewFrame({
  buildHtml,
  cacheKey,
  className,
  sandbox,
  title,
}: LazyPreviewFrameProps) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const cacheRef = useRef<{ key: string; html: string } | null>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setNear(entry.isIntersecting);
      },
      { root: scrollParent(holder), rootMargin: PRELOAD_MARGIN },
    );
    observer.observe(holder);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!near) {
      setReady(false);
      return;
    }
    const timer = window.setTimeout(() => setReady(true), reserveMountSlot());
    return () => window.clearTimeout(timer);
  }, [near]);

  // Move only while the card is pointed at or focused.
  useEffect(() => {
    const card = holderRef.current?.parentElement;
    if (!card || !ready) return;
    const move = (on: boolean) => {
      const frame = frameRef.current;
      if (!frame || (on && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)) return;
      frame.contentWindow?.postMessage({ type: on ? "mce-kx-play" : "mce-kx-stop" }, "*");
      // Tickers and plain HTML designs move with CSS.
      frame.contentDocument?.documentElement.classList.toggle("mce-still", !on);
    };
    let active = false;
    const start = () => { if (!active) { active = true; move(true); } };
    const stop = () => {
      if (active && !card.matches(":hover") && !card.contains(document.activeElement)) { active = false; move(false); }
    };
    const leave = () => { if (active) { active = false; move(false); } };
    card.addEventListener("pointerenter", start);
    card.addEventListener("pointerleave", leave);
    card.addEventListener("focusin", start);
    card.addEventListener("focusout", stop);
    return () => {
      card.removeEventListener("pointerenter", start);
      card.removeEventListener("pointerleave", leave);
      card.removeEventListener("focusin", start);
      card.removeEventListener("focusout", stop);
    };
  }, [ready]);

  let html = "";
  if (ready) {
    if (!cacheRef.current || cacheRef.current.key !== cacheKey) {
      cacheRef.current = { key: cacheKey, html: buildHtml() };
    }
    html = cacheRef.current.html;
  }

  return (
    <div ref={holderRef} style={{ width: "100%", aspectRatio: "16 / 9" }}>
      {ready && (
        <iframe ref={frameRef} className={className} srcDoc={html} sandbox={sandbox} title={title} tabIndex={-1} aria-hidden="true" />
      )}
    </div>
  );
}
