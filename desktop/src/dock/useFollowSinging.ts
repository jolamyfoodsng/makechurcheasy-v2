import { useCallback, useEffect, useRef, useState } from "react";
import { dockClient, type DockCommandType, type DockStateMessage } from "../services/dockBridge";
import { getOverlayBaseUrlSync } from "../services/overlayUrl";
import type { TranscriptEntry } from "../services/voiceBibleTypes";
import { decideFollow, followWords, FOLLOW_WINDOW_WORDS, type FollowSection } from "./songFollow";

/** After a move, wait this long before moving again so one line can't skip two slides. */
const FOLLOW_COOLDOWN_MS = 2500;
/** The app is on this machine, so checking often is cheap and keeps the slide change close to the singing. */
const FOLLOW_POLL_MS = 300;
/** After moving, the slide just left can't pull us back for this long. */
const FOLLOW_AVOID_MS = 6000;

export interface FollowSingingState {
  /** The app answered, so listening can work. */
  appConnected: boolean;
  listening: boolean;
  /** The last few words heard, for the status line. */
  heard: string;
  /** True when the last decision was confident. */
  sure: boolean;
  /** Why listening did not start, as the app reported it after we asked. Empty when fine. */
  error: string;
}

interface Options {
  enabled: boolean;
  sections: ReadonlyArray<FollowSection>;
  /** The slide on screen now, or null when there is none. */
  currentIdx: number | null;
  /** False when nothing is live yet: following never puts a song on screen by itself. */
  canMove: boolean;
  onMove: (idx: number) => void;
}

/**
 * Follow singing: reads the same transcript Verse AI uses and moves the Worship slide to match
 * what is being sung. It starts listening if the app isn't, and stops only what it started.
 * It never touches OBS itself: moving a slide goes through the Worship tab's normal path.
 */
export function useFollowSinging({ enabled, sections, currentIdx, canMove, onMove }: Options): FollowSingingState {
  const [state, setState] = useState<FollowSingingState>({ appConnected: false, listening: false, heard: "", sure: false, error: "" });
  const entriesRef = useRef<TranscriptEntry[]>([]);
  const statusRef = useRef<string>("idle");
  const startedByUsRef = useRef(false);
  const lastMoveAtRef = useRef(0);
  // Words of the current line already used for a move are not used again, so they can't trigger a second one.
  const baselineRef = useRef<{ id: string; count: number }>({ id: "", count: 0 });
  const avoidRef = useRef<{ idx: number; until: number } | null>(null);
  const latest = useRef({ sections, currentIdx, canMove, onMove });
  latest.current = { sections, currentIdx, canMove, onMove };

  const sendCommand = useCallback((type: DockCommandType) => {
    const cmd = { type, payload: {}, commandId: `follow-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, timestamp: Date.now() };
    dockClient.sendCommand(cmd);
    fetch(`${getOverlayBaseUrlSync()}/api/lm-command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
      keepalive: true,
    }).catch(() => { });
  }, []);

  const evaluate = useCallback(() => {
    const { sections: songSections, currentIdx: idx, canMove: allowed, onMove: move } = latest.current;
    // Every heard line stands on its own: only the newest entry is used, never joined with earlier ones.
    const entries = entriesRef.current;
    const newest = entries.length > 0 ? entries[entries.length - 1] : null;
    const lineWords = newest ? followWords(newest.text) : [];
    if (!newest || baselineRef.current.id !== newest.id || lineWords.length < baselineRef.current.count) {
      baselineRef.current = { id: newest?.id ?? "", count: 0 };
    }
    const heardWords = lineWords.slice(Math.max(baselineRef.current.count, lineWords.length - FOLLOW_WINDOW_WORDS));
    const heardText = heardWords.slice(-6).join(" ");
    if (idx === null) {
      setState((prev) => (prev.heard === heardText ? prev : { ...prev, heard: heardText }));
      return;
    }
    const avoid = avoidRef.current && avoidRef.current.until > Date.now() ? avoidRef.current.idx : undefined;
    const decision = decideFollow(songSections, idx, heardWords, { avoidIdx: avoid });
    setState((prev) => (prev.heard === heardText && prev.sure === decision.confident ? prev : { ...prev, heard: heardText, sure: decision.confident }));
    if (!decision.move || !allowed) return;
    const now = Date.now();
    if (now - lastMoveAtRef.current < FOLLOW_COOLDOWN_MS) return;
    lastMoveAtRef.current = now;
    baselineRef.current = { id: newest?.id ?? "", count: lineWords.length };
    avoidRef.current = { idx, until: now + FOLLOW_AVOID_MS };
    move(decision.idx);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    dockClient.init();
    let stopped = false;
    const applyStatus = (status: string | undefined, connected: boolean) => {
      if (status) statusRef.current = status;
      const listening = statusRef.current === "listening";
      setState((prev) => (prev.appConnected === connected && prev.listening === listening ? prev : { ...prev, appConnected: connected, listening }));
    };

    const unsub = dockClient.onState((msg: DockStateMessage) => {
      if (msg.type === "state:lm-status") {
        const payload = msg.payload as { status?: string; entries?: TranscriptEntry[] };
        if (payload.entries) entriesRef.current = payload.entries;
        applyStatus(payload.status, true);
        evaluate();
      } else if (msg.type === "state:lm-transcript") {
        const payload = msg.payload as { entries?: TranscriptEntry[] };
        if (payload.entries) entriesRef.current = payload.entries;
        evaluate();
      }
    });

    // Listening is started by posting `lm:start` to the app's local server (the same call the
    // Verse AI Start button makes). Ask again every few seconds until the app says it is listening.
    const BUSY = new Set(["listening", "connecting", "requesting-mic"]);
    let lastStartAt = 0;
    const poll = async () => {
      try {
        const res = await fetch(`${getOverlayBaseUrlSync()}/api/lm-state`);
        const body = await res.json();
        if (stopped) return;
        if (body && body.status) {
          if (Array.isArray(body.entries)) entriesRef.current = body.entries;
          applyStatus(body.status, true);
          const now = Date.now();
          if (!BUSY.has(body.status) && now - lastStartAt > 5000) {
            lastStartAt = now;
            startedByUsRef.current = true;
            sendCommand("lm:start");
          }
          const error = lastStartAt > 0 && body.status !== "listening" && typeof body.error === "string" ? body.error : "";
          setState((prev) => (prev.error === error ? prev : { ...prev, error }));
          evaluate();
        } else if (res.ok) {
          applyStatus(undefined, true);
        }
      } catch {
        if (!stopped) applyStatus(undefined, false);
      }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, FOLLOW_POLL_MS);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      unsub();
      if (startedByUsRef.current) {
        startedByUsRef.current = false;
        sendCommand("lm:stop");
      }
    };
  }, [enabled, evaluate, sendCommand]);

  return enabled ? state : { appConnected: false, listening: false, heard: "", sure: false, error: "" };
}
