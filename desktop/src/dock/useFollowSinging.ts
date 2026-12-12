import { useCallback, useEffect, useRef, useState } from "react";
import { dockClient, type DockCommandType, type DockStateMessage } from "../services/dockBridge";
import { getOverlayBaseUrlSync } from "../services/overlayUrl";
import type { TranscriptEntry } from "../services/voiceBibleTypes";
import { decideFollow, followWords, FOLLOW_WINDOW_WORDS, type FollowSection } from "./songFollow";
import { buildSongSpeechContext, GENERIC_WORSHIP_CONTEXT } from "./followSpeechContext";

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
  /** The last slide Follow put on screen (a new object each time, so the tab can react to it). */
  lastMove: { idx: number; ahead: boolean } | null;
  /** Why listening did not start, as the app reported it after we asked. Empty when fine. */
  error: string;
}

interface Options {
  enabled: boolean;
  sections: ReadonlyArray<FollowSection>;
  /** The slide on screen now, or null when there is none (a clear match then puts one up). */
  currentIdx: number | null;
  /** The song title, a small hint for the speech service. */
  title?: string;
  onMove: (idx: number) => void;
}

const IDLE_STATE: FollowSingingState = { appConnected: false, listening: false, heard: "", sure: false, lastMove: null, error: "" };

/**
 * Follow singing: reads the same transcript Verse AI uses and moves the Worship slide to match
 * what is being sung. It starts listening if the app isn't, and stops only what it started.
 * It starts from where the song is now and ignores anything heard before it was turned on.
 * It never touches OBS itself: moving a slide goes through the Worship tab's normal path.
 */
export function useFollowSinging({ enabled, sections, currentIdx, title = "", onMove }: Options): FollowSingingState {
  const [state, setState] = useState<FollowSingingState>(IDLE_STATE);
  const entriesRef = useRef<TranscriptEntry[]>([]);
  const statusRef = useRef<string>("idle");
  const startedByUsRef = useRef(false);
  const lastMoveAtRef = useRef(0);
  // Words of the current line already used for a move are not used again, so they can't trigger a second one.
  const baselineRef = useRef<{ id: string; count: number }>({ id: "", count: 0 });
  const avoidRef = useRef<{ idx: number; until: number } | null>(null);
  // False until the first transcript after turning on: whatever was already heard is ignored.
  const primedRef = useRef(false);
  const latest = useRef({ sections, currentIdx, onMove });
  latest.current = { sections, currentIdx, onMove };

  const sendCommand = useCallback((type: DockCommandType, payload: Record<string, unknown> = {}) => {
    const cmd = { type, payload, commandId: `follow-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, timestamp: Date.now() };
    dockClient.sendCommand(cmd);
    fetch(`${getOverlayBaseUrlSync()}/api/lm-command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
      keepalive: true,
    }).catch(() => { });
  }, []);

  const evaluate = useCallback((fromPoll = false) => {
    const { sections: songSections, currentIdx: idx, onMove: move } = latest.current;
    // Every heard line stands on its own: only the newest entry is used, never joined with earlier ones.
    const entries = entriesRef.current;
    const newest = entries.length > 0 ? entries[entries.length - 1] : null;
    const lineWords = newest ? followWords(newest.text) : [];
    if (!newest || baselineRef.current.id !== newest.id || lineWords.length < baselineRef.current.count) {
      baselineRef.current = { id: newest?.id ?? "", count: 0 };
    }
    if (!primedRef.current) {
      // Wait for a full read of the app's state (the poll) so the old lines are all counted.
      if (!fromPoll) return;
      primedRef.current = true;
      baselineRef.current = { id: newest?.id ?? "", count: lineWords.length };
      return;
    }
    const heardWords = lineWords.slice(Math.max(baselineRef.current.count, lineWords.length - FOLLOW_WINDOW_WORDS));
    const heardText = heardWords.slice(-6).join(" ");
    const current = idx ?? -1;
    const avoid = avoidRef.current && avoidRef.current.until > Date.now() ? avoidRef.current.idx : undefined;
    const decision = decideFollow(songSections, current, heardWords, { avoidIdx: avoid });
    setState((prev) => (prev.heard === heardText && prev.sure === decision.confident ? prev : { ...prev, heard: heardText, sure: decision.confident }));
    if (!decision.move) return;
    const now = Date.now();
    if (now - lastMoveAtRef.current < FOLLOW_COOLDOWN_MS) return;
    lastMoveAtRef.current = now;
    baselineRef.current = { id: newest?.id ?? "", count: lineWords.length };
    if (idx !== null) avoidRef.current = { idx, until: now + FOLLOW_AVOID_MS };
    setState((prev) => ({ ...prev, lastMove: { idx: decision.idx, ahead: Boolean(decision.ahead) } }));
    move(decision.idx);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    dockClient.init();
    primedRef.current = false;
    lastMoveAtRef.current = 0;
    avoidRef.current = null;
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
          evaluate(true);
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

  // The song's lyrics go to the speech service as context while listening, so what it hears is
  // spelled the way the song is written. It is a hint only: the slide is chosen above, here.
  // Models that take no context ignore it. Sent only when it changes, a moment after a slide change.
  const lastContextRef = useRef("");
  useEffect(() => {
    if (!enabled || !state.listening) {
      lastContextRef.current = "";
      return;
    }
    const timer = window.setTimeout(() => {
      const text = buildSongSpeechContext(sections as FollowSection[], currentIdx ?? -1, title);
      if (!text || text === lastContextRef.current) return;
      lastContextRef.current = text;
      sendCommand("lm:set-context", { text });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [enabled, state.listening, sections, currentIdx, title, sendCommand]);
  useEffect(() => {
    if (!enabled) return;
    return () => {
      // Follow is off: the lyrics are no longer the context, so go back to a plain description.
      if (lastContextRef.current) {
        lastContextRef.current = "";
        sendCommand("lm:set-context", { text: GENERIC_WORSHIP_CONTEXT });
      }
    };
  }, [enabled, sendCommand]);

  return enabled ? state : IDLE_STATE;
}
