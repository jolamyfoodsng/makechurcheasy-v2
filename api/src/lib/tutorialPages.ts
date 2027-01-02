/**
 * tutorialPages.ts — the one list of desktop app pages that can show a "Watch tutorial" button.
 *
 * The admin page gets this list from the API. The desktop app keeps its own copy of the keys
 * (desktop/src/services/tutorialPages.ts), and a test there fails when the two differ.
 * Keep this file free of imports so that test can load it.
 *
 * Never rename a key: saved links and older apps use it.
 */

export const TUTORIAL_PAGES = [
  { key: "dashboard", label: "Dashboard", group: "Start" },
  { key: "setup", label: "OBS & vMix setup", group: "Start" },
  { key: "verse-ai", label: "Verse AI", group: "Transcripts" },
  { key: "transcripts", label: "All transcripts", group: "Transcripts" },
  { key: "transcript-detail", label: "Open transcript", group: "Transcripts" },
  { key: "bible", label: "Bible", group: "Resources" },
  { key: "songs", label: "Worship songs", group: "Resources" },
  { key: "media", label: "Media", group: "Resources" },
  { key: "broadcast-graphics", label: "Broadcast Graphics", group: "Templates & Graphics" },
  { key: "themes", label: "Themes", group: "Templates & Graphics" },
  { key: "multiview", label: "Multi-View", group: "Templates & Graphics" },
  { key: "multiview-editor", label: "Multi-View editor", group: "Templates & Graphics" },
  { key: "templates", label: "Templates", group: "Templates & Graphics" },
  { key: "design-studio", label: "Design Studio", group: "Templates & Graphics" },
  { key: "countdowns", label: "Countdowns", group: "Templates & Graphics" },
  { key: "multistream", label: "Multi-Stream", group: "Live" },
  { key: "studio", label: "Studio", group: "Live" },
  { key: "service-planner", label: "Service planner", group: "Live" },
  { key: "tutorials", label: "Tutorials", group: "Account and help" },
  { key: "credits", label: "Credits", group: "Account and help" },
  { key: "settings", label: "Settings", group: "Account and help" },
] as const;

export type TutorialPageKey = (typeof TUTORIAL_PAGES)[number]["key"];

/**
 * The video each page opens until an admin saves another link. Pages without a video of their
 * own open the overview. Same list as the desktop app's; a test there compares them.
 */
const OVERVIEW = "https://www.youtube.com/watch?v=xaxjdEGEr0o";
export const DEFAULT_TUTORIAL_URLS: Record<TutorialPageKey, string> = {
  dashboard: OVERVIEW,
  setup: "https://youtu.be/i-WnFFnuCMA?t=16",
  "verse-ai": "https://www.youtube.com/watch?v=eDkkEM7AgfQ",
  transcripts: "https://www.youtube.com/watch?v=eDkkEM7AgfQ",
  "transcript-detail": "https://www.youtube.com/watch?v=eDkkEM7AgfQ",
  bible: "https://www.youtube.com/watch?v=PFwvuGcTMXA",
  songs: OVERVIEW,
  media: OVERVIEW,
  "broadcast-graphics": OVERVIEW,
  themes: "https://www.youtube.com/watch?v=arVXhYsxuj0",
  multiview: OVERVIEW,
  "multiview-editor": OVERVIEW,
  templates: OVERVIEW,
  "design-studio": OVERVIEW,
  countdowns: "https://www.youtube.com/watch?v=-e6eqdLt8ww",
  multistream: OVERVIEW,
  studio: OVERVIEW,
  "service-planner": OVERVIEW,
  tutorials: OVERVIEW,
  credits: OVERVIEW,
  settings: OVERVIEW,
};
