/**
 * useDockTabLabelMode — the "Label" choice in the Worship and Notes quick controls.
 *
 * Themes have a small label line (the reference slot for Bible). For songs and notes
 * it can show the song / note title, the section (e.g. "Chorus"), both, or nothing.
 * "Auto" keeps the original behaviour. The choice is remembered per tab and handed
 * to dockObsClient, which fills the label on every slide it sends.
 */
import { uiText } from "../i18n/uiText";
import { useCallback, useEffect, useState } from "react";
import { readDockPreference, saveDockPreference } from "../services/dockPreferenceStorage";
import { dockObsClient, normalizeDockTabLabelMode, type DockTabLabelMode } from "./dockObsClient";

const PREF_KEY: Record<"worship" | "notes", string> = {
  worship: "ocs-dock-worship-label-mode",
  notes: "ocs-dock-notes-label-mode",
};

export const DOCK_TAB_LABEL_OPTIONS: Record<"worship" | "notes", readonly { id: DockTabLabelMode; label: string; hint: string }[]> = {
  worship: [
    { id: "auto", get label() { return uiText("dock.ui.auto", "Auto"); }, get hint() { return uiText("dock.ui.asBeforeNoLabelOnSongs", "As before: no label on songs"); } },
    { id: "none", get label() { return uiText("dock.ui.off", "Off"); }, get hint() { return uiText("dock.ui.noHeadingHidesTheLabelAndThe", "No heading: hides the label and the box behind it"); } },
    { id: "title", get label() { return uiText("dock.ui.song2", "Song"); }, get hint() { return uiText("dock.ui.showTheSongTitle", "Show the song title"); } },
    { id: "section", get label() { return uiText("dock.ui.section", "Section"); }, get hint() { return uiText("dock.ui.showTheSectionEGChorus", "Show the section, e.g. Chorus"); } },
    { id: "title-section", get label() { return uiText("dock.ui.both", "Both"); }, get hint() { return uiText("dock.ui.songTitleSection", "Song title · section"); } },
  ],
  notes: [
    { id: "auto", get label() { return uiText("dock.ui.auto", "Auto"); }, get hint() { return uiText("dock.ui.asBeforeTheSlideLabelInLower", "As before: the slide label in lower thirds"); } },
    { id: "none", get label() { return uiText("dock.ui.off", "Off"); }, get hint() { return uiText("dock.ui.noHeadingHidesTheLabelAndThe", "No heading: hides the label and the box behind it"); } },
    { id: "title", get label() { return uiText("dock.ui.note", "Note"); }, get hint() { return uiText("dock.ui.showTheNoteTitle", "Show the note title"); } },
    { id: "section", get label() { return uiText("dock.ui.slide2", "Slide"); }, get hint() { return uiText("dock.ui.showTheSlideLabel", "Show the slide label"); } },
    { id: "title-section", get label() { return uiText("dock.ui.both", "Both"); }, get hint() { return uiText("dock.ui.noteTitleSlideLabel", "Note title · slide label"); } },
  ],
};

function readMode(tab: "worship" | "notes"): DockTabLabelMode {
  try {
    return normalizeDockTabLabelMode(readDockPreference<{ mode?: string }>(PREF_KEY[tab])?.mode);
  } catch {
    return "auto";
  }
}

/** Several panels show this choice (quick controls, the theme's Size panel); they stay in step. */
const CHANGE_EVENT = "mce-dock-tab-label-mode-change";

export function useDockTabLabelMode(tab: "worship" | "notes") {
  const [mode, setModeState] = useState<DockTabLabelMode>(() => readMode(tab));

  useEffect(() => {
    dockObsClient.setTabLabelMode(tab, mode);
  }, [tab, mode]);

  useEffect(() => {
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<{ tab: string; mode: DockTabLabelMode }>).detail;
      if (detail?.tab === tab) setModeState(normalizeDockTabLabelMode(detail.mode));
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => window.removeEventListener(CHANGE_EVENT, onChange);
  }, [tab]);

  const setMode = useCallback(
    (next: string) => {
      const value = normalizeDockTabLabelMode(next);
      setModeState(value);
      dockObsClient.setTabLabelMode(tab, value);
      void saveDockPreference(PREF_KEY[tab], { mode: value }).catch(() => undefined);
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { tab, mode: value } }));
    },
    [tab],
  );

  return { labelMode: mode, setLabelMode: setMode, labelOptions: DOCK_TAB_LABEL_OPTIONS[tab] };
}
