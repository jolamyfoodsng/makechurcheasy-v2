/**
 * countdownResume.ts — carries a countdown on after OBS or the app was closed and opened again.
 *
 * The timer is an end time, so it never needs to be "caught up"; it only has to be found again:
 *  - a copy is kept inside OBS as well, because the Dock's own storage can be lost when OBS closes suddenly;
 *  - the page in OBS stays blank when OBS opened before the app, so a blank one is loaded again.
 */
import { readCountdownSession, writeCountdownSession, type CountdownLiveSession } from "./countdownLiveSession";
import { liveTimerOrNull, readLiveTimer, writeLiveTimer, type LiveTimerState } from "./stageTimer";

export type ObsCall = (requestType: string, requestData?: Record<string, unknown>) => Promise<unknown>;

const SLOT = { realm: "OBS_WEBSOCKET_DATA_REALM_GLOBAL", slotName: "mce-countdown-live" };

let backupTimer: ReturnType<typeof setTimeout> | null = null;

/** Copies the timer on screen (or that there is none) into OBS. Called on changes only, never on a tick. */
export function backUpLiveTimer(call: ObsCall): void {
  if (backupTimer) clearTimeout(backupTimer);
  backupTimer = setTimeout(() => {
    backupTimer = null;
    const live = readLiveTimer();
    const slotValue = live ? { live, session: readCountdownSession() } : null;
    void call("SetPersistentData", { ...SLOT, slotValue }).catch(() => { });
  }, 300);
}

/** Is any of the places the countdown was put still switched on in OBS? */
async function isStillShown(call: ObsCall, session: CountdownLiveSession): Promise<boolean> {
  let targets: Array<[string, string]> = [];
  try { targets = JSON.parse(session.targets) as Array<[string, string]>; } catch { return false; }
  for (const [sceneName, sourceName] of targets) {
    try {
      const { sceneItems } = await call("GetSceneItemList", { sceneName }) as { sceneItems: Array<{ sourceName: string; sceneItemEnabled?: boolean }> };
      if (sceneItems.some((item) => item.sourceName === sourceName && item.sceneItemEnabled)) return true;
    } catch { /* that scene is gone */ }
  }
  return false;
}

/**
 * The timer that is on screen. When the Dock has lost track of it, it is read back from OBS, but only
 * while OBS still shows it: a countdown taken off screen must not come back.
 */
export async function findLiveTimer(call: ObsCall): Promise<LiveTimerState | null> {
  const known = readLiveTimer();
  if (known) return known;
  try {
    const { slotValue } = await call("GetPersistentData", SLOT) as { slotValue?: { live?: LiveTimerState; session?: CountdownLiveSession | null } | null };
    const live = liveTimerOrNull(slotValue?.live);
    const session = slotValue?.session;
    if (!live || !session?.session || session.countdownId !== live.id || !await isStillShown(call, session)) return null;
    // Something may have been started while OBS was answering.
    const startedMeanwhile = readLiveTimer();
    if (startedMeanwhile) return startedMeanwhile;
    writeLiveTimer(live);
    writeCountdownSession(session);
    return live;
  } catch {
    return null;
  }
}

/** One flat colour, or nothing at all. A loaded countdown always has its time on it. */
export function isBlankPicture(rgba: ArrayLike<number>): boolean {
  for (let i = 4; i < rgba.length; i += 1) {
    if (Math.abs(rgba[i] - rgba[i % 4]) > 8) return false;
  }
  return true;
}

async function isBlankInObs(call: ObsCall, sourceName: string): Promise<boolean> {
  const { imageData } = await call("GetSourceScreenshot", { sourceName, imageFormat: "png", imageWidth: 320 }) as { imageData: string };
  const image = new Image();
  image.src = imageData;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context || !canvas.width || !canvas.height) return false;
  context.drawImage(image, 0, 0);
  return isBlankPicture(context.getImageData(0, 0, canvas.width, canvas.height).data);
}

const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

/**
 * Loads the countdown's pages again if they came up blank. A page that shows anything is never touched,
 * so a Dock reload in the middle of a service cannot make the countdown blink. True when one was reloaded.
 */
export async function reloadBlankPages(
  call: ObsCall,
  targets: Array<{ contentSourceName: string; backgroundSourceName: string }>,
  isBlank = isBlankInObs,
  pauseMs = 1500,
): Promise<boolean> {
  let reloaded = false;
  for (const { contentSourceName, backgroundSourceName } of targets) {
    try {
      // Twice: a page that is still loading, or fading in, is not a blank one.
      if (!await isBlank(call, contentSourceName)) continue;
      await wait(pauseMs);
      if (!await isBlank(call, contentSourceName)) continue;
      for (const inputName of [backgroundSourceName, contentSourceName]) {
        await call("PressInputPropertiesButton", { inputName, propertyName: "refreshnocache" }).catch(() => { });
      }
      reloaded = true;
    } catch { /* not in this OBS: nothing to load again */ }
  }
  return reloaded;
}

