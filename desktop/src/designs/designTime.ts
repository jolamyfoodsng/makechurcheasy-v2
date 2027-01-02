/**
 * designTime.ts — what an uploaded countdown page is told about the time, in the Dock's picture and,
 * through public/theme-renderer.js, in OBS.
 */
const two = (value: number) => String(value).padStart(2, "0");

export interface DesignTime { seconds: number; duration: number; warning: number; danger: number; paused: boolean; /** The overtime or "time up" words. */ overLabel: string; /** Time up: the words come at 00:00 itself. */ timeUp: boolean }
export interface DesignMessage { type: "mce-design"; values: Record<string, string>; state: string; progress: number }

export function designMessage(words: Record<string, string>, { seconds, duration, warning, danger, paused, overLabel, timeUp }: DesignTime): DesignMessage {
  const left = Math.abs(seconds), hours = Math.floor(left / 3600), minutes = Math.floor((left % 3600) / 60);
  const over = seconds < 0 || (timeUp && seconds <= 0);
  return {
    type: "mce-design",
    values: {
      ...words,
      time: `${seconds < 0 ? "-" : ""}${hours ? `${hours}:` : ""}${two(minutes)}:${two(left % 60)}`,
      hours: two(hours), minutes: two(minutes), seconds: two(left % 60), status: over ? overLabel : "",
    },
    state: over ? "over" : paused && seconds !== duration ? "paused" : seconds <= danger ? "danger" : seconds <= warning ? "warning" : "running",
    progress: duration > 0 ? Math.min(1, Math.max(0, 1 - seconds / duration)) : 0,
  };
}
