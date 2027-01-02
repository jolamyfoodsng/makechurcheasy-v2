/**
 * types.ts — Countdown feature types
 */

// ── Timer ──────────────────────────────────────────────────────────────────

export type TimerMode = "fixed-duration" | "end-at-time";

export interface TimerSettings {
  mode: TimerMode;
  /** Fixed duration in seconds (used when mode === "fixed-duration") */
  durationSeconds: number;
  /** ISO string of the target end time (used when mode === "end-at-time") */
  endAt?: string;
  showHours: boolean;
  showMinutes: boolean;
  showSeconds: boolean;
}

// ── Background ─────────────────────────────────────────────────────────────

export type BackgroundType = "solid" | "gradient" | "image" | "video" | "transparent";

export type BackgroundSource = "upload" | "media-library" | "builtin";

export type ImageFit = "cover" | "contain" | "stretch";

export interface BackgroundSettings {
  type: BackgroundType;
  /** Solid color hex */
  color: string;
  /** Gradient start color */
  gradientStart: string;
  /** Gradient end color */
  gradientEnd: string;
  /** Gradient angle in degrees */
  gradientAngle: number;
  /** URL or path to uploaded image */
  imageUrl: string;
  /** URL or path to uploaded video */
  videoUrl: string;
  /** Blur amount (0-20) */
  blur: number;
  /** Brightness (0-200, 100 = normal) */
  brightness: number;
  /** Dark overlay opacity (0-1) */
  overlayOpacity: number;
  /** Background scale / zoom (1-3) */
  zoom: number;
  /** Horizontal position (0-100) */
  positionX: number;
  /** Vertical position (0-100) */
  positionY: number;
  /** Where this background came from */
  source: BackgroundSource;
  /** Managed asset ID for uploads (stored in ~/Documents/MakeChurchEasy/uploads/countdowns/) */
  assetId?: string;
  /** Built-in background ID */
  builtinId?: string;
  /** Image fit mode */
  imageFit: ImageFit;
  /** Video: loop playback */
  loop: boolean;
  /** Video: start muted */
  muted: boolean;
  /** Flyer Mode: auto-darken + overlay for timer readability */
  flyerMode: boolean;
}

// ── Text ───────────────────────────────────────────────────────────────────

export interface TextSettings {
  title: string;
  subtitle: string;
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
  letterSpacing: number;
  lineHeight: number;
  color: string;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
}

// ── Animation ──────────────────────────────────────────────────────────────

export type AnimationType =
  | "none"
  | "fade-in"
  | "slide-up"
  | "scale"
  | "pulse"
  | "breathing";

export interface AnimationSettings {
  /** Timer entrance animation */
  entrance: AnimationType;
  /** Background motion type */
  backgroundMotion: "none" | "pan" | "zoom-pulse";
  /** Animation speed multiplier (0.5 - 2) */
  speed: number;
}

// ── OBS ────────────────────────────────────────────────────────────────────

export type AutoAction =
  | "none"
  | "switch-scene"
  | "hide-countdown"
  | "show-welcome"
  | "play-video";

export interface OBSSettings {
  /** Target OBS scene name */
  sceneName: string;
  /** Auto-action when countdown reaches zero */
  autoAction: AutoAction;
  /** Scene to switch to (when autoAction === "switch-scene") */
  autoActionScene: string;
  /** Enable automatic OBS scene switch at a specific remaining time */
  autoSwitchEnabled?: boolean;
  /** Target scene name for auto scene switch */
  autoSwitchScene?: string;
  /** Remaining seconds that triggers the switch (0 = at 00:00) */
  autoSwitchAtSeconds?: number;
}

// ── Template / Style ───────────────────────────────────────────────────────

export type CountdownTemplateId =
  | "circular"
  | "minimal"
  | "modern"
  | "conference"
  | "lower-third"
  | "full-screen"
  | "custom";

export interface CountdownTemplate {
  id: CountdownTemplateId;
  name: string;
  description: string;
  icon: string;
}

// ── Message ────────────────────────────────────────────────────────────────

export interface MessageSettings {
  /** Message text shown in the overlay */
  text: string;
  /** Message text color (hex) */
  color: string;
  /** Position relative to the timer */
  position?: "above" | "below";
}

