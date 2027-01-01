/** Bars.tsx — the strips under the stage: the animation timeline, a video's position and the parts of long lyrics. */

import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Pause, Play } from "./icons";
import { IconButton } from "./controls";
import type { useTimeline, useVideo } from "./usePlayback";

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const tenths = (ms: number) => `${clock(ms / 1000)}.${Math.floor((ms % 1000) / 100)}`;

export function TimelineBar({ timeline }: { timeline: ReturnType<typeof useTimeline> }) {
  const { t } = useTranslation();
  const { time, length, playing } = timeline;
  const seconds = length / 1000;
  const every = Math.max(1, Math.ceil(seconds / 8));
  const marks = Array.from({ length: Math.floor(seconds / every) + 1 }, (_, index) => index * every);
  return (
    <div className="mve-bar mve-bar--timeline">
      <IconButton label={playing ? t("multiviewBuilder.pause", "Pause") : t("multiviewBuilder.play", "Play")} icon={playing ? <Pause size={18} /> : <Play size={18} />} onClick={timeline.toggle} />
      <span className="mve-bar__time">{tenths(time)} / {tenths(length)}</span>
      <div className="mve-bar__track">
        <div className="mve-bar__marks" aria-hidden="true">{marks.map((mark) => <span key={mark} style={{ left: `${(mark / seconds) * 100}%` }}>{`0:${String(mark).padStart(2, "0")}`}</span>)}</div>
        <input type="range" min={0} max={length} step={50} value={time} aria-label={t("multiviewBuilder.timeline", "Animation timeline")} onChange={(event) => timeline.seek(Number(event.target.value))} />
      </div>
    </div>
  );
}

export function VideoBar({ video }: { video: ReturnType<typeof useVideo> }) {
  const { t } = useTranslation();
  return (
    <div className="mve-bar">
      <IconButton label={video.playing ? t("multiviewBuilder.pause", "Pause") : t("multiviewBuilder.play", "Play")} icon={video.playing ? <Pause size={18} /> : <Play size={18} />} onClick={video.toggle} />
      <span className="mve-bar__time">{clock(video.time)} / {clock(video.length)}</span>
      <div className="mve-bar__track"><input type="range" min={0} max={video.length || 1} step={0.1} value={video.time} aria-label={t("multiviewBuilder.videoPosition", "Video position")} onChange={(event) => video.seek(Number(event.target.value))} /></div>
    </div>
  );
}

export function PartsBar({ part, parts, onPart }: { part: number; parts: number; onPart: (part: number) => void }) {
  const { t } = useTranslation();
  return (
    <div className="mve-parts">
      <button type="button" className="app-btn" disabled={part === 0} onClick={() => onPart(part - 1)}><ChevronLeft size={16} />{t("multiviewBuilder.previous", "Previous")}</button>
      <span>{t("multiviewBuilder.partOf", { defaultValue: "{{part}} of {{parts}}", part: part + 1, parts })}</span>
      <button type="button" className="app-btn app-btn--primary" disabled={part >= parts - 1} onClick={() => onPart(part + 1)}>{t("multiviewBuilder.next", "Next")}<ChevronRight size={16} /></button>
    </div>
  );
}
