/** usePlayback.ts — plays the selected video, and the animations of a screen, on the stage of the editor. */

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { ScreenDesign } from "../screens/screenModel";
import { isHidden, itemAnimation } from "../screens/screenShapes";

const find = (root: RefObject<HTMLElement | null>, id: string) => root.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`) ?? null;

export function useVideo(root: RefObject<HTMLElement | null>, id: string | undefined, volume: number, url: string) {
  const [state, setState] = useState({ playing: false, time: 0, length: 0 });
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = id ? find(root, id)?.querySelector("video") ?? null : null;
    ref.current = video;
    setState({ playing: false, time: 0, length: video?.duration || 0 });
    if (!video) return;
    const read = () => setState({ playing: !video.paused, time: video.currentTime, length: video.duration || 0 });
    const events = ["play", "pause", "timeupdate", "loadedmetadata", "ended"];
    events.forEach((name) => video.addEventListener(name, read));
    return () => { events.forEach((name) => video.removeEventListener(name, read)); video.pause(); };
  }, [id, root, url]);

  useEffect(() => { if (ref.current) ref.current.volume = volume / 100; }, [volume, id, url]);

  const toggle = useCallback(() => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => undefined); else video.pause();
  }, []);
  const seek = useCallback((time: number) => { if (ref.current) ref.current.currentTime = time; }, []);
  return { ...state, toggle, seek };
}

/** Entrances at the start, exits at the end, and the finished screen in between. */
export function useTimeline(root: RefObject<HTMLElement | null>, design: ScreenDesign) {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const running = useRef<Animation[]>([]);
  const frame = useRef(0);

  const { moves, length, exitAt, enterEnd } = useMemo(() => {
    const list = design.items.filter((item) => !isHidden(item, design.groups)).map((item) => ({
      id: item.id, enter: itemAnimation(item, design.items, design.groups, "enter"), exit: itemAnimation(item, design.items, design.groups, "exit"),
    })).filter((move) => move.enter || move.exit);
    const longest = (which: "enter" | "exit") => Math.max(0, ...list.map((move) => (move[which] ? move[which].options.delay + move[which].options.duration : 0)));
    const enter = longest("enter"), exit = longest("exit");
    const whole = Math.max(4000, Math.ceil((enter + exit + 1000) / 1000) * 1000);
    return { moves: list, length: whole, exitAt: whole - exit, enterEnd: enter };
  }, [design]);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    running.current.forEach((animation) => animation.cancel());
    running.current = [];
    setPlaying(false);
  }, []);
  // A change of design starts from the finished screen again.
  useEffect(() => stop, [design, stop]);

  const prepare = useCallback((at: number) => {
    cancelAnimationFrame(frame.current);
    running.current.forEach((animation) => animation.cancel());
    const rest = { opacity: 1, transform: "none" };
    running.current = moves.flatMap(({ id, enter, exit }) => {
      const el = find(root, id);
      if (!el) return [];
      el.style.transformOrigin = (enter ?? exit)!.origin;
      return [
        enter && el.animate([{ ...rest, ...enter.away }, rest], { ...enter.options, fill: "backwards" }),
        exit && el.animate([rest, { ...rest, ...exit.away }], { ...exit.options, delay: exitAt + exit.options.delay, fill: "forwards" }),
      ].filter((animation): animation is Animation => Boolean(animation));
    });
    running.current.forEach((animation) => { animation.pause(); animation.currentTime = at; });
  }, [exitAt, moves, root]);

  const seek = useCallback((at: number) => { prepare(at); setPlaying(false); setTime(at); }, [prepare]);

  const play = useCallback((from: number, to: number) => {
    prepare(from);
    setPlaying(true);
    const began = performance.now();
    const step = (now: number) => {
      const at = Math.min(to, from + Math.max(0, now - began));
      running.current.forEach((animation) => { animation.currentTime = at; });
      setTime(at);
      if (at < to) frame.current = requestAnimationFrame(step);
      else { stop(); setTime(to >= length ? 0 : to); }
    };
    frame.current = requestAnimationFrame(step);
  }, [length, prepare, stop]);

  return {
    time, length, playing, any: moves.length > 0, seek, stop,
    toggle: () => { if (playing) { cancelAnimationFrame(frame.current); setPlaying(false); } else play(time >= length ? 0 : time, length); },
    show: (which: "enter" | "exit") => (which === "enter" ? play(0, enterEnd + 200) : play(Math.max(0, exitAt - 300), length)),
  };
}
