/** useVerseAiOutput.ts — the page's hold on Verse AI's output: theme, look, NDI, and what is on it. */
import { useCallback, useEffect, useRef, useState } from "react";
import type { BibleTheme } from "../../bible/types";
import { trackStsPushToLive } from "../../services/tracking";
import {
  clearVerseAiVerse,
  getVerseAiNdiStatus,
  getVerseAiScreen,
  loadVerseAiThemes,
  onVerseAiNdiChange,
  onVerseAiScreenChange,
  projectVerseAiVerse,
  readVerseAiMode,
  readVerseAiThemeId,
  refreshVerseAiNdi,
  saveVerseAiMode,
  saveVerseAiThemeId,
  setVerseAiAuto,
  startVerseAiNdi,
  stopVerseAiNdi,
} from "../../services/verseAiOutput";
import type { VoiceBibleCandidate } from "../../services/voiceBibleTypes";
import { isMacPlatform } from "../../studio/shortcuts";
import type { StudioMode } from "../../studio/studioEngine";

export function useVerseAiOutput() {
  const [status, setStatus] = useState(getVerseAiNdiStatus);
  const [screen, setScreen] = useState(getVerseAiScreen);
  const [mode, setMode] = useState<StudioMode>(readVerseAiMode);
  const [themes, setThemes] = useState<BibleTheme[]>([]);
  const [themeId, setThemeId] = useState(readVerseAiThemeId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const theme = themes.find((item) => item.id === themeId) ?? themes[0] ?? null;
  const latest = useRef({ theme, mode });
  latest.current = { theme, mode };

  useEffect(() => {
    const offStatus = onVerseAiNdiChange(setStatus);
    const offScreen = onVerseAiScreenChange(setScreen);
    void refreshVerseAiNdi();
    const reload = () => {
      const wanted = latest.current.mode;
      void loadVerseAiThemes(wanted)
        .then((list) => { if (latest.current.mode === wanted) setThemes(list); })
        .catch(() => undefined);
    };
    reload();
    // Coming back from the Themes page: a theme made there shows up straight away.
    window.addEventListener("focus", reload);
    return () => {
      offStatus();
      offScreen();
      window.removeEventListener("focus", reload);
    };
  }, []);

  const send = useCallback(async (verse: VoiceBibleCandidate, look: { theme: BibleTheme | null; mode: StudioMode }) => {
    setError("");
    try {
      await projectVerseAiVerse(verse, look.theme, look.mode);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not project this verse.");
      return false;
    }
  }, []);

  const project = useCallback(async (verse: VoiceBibleCandidate) => {
    const before = getVerseAiScreen().verse?.label;
    const sent = await send(verse, latest.current);
    if (sent && before !== verse.label) {
      trackStsPushToLive({
        ref: `${verse.book} ${verse.chapter}:${verse.verse}${verse.endVerse && verse.endVerse !== verse.verse ? `-${verse.endVerse}` : ""}`,
        translation: verse.translation,
        overlayMode: latest.current.mode,
        themeName: latest.current.theme?.name,
      });
    }
    return sent;
  }, [send]);

  const clear = useCallback(async () => {
    setError("");
    try {
      await clearVerseAiVerse(latest.current.mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear the output.");
    }
  }, []);

  // A new theme or look redraws the verse that is on the output.
  const pickTheme = useCallback((id: string) => {
    setThemeId(id);
    saveVerseAiThemeId(id);
    const verse = getVerseAiScreen().verse;
    const next = themes.find((item) => item.id === id);
    if (verse && next) void send(verse, { theme: next, mode: latest.current.mode });
  }, [send, themes]);

  const pickMode = useCallback(async (next: StudioMode) => {
    setMode(next);
    saveVerseAiMode(next);
    latest.current = { ...latest.current, mode: next };
    const list = await loadVerseAiThemes(next).catch(() => null);
    if (latest.current.mode !== next) return;
    if (list) setThemes(list);
    const verse = getVerseAiScreen().verse;
    const wanted = list?.find((item) => item.id === readVerseAiThemeId()) ?? list?.[0] ?? latest.current.theme;
    if (verse) void send(verse, { theme: wanted, mode: next });
  }, [send]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try { await action(); } finally { setBusy(false); }
  };

  return {
    /** NDI only works on Mac for now. */
    supported: isMacPlatform(),
    status, screen, mode, themes, theme, busy, error,
    project, clear, pickTheme, pickMode,
    setAuto: setVerseAiAuto,
    connect: () => run(startVerseAiNdi),
    disconnect: () => run(stopVerseAiNdi),
  };
}

export type VerseAiOutput = ReturnType<typeof useVerseAiOutput>;