/** How big the countdown's text is drawn (see countdowns/textSize.ts). */
export type CountdownTextSize = "normal" | "large" | "xlarge";

// ── Main Countdown Record ──────────────────────────────────────────────────

export interface CountdownConfig {
  id: string;
  title: string;
  templateId: CountdownTemplateId;
  /** Selected text theme ID (references countdowns/textThemes.ts) */
  textThemeId?: string;
  timer: TimerSettings;
  background: BackgroundSettings;
  text: TextSettings;
  animation: AnimationSettings;
  obs: OBSSettings;
  /** Message displayed below timer in the overlay */
  message?: MessageSettings;
  /**
   * Layer design (layout.kind === "countdown"), edited in the same layer editor as Themes.
   * When present the overlay draws it instead of the classic timer text/background.
   */
  layout?: import("../themes/layout/types").ThemeLayout;
  /** A page uploaded in the admin dashboard, drawn instead of the timer text and background. */
  design?: {
    page: string;
    fields: Array<{ key: string; label: string; sample: string; long?: boolean }>;
    words: Record<string, string>;
    /** No longer offered. */
    retired?: boolean;
  };
  /** Built-in style this design started from (countdowns/layouts/presets.ts). */
  presetId?: string;
  /** Layer designs: turn yellow / red at this many seconds left (0 = off). */
  warnYellowSeconds?: number;
  warnRedSeconds?: number;
  /** Text size chosen in the Dock. Unset = the design's own size. */
  textSize?: CountdownTextSize;
  /** Carry on below zero when the time runs out (red, with the overtime label). Off = stop at 00:00. */
  overtime?: boolean;
  /** The word shown above the time in overtime. */
  overtimeLabel?: string;
  /** With overtime: from 00:00 big blinking words take the middle and the overtime counts under them. */
  timeUp?: boolean;
  /** Those words. */
  timeUpLabel?: string;
  createdAt: string;
  updatedAt: string;
}

// ── Overlay Sync State (sent to OBS browser source) ────────────────────────

export interface OverlaySyncState {
  /** Whether the countdown is paused */
  paused: boolean;
  /** Remaining seconds at the moment this payload was generated */
  remaining: number;
}

// ── Overlay Payload (sent to OBS browser source) ───────────────────────────

export interface CountdownOverlayPayload {
  config: CountdownConfig;
  baseUrl: string;
  timestamp: number;
  /** App-side sync state: pause/resume + exact remaining time */
  sync?: OverlaySyncState;
  /** Reveal text after the background has had time to appear on a new push. */
  reveal?: boolean;
  /**
   * Rundown mode (optional, backward compatible). When present the overlay
   * treats `sync.remaining` as the current value (remaining for countdowns,
   * elapsed for count-up) and renders warning colours, progress bar and message.
   */
  rundown?: import("./rundownTypes").RundownOverlayExtras;
  /** Layer-design mode: set by attachLayoutMode() when config.layout exists. */
  layoutMode?: CountdownLayoutMode;
  /** Set by the Dock: updates sent to the open page carry the same id (see countdownLiveSession.ts). */
  session?: string;
}

/** What countdown-overlay.html needs to draw a layer design and keep its own time. */
export interface CountdownLayoutMode {
  layout: import("../themes/layout/types").ThemeLayout;
  kind: import("./rundownTypes").RundownTimerKind;
  /** Total length (countdown start / count-up cap). */
  durationSeconds: number;
  warnYellowSeconds: number;
  warnRedSeconds: number;
  title: string;
  subtitle: string;
  name: string;
  speaker: string;
  message: string;
  /** Rundown timers keep counting below zero; plain countdowns stop at 0. */
  overtime: boolean;
  /** Set for countdowns that count overtime: below zero the design turns red with this label (see overtime.ts). */
  overtimeLabel?: string;
  /** Set when "Time up" is chosen: replaces the overtime look from 00:00 on (see timeUpLayout). */
  timeUpLabel?: string;
  hour12: boolean;
}

// ── Snapshot for sync ──────────────────────────────────────────────────────

export interface CountdownSnapshot {
  countdowns: CountdownConfig[];
  updatedAt: string;
}
