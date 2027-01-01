/** useObsSources.ts — the scenes and sources OBS has for cameras, and one still picture of each camera in use. */

import { useEffect, useMemo, useState } from "react";
import { obsService } from "../../services/obsService";
import type { CameraItem, ScreenItem } from "../screens/screenModel";
import type { CameraShot } from "../screens/ScreenStage";

/** The app's own scenes: showing one of these inside itself would loop or repeat what is on screen. */
const OWN = /^(MV: |MCE )|::/;
/** Sources that are not a picture of their own. */
const NO_PICTURE = /audio|wasapi|pulse|alsa|text_|color_source|browser_source/;

export function useObsSources(items: ScreenItem[]) {
  const [found, setFound] = useState<{ connected: boolean; scenes: string[]; inputs: string[] }>({ connected: obsService.status === "connected", scenes: [], inputs: [] });
  const [pictures, setPictures] = useState<Record<string, string>>({});

  useEffect(() => {
    let gone = false;
    const read = async () => {
      if (obsService.status !== "connected") { setFound({ connected: false, scenes: [], inputs: [] }); return; }
      const [scenes, inputs] = await Promise.all([
        obsService.getSceneList().then((list) => list.map((scene) => scene.sceneName), () => []),
        obsService.getInputList().then((list) => list.filter((input) => !NO_PICTURE.test(input.inputKind)).map((input) => input.inputName), () => []),
      ]);
      if (!gone) setFound({ connected: true, scenes: scenes.filter((name) => !OWN.test(name)), inputs: inputs.filter((name) => !OWN.test(name)) });
    };
    void read();
    const off = obsService.onStatusChange(() => void read());
    return () => { gone = true; off(); };
  }, []);

  const wanted = [...new Set(items.flatMap((item) => (item.kind === "camera" && item.scene ? [item.scene] : [])))].sort().join("\n");
  useEffect(() => {
    if (!found.connected || !wanted) return;
    let gone = false;
    void (async () => {
      // One at a time, and only once: a picture here must not slow a service down.
      for (const name of wanted.split("\n")) {
        const url = await obsService.getSourceScreenshot(name, 960);
        if (gone) return;
        if (url) setPictures((all) => ({ ...all, [name]: url }));
      }
    })();
    return () => { gone = true; };
  }, [found.connected, wanted]);

  const cameras = items.filter((item): item is CameraItem => item.kind === "camera");
  const key = cameras.map((camera) => `${camera.id}:${camera.scene}`).join("|");
  const shots = useMemo(() => Object.fromEntries(cameras.flatMap((camera) => (pictures[camera.scene] ? [[camera.id, { url: pictures[camera.scene] } as CameraShot]] : []))),
    // The pictures depend only on which camera shows which scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, pictures]);
  return { ...found, shots };
}
