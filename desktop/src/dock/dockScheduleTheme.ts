/**
 * The theme a scheduled Bible verse goes live with. A schedule item remembers the theme that was
 * active when it was queued, but the operator may have changed the theme (or its colour, size,
 * background) since. So at display time the item uses the theme the Bible tab is showing now.
 */
import { DOCK_BIBLE_LIVE_THEME_KEY } from "../services/dockBridge";
import { getUserScopedKey } from "../services/userScopedStorage";
import {
  resolveDockBibleThemeForOverlayMode,
  type DockBibleOverlayMode,
  type DockBibleResolvedOutputTheme,
} from "./dockBibleThemeResolution";

interface LiveModeTheme {
  themeId?: string;
  themeSettings?: Record<string, unknown>;
  liveOverrides?: Record<string, unknown> | null;
}
interface LiveBibleThemeSnapshot {
  fullscreen?: LiveModeTheme;
  lowerThird?: LiveModeTheme;
}

function readLiveSnapshot(): LiveBibleThemeSnapshot | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(getUserScopedKey(DOCK_BIBLE_LIVE_THEME_KEY));
    const parsed = raw ? (JSON.parse(raw) as LiveBibleThemeSnapshot) : null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** The saved choice, with what the Bible tab is showing right now laid over it. */
export function mergeLiveBibleTheme(
  saved: DockBibleResolvedOutputTheme,
  live: LiveModeTheme | undefined,
): DockBibleResolvedOutputTheme {
  if (!live?.themeSettings) return saved;
  return {
    ...saved,
    themeId: live.themeId || saved.themeId,
    themeSettings: live.themeSettings,
    liveOverrides: live.liveOverrides === undefined ? saved.liveOverrides : live.liveOverrides,
  };
}

export async function resolveCurrentBibleTheme(overlayMode: DockBibleOverlayMode): Promise<DockBibleResolvedOutputTheme> {
  const saved = await resolveDockBibleThemeForOverlayMode(overlayMode);
  const snapshot = readLiveSnapshot();
  return mergeLiveBibleTheme(saved, overlayMode === "fullscreen" ? snapshot?.fullscreen : snapshot?.lowerThird);
}
