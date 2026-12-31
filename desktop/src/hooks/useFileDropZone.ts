/**
 * useFileDropZone — drop files anywhere on a page.
 *
 * In the app, drops arrive as native events with paths; only the topmost screen listening gets them.
 * In a plain browser they are DOM events, kept from reaching App.tsx, which would add the file to Media.
 * Spread `dropProps` on the page element.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import { listenForNativeFileDrops } from "../library/mediaReferences";

interface FileDropZoneOptions {
  enabled: boolean;
  onFiles: (files: File[]) => void;
  onPaths: (paths: string[]) => void;
}

export function useFileDropZone(options: FileDropZoneOptions) {
  const { enabled } = options;
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    depth.current = 0;
    setDragging(false);
    if (!enabled) return;
    let stopped = false;
    let stop: (() => void) | null = null;
    listenForNativeFileDrops({
      onHover: setDragging,
      onDrop: (paths) => latest.current.onPaths(paths),
    }).then((unlisten) => {
      if (stopped) unlisten();
      else stop = unlisten;
    }).catch((error) => console.warn("[useFileDropZone] Drag and drop is not available:", error));
    return () => {
      stopped = true;
      stop?.();
    };
  }, [enabled]);

  /** True for a file drag this page should handle; also claims the event. */
  const claim = useCallback((event: DragEvent): boolean => {
    if (!latest.current.enabled || !Array.from(event.dataTransfer.types).includes("Files")) return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }, []);

  return {
    dragging,
    dropProps: {
      onDragEnter: (event: DragEvent) => {
        if (!claim(event)) return;
        depth.current += 1;
        setDragging(true);
      },
      onDragOver: (event: DragEvent) => { claim(event); },
      onDragLeave: (event: DragEvent) => {
        if (!claim(event)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setDragging(false);
      },
      onDrop: (event: DragEvent) => {
        if (!claim(event)) return;
        depth.current = 0;
        setDragging(false);
        latest.current.onFiles(Array.from(event.dataTransfer.files));
      },
    },
  };
}
