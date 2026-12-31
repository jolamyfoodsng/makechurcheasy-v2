/**
 * countdownBundle.ts — export a countdown to one file and import it again, pictures and all.
 *
 *   countdown.json   the countdown exactly as designed (layers, fonts, colours, length)
 *   media/<path>     every picture or video from the uploads folder that it points at
 *
 * Works like a theme file (themes/themeBundle.ts). Import copies the media into this computer's
 * uploads folder and returns a NEW countdown (new id), so nothing already saved is overwritten.
 * A plain .json (a countdown with no media) also imports. Saving the result is the caller's job.
 *
 * The file keeps the ready-made design it started from, so the plan's design limit applies to
 * imported countdowns too. A design this app doesn't know is refused, because it could never lock.
 */
import JSZip from "jszip";
import { nanoid } from "nanoid";
import {
  BUNDLE_MEDIA_DIR,
  MAX_BUNDLE_BYTES,
  collectUploadRefsIn,
  encodeRel,
  overlayBase,
  restoreMediaFiles,
  rewriteUploadRefs,
  saveBytes,
} from "../dock/dockSessionBundle";
import { createDefaultCountdown } from "./countdownDefaults";
import { RETIRED_PRESET_IDS, countdownPresetById } from "./layouts/presets";
import type { CountdownConfig } from "./types";

export const COUNTDOWN_BUNDLE_FILE = "countdown.json";
const BUNDLE_KIND = "makechurcheazy-countdown";
const BUNDLE_VERSION = 1;
const NOT_A_COUNTDOWN = "This file is not a MakeChurchEazy countdown.";

interface CountdownEnvelope {
  kind: typeof BUNDLE_KIND;
  version: number;
  exportedAt: string;
  countdown: CountdownConfig;
}

export interface CountdownExportResult {
  cancelled: boolean;
  savedPath: string | null;
  missingMedia: string[];
}

export interface CountdownImportResult {
  countdown: CountdownConfig;
  warnings: string[];
}

/** The plan does not include the design this countdown was made from. */
export class CountdownDesignLockedError extends Error {
  constructor() {
    super("Your plan does not include this countdown's design.");
    this.name = "CountdownDesignLockedError";
  }
}

function fileStem(name: string): string {
  return name.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "countdown";
}

/** Scene names belong to one computer's OBS, so an imported countdown must not switch scenes by itself. */
function withoutSceneSwitches(cd: CountdownConfig): CountdownConfig {
  const autoAction = cd.obs.autoAction === "switch-scene" ? "none" : cd.obs.autoAction;
  return { ...cd, obs: { sceneName: "", autoAction, autoActionScene: "" } };
}

