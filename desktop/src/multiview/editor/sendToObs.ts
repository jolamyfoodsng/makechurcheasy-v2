/** sendToObs.ts — builds a screen as a scene in OBS. Never changes what is live by itself. */

import { getNativeDockSettingsScope } from "../../services/localDockSettings";
import { obsService } from "../../services/obsService";
import type { LiveWords } from "../screens/livePacket";
import { applyScreen, coverTransform, readPageWords, screenPageName, shownCameras } from "../screens/screenLook";
import { saveCameraMask } from "../screens/screenMask";
import type { MultiviewScreen } from "../screens/screenModel";

/** Its own scene again, or a name no other scene has. */
export async function sceneFor(screen: Pick<MultiviewScreen, "name" | "obsScene">): Promise<string> {
  const names = new Set((await obsService.getSceneList()).map((scene) => scene.sceneName));
  if (screen.obsScene && names.has(screen.obsScene)) return screen.obsScene;
  const first = `MV: ${screen.name}`;
  let name = first;
  for (let number = 2; names.has(name); number += 1) name = `${first} ${number}`;
  return name;
}

export const isLive = async (sceneName: string) => (await obsService.getCurrentProgramScene()) === sceneName;

/**
 * Gives back whether OBS now has it in its own Preview. Without `words` the page keeps those it has.
 * `stay` leaves OBS Preview on the scene it shows.
 */
export async function sendToObs(screen: MultiviewScreen, sceneName: string, { words, stay }: { words?: LiveWords; stay?: boolean } = {}): Promise<{ inPreview: boolean }> {
  const video = await obsService.getVideoSettings();
  const cardId = `MCE Screen ${screen.id}`;
  const kept = words ? { words, at: Date.now() } : await obsService.call("GetInputSettings", { inputName: screenPageName(cardId, screen.items) })
    .then((answer) => readPageWords(answer?.inputSettings?.url), () => ({}));
  await applyScreen(obsService, {
    sceneName, cardId, items: screen.items, groups: screen.groups,
    cameraScenes: Object.fromEntries(shownCameras(screen).map((camera) => [camera.id, camera.scene])),
    canvas: { width: video.baseWidth, height: video.baseHeight },
    transform: coverTransform, saveMask: saveCameraMask,
    page: { ...kept, scope: getNativeDockSettingsScope() },
  });
  if (stay || !(await obsService.getStudioModeEnabled())) return { inPreview: false };
  await obsService.setCurrentPreviewScene(sceneName);
  return { inPreview: true };
}
