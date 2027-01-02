/**
 * tutorialPages.ts — the app pages that can show a "Watch tutorial" button.
 *
 * The full list, with the names admins see, is api/src/lib/tutorialPages.ts. Add a page there
 * and here: tutorialButtons.test.ts fails when the two lists differ.
 */
export const TUTORIAL_PAGE_KEYS = [
  "dashboard",
  "setup",
  "verse-ai",
  "transcripts",
  "transcript-detail",
  "bible",
  "songs",
  "media",
  "broadcast-graphics",
  "themes",
  "multiview",
  "multiview-editor",
  "templates",
  "design-studio",
  "countdowns",
  "multistream",
  "studio",
  "service-planner",
  "tutorials",
  "credits",
  "settings",
] as const;

export type TutorialPageKey = (typeof TUTORIAL_PAGE_KEYS)[number];

/**
 * The video each page opens until an admin saves another link. Pages without a video of their
 * own open the overview. Same list as the API's; a test compares them.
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
