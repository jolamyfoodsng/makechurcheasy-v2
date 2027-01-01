/** useMediaImport.ts — brings a picture or video into Media, within the plan's room, and gives it back. */

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { registerDockMediaItem, uploadFileToDock } from "../../dock/dockUploadService";
import { getAllMedia } from "../../library/libraryDb";
import type { MediaItem } from "../../library/libraryTypes";
import { importMediaPaths, isTauriRuntime, mediaKindForPath, pickMediaPaths, REFERENCE_MEDIA_EXTENSIONS } from "../../library/mediaReferences";
import { getUserPlanLimits } from "../../services/licenseService";
import { getMediaKind } from "../../services/mediaValidation";

const extensionsFor = (only?: "image") => REFERENCE_MEDIA_EXTENSIONS.filter((ext) => { const kind = mediaKindForPath(`a.${ext}`); return only ? kind === only : kind !== "audio"; });

/** One file from the computer, for where the app's own file picker is not there. */
export function chooseFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

export function useMediaImport(onProblem: (problem: "failed" | "images" | "videos") => void) {
  const { user } = useAuth();
  const [library, setLibrary] = useState<MediaItem[]>([]);
  const [importing, setImporting] = useState(false);

  const refresh = useCallback(async () => {
    const media = await getAllMedia().catch(() => []);
    setLibrary(media.filter((item) => item.type !== "audio"));
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  /** If what the plan has left cannot be counted, nothing is added. */
  const hasRoom = useCallback(async (kind: "image" | "video"): Promise<boolean> => {
    const limits = getUserPlanLimits(user);
    const limit = kind === "image" ? limits.images : limits.videos;
    if (limit === Infinity || limit === -1) return true;
    if ((await getAllMedia()).filter((media) => media.type === kind).length < limit) return true;
    onProblem(kind === "image" ? "images" : "videos");
    return false;
  }, [onProblem, user]);

  const bring = useCallback(async (only?: "image"): Promise<MediaItem | null> => {
    setImporting(true);
    const usable = (kind: string | null): kind is "image" | "video" => kind === "image" || (!only && kind === "video");
    try {
      if (isTauriRuntime()) {
        const [path] = await pickMediaPaths({ multiple: false, extensions: extensionsFor(only) });
        if (!path) return null;
        const kind = mediaKindForPath(path);
        if (!usable(kind)) { onProblem("failed"); return null; }
        if (!(await hasRoom(kind))) return null;
        const { saved } = await importMediaPaths([path]);
        if (!saved[0]) onProblem("failed");
        return saved[0] ?? null;
      }
      const file = await chooseFile(only ? "image/*" : "image/*,video/*");
      if (!file) return null;
      const kind = getMediaKind(file);
      if (!usable(kind)) { onProblem("failed"); return null; }
      if (!(await hasRoom(kind))) return null;
      const { item, error } = await uploadFileToDock(file);
      if (error || !item) { onProblem("failed"); return null; }
      await registerDockMediaItem(item);
      return item;
    } catch (error) {
      console.warn("[MultiviewEditor] import failed:", error);
      onProblem("failed");
      return null;
    } finally {
      setImporting(false);
      void refresh();
    }
  }, [hasRoom, onProblem, refresh]);

  return { library, importing, bring, refresh };
}
