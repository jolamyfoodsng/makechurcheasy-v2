import i18n from "../i18n";
/**
 * studioMix.ts — Screen Mix: extra layers on the projector screen (a looping video or camera
 * behind the words; a "Subscribe" banner or the church logo on top). The layers are plain
 * data kept in the Studio's program state; `public/studio-output.html` draws them.
 */

export type MixKind = "video" | "image" | "camera" | "banner" | "logo" | "graphic" | "page";
export type MixCorner = "bottom-left" | "bottom-center" | "bottom-right" | "top-left" | "top-right";

export interface StudioMixLayer {
  id: string;
  kind: MixKind;
  name: string;
  /** On the screen now? */
  shown: boolean;
  /** video / image: path on the overlay server. */
  url?: string;
  loop?: boolean;
  muted?: boolean;
  fit?: "cover" | "contain";
  /** camera: the chosen device (empty = the default camera). */
  deviceId?: string;
  /** banner: the big line and the small line. */
  text?: string;
  subtext?: string;
  /** banner / logo: where it sits. */
  corner?: MixCorner;
  /** banner: hide itself after this many seconds (0 = stay until hidden). */
  seconds?: number;
  /** logo: picture to show. */
  logoUrl?: string;
  /** graphic: a Broadcast graphic: the whole page drawn in a frame on top of the screen, and the frame's sandbox. */
  graphicHtml?: string;
  graphicSandbox?: string;
  /** graphic: changes every time it is projected, so it plays its In animation again. */
  graphicKey?: string;
  /** graphic: where on the screen (e.g. "bottom-left") and how big (percent). */
  graphicPos?: string;
  graphicScale?: number;
  /** page: one of the app's own overlay pages (ticker, countdown, clock) drawn over the screen:
   *  a path on the overlay server (its `#data=` can change in place) or a whole page. */
  pageUrl?: string;
  pageHtml?: string;
  /** page: the whole screen, or a strip along the top or bottom `pageHeight` tall (on a 1920-wide screen). */
  pageBox?: "full" | "top" | "bottom";
  pageHeight?: number;
  /** page: changes when the page must be loaded again from scratch. */
  pageKey?: string;
}

/** Layers behind the words (video, picture, camera) and in front of them (banner, logo). */
export function isBackdrop(layer: StudioMixLayer): boolean {
  return layer.kind === "video" || layer.kind === "image" || layer.kind === "camera";
}

export const CORNER_LABELS: Record<MixCorner, string> = {
  get "bottom-left"() { return i18n.t("ui.bottomLeft"); },
  get "bottom-center"() { return i18n.t("ui.bottomCentre"); },
  get "bottom-right"() { return i18n.t("ui.bottomRight"); },
  get "top-left"() { return i18n.t("ui.topLeft"); },
  get "top-right"() { return i18n.t("ui.topRight"); },
};

export const BANNER_PRESETS: Array<{ name: string; text: string; subtext: string; seconds: number }> = [
  { name: "Subscribe to our channel", text: "Subscribe to our channel", subtext: "Like · Share · Turn on notifications", seconds: 12 },
  { name: "Welcome", text: "Welcome home", subtext: "We are glad you are here", seconds: 10 },
  { name: "Follow us", text: "Follow us on social media", subtext: "", seconds: 12 },
  { name: "Give online", text: "Give online", subtext: "", seconds: 12 },
  { name: "Your own words", text: "Your words here", subtext: "", seconds: 0 },
];

let counter = 0;
export function newLayerId(): string {
  counter += 1;
  return `mix-${Date.now().toString(36)}-${counter}`;
}

const KEY = "mce-studio-mix";

/** Saved layers come back hidden, so nothing pops onto the screen after a restart. */
export function loadMix(): StudioMixLayer[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return (parsed as StudioMixLayer[])
      .filter((layer) => layer && typeof layer.id === "string" && typeof layer.kind === "string")
      .map((layer) => ({ ...layer, shown: false }));
  } catch {
    return [];
  }
}

export function saveMix(layers: StudioMixLayer[]): void {
  try {
    // A projected Broadcast graphic and the Ministry tools (ticker, countdown, clock) are live only, so they are never saved.
    localStorage.setItem(KEY, JSON.stringify(layers.filter((layer) => layer.kind !== "graphic" && layer.kind !== "page")));
  } catch {
    /* ignore */
  }
}