export async function exportCountdownBundle(countdown: CountdownConfig): Promise<CountdownExportResult> {
  const { userId: _userId, ...own } = countdown as CountdownConfig & { userId?: string };
  const data: CountdownEnvelope = {
    kind: BUNDLE_KIND,
    version: BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    countdown: withoutSceneSwitches(own),
  };
  const zip = new JSZip();
  const missingMedia: string[] = [];
  const refs = collectUploadRefsIn(data);
  let bytes = 0;
  for (const rel of refs) {
    const response = await fetch(`${overlayBase()}/uploads/${encodeRel(rel)}`, { cache: "no-store" }).catch(() => null);
    if (!response?.ok) {
      missingMedia.push(rel);
      continue;
    }
    const file = new Uint8Array(await response.arrayBuffer());
    bytes += file.byteLength;
    if (bytes > MAX_BUNDLE_BYTES) throw new Error("The pictures and videos in this countdown are over 4 GB.");
    zip.file(`${BUNDLE_MEDIA_DIR}${rel}`, file, { binary: true });
  }

  const json = JSON.stringify(data, null, 2);
  const stem = fileStem(countdown.title);
  let saved: Awaited<ReturnType<typeof saveBytes>>;
  if (refs.length === missingMedia.length) {
    saved = await saveBytes(`${stem}.countdown.json`, new Blob([json], { type: "application/json" }), "application/json", "Countdown", "json");
  } else {
    zip.file(COUNTDOWN_BUNDLE_FILE, json);
    const packed = await zip.generateAsync({ type: "uint8array", compression: "STORE" });
    saved = await saveBytes(`${stem}.countdown.zip`, new Blob([packed], { type: "application/zip" }), "application/zip", "Countdown", "zip");
  }
  return {
    cancelled: saved.status === "cancelled",
    savedPath: saved.status === "saved" ? saved.path : null,
    missingMedia,
  };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** The countdown inside a parsed file, with anything missing filled in from the defaults. */
export function countdownFromJson(raw: unknown): CountdownConfig {
  if (!isObject(raw)) throw new Error(NOT_A_COUNTDOWN);
  if (raw.kind === "makechurcheazy-theme") {
    throw new Error("This is a Bible or worship theme, not a countdown. Import it on the Themes page.");
  }
  const cd = raw.countdown;
  if (raw.kind !== BUNDLE_KIND || !isObject(cd) || !isObject(cd.timer)) throw new Error(NOT_A_COUNTDOWN);
  const source = cd as unknown as CountdownConfig;

  if (source.layout !== undefined) {
    const { layout } = source;
    const layersOk = isObject(layout) && layout.kind === "countdown" && Array.isArray(layout.layers) && layout.layers.length > 0
      && layout.layers.every((layer) => isObject(layer) && typeof layer.id === "string" && typeof layer.type === "string" && isObject(layer.style));
    if (!layersOk) throw new Error(NOT_A_COUNTDOWN);
    if (!countdownPresetById(source.presetId) || RETIRED_PRESET_IDS.has(source.presetId!)) {
      throw new Error("This countdown uses a design this version of the app doesn't have. Update MakeChurchEazy, then try again.");
    }
  }

  const base = createDefaultCountdown(source.templateId, "");
  const seconds = Number(source.timer.durationSeconds);
  return {
    ...base,
    ...source,
    title: (typeof source.title === "string" && source.title.trim()) || "Imported countdown",
    timer: { ...base.timer, ...source.timer, durationSeconds: Number.isFinite(seconds) && seconds > 0 ? seconds : base.timer.durationSeconds },
    background: { ...base.background, ...source.background },
    text: { ...base.text, ...source.text },
    animation: { ...base.animation, ...source.animation },
    obs: { ...base.obs, ...source.obs },
  };
}

/** The upload id is the file's name, which changes when the copied file had to be renamed. */
function assetIdOf(cd: CountdownConfig): string {
  if (!cd.background.assetId) return "";
  const url = cd.background.type === "video" ? cd.background.videoUrl : cd.background.imageUrl;
  return /\/uploads\/countdowns\/([^/?#]+)\.[^./?#]+$/.exec(url)?.[1] ?? "";
}

function asNewCountdown(cd: CountdownConfig): CountdownConfig {
  const { userId: _userId, ...own } = cd as CountdownConfig & { userId?: string };
  const now = new Date().toISOString();
  return withoutSceneSwitches({
    ...own,
    id: nanoid(),
    background: { ...own.background, assetId: assetIdOf(own) },
    createdAt: now,
    updatedAt: now,
  });
}

/** `isLocked` is asked before any picture is copied, so a locked design leaves nothing behind. */
export async function importCountdownFile(
  file: File,
  isLocked: (countdown: CountdownConfig) => boolean,
): Promise<CountdownImportResult> {
  const parse = (text: string): CountdownConfig => {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new Error(NOT_A_COUNTDOWN);
    }
    const countdown = countdownFromJson(raw);
    if (isLocked(countdown)) throw new CountdownDesignLockedError();
    return countdown;
  };

  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (head[0] !== 0x50 || head[1] !== 0x4b) {
    return { countdown: asNewCountdown(parse(await file.text())), warnings: [] };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error("This zip file could not be opened.");
  }
  const entry = zip.file(COUNTDOWN_BUNDLE_FILE);
  if (!entry) {
    throw new Error(zip.file("theme.json")
      ? "This is a Bible or worship theme, not a countdown. Import it on the Themes page."
      : NOT_A_COUNTDOWN);
  }
  let countdown = parse(await entry.async("string"));
  const warnings: string[] = [];
  const media = await restoreMediaFiles(zip, warnings);
  if (media.uploadsDir) countdown = rewriteUploadRefs(countdown, media.renamed, media.uploadsDir);
  return { countdown: asNewCountdown(countdown), warnings };
}
