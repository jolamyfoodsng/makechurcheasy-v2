/**
 * useStudioFollow.ts — Follow singing in the Studio: listens through the same Verse AI
 * service and moves to the slide being sung. The matching is the Dock's (dock/songFollow.ts).
 * It works from transcript updates, with no polling, and stops listening only if it started it.
 */
import { useEffect, useRef, useState } from "react";
import { decideFollow, followWords, FOLLOW_WINDOW_WORDS } from "../dock/songFollow";
import type { StudioVerseAi } from "./useVerseAi";

/** After a move, wait this long so one line can't skip two slides. */
const COOLDOWN_MS = 2500;
/** After moving, the slide just left can't pull us back for this long. */
const AVOID_MS = 6000;

interface Options {
  enabled: boolean;
  ai: Pick<StudioVerseAi, "lines" | "listening" | "start" | "stop">;
  sections: ReadonlyArray<{ label?: string; text: string }>;
  /** The slide of this song on the screen (or selected); -1 = none. */
  currentIdx: number;
  onMove: (idx: number) => void;
}

export function useStudioFollow({ enabled, ai, sections, currentIdx, onMove }: Options): void {
  const latest = useRef({ ai, sections, currentIdx, onMove });
  latest.current = { ai, sections, currentIdx, onMove };
  // Words already heard when Follow started, or already used for a move, never move the song again.
  const baseline = useRef({ id: "", count: 0 });
  const avoid = useRef({ idx: -1, until: 0 });
  const lastMoveAt = useRef(0);
  const [startedByUs, setStartedByUs] = useState(false);
  const startedRef = useRef(false);
  startedRef.current = startedByUs;

  useEffect(() => {
    if (!enabled) return undefined;
    const now = latest.current.ai;
    const newest = now.lines[now.lines.length - 1];
    baseline.current = { id: newest?.id ?? "", count: newest ? followWords(newest.text).length : 0 };
    avoid.current = { idx: -1, until: 0 };
    lastMoveAt.current = 0;
    if (!now.listening) {
      setStartedByUs(true);
      void now.start();
    }
    return () => {
      if (startedRef.current) latest.current.ai.stop();
      setStartedByUs(false);
    };
  }, [enabled]);

  const newest = ai.lines[ai.lines.length - 1];
  const newestId = newest?.id ?? "";
  const newestText = newest?.text ?? "";
  useEffect(() => {
    if (!enabled || !newestId) return;
    const words = followWords(newestText);
    if (baseline.current.id !== newestId || words.length < baseline.current.count) baseline.current = { id: newestId, count: 0 };
    const heard = words.slice(Math.max(baseline.current.count, words.length - FOLLOW_WINDOW_WORDS));
    const { sections: list, currentIdx: idx, onMove: move } = latest.current;
    const at = Date.now();
    const decision = decideFollow(list, idx, heard, { avoidIdx: avoid.current.until > at ? avoid.current.idx : undefined });
    if (!decision.move || at - lastMoveAt.current < COOLDOWN_MS) return;
    lastMoveAt.current = at;
    baseline.current = { id: newestId, count: words.length };
    if (idx >= 0) avoid.current = { idx, until: at + AVOID_MS };
    move(decision.idx);
  }, [enabled, newestId, newestText]);
}
