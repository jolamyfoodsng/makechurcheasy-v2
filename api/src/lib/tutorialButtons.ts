/**
 * tutorialButtons.ts — the "Watch tutorial" button on each desktop app page, set in
 * Admin → Tutorial buttons.
 *
 * Each page has a link and an on/off switch. The app shows the button only when the page is
 * on and has a link, so the public answer holds just those pages.
 */

import clientPromise from "./mongodb";
import { DEFAULT_TUTORIAL_URLS, TUTORIAL_PAGES, type TutorialPageKey } from "./tutorialPages";

const COLLECTION = "tutorial_page_buttons";
const DOC_ID = "buttons";
const MAX_URL_LENGTH = 1_000;

export interface TutorialButton {
  enabled: boolean;
  /** Empty when the page has no link yet. */
  url: string;
}
export type TutorialButtons = Record<TutorialPageKey, TutorialButton>;

interface TutorialButtonsDoc {
  _id: string;
  pages?: Record<string, unknown>;
  updatedAt?: string;
  updatedBy?: string;
}

/** A mistake in what the admin sent. The message is shown to them. */
export class TutorialButtonError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** The link in its normal form, "" for no link, or null when it is not a valid https link. */
export function cleanTutorialUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return "";
  if (text.length > MAX_URL_LENGTH || /\s/.test(text)) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Every page with its saved values, or the defaults: switched on, with the default video. An empty link stays empty. */
export function readTutorialButtons(saved: unknown): TutorialButtons {
  const pages = isRecord(saved) ? saved : {};
  return Object.fromEntries(
    TUTORIAL_PAGES.map(({ key }) => {
      const entry = isRecord(pages[key]) ? pages[key] : {};
      return [key, {
        enabled: entry.enabled !== false,
        url: cleanTutorialUrl(entry.url) ?? DEFAULT_TUTORIAL_URLS[key],
      }];
    }),
  ) as TutorialButtons;
}

/** Checks the pages an admin sent. Pages left out keep what they have. */
export function parseTutorialButtonsInput(input: unknown): Partial<TutorialButtons> {
  if (!isRecord(input) || !Object.keys(input).length) throw new TutorialButtonError("Send at least one page to save.");
  const out: Partial<TutorialButtons> = {};
  for (const [key, value] of Object.entries(input)) {
    const page = TUTORIAL_PAGES.find((entry) => entry.key === key);
    if (!page) throw new TutorialButtonError(`Unknown page: ${key.slice(0, 60)}`);
    if (!isRecord(value) || typeof value.enabled !== "boolean") throw new TutorialButtonError(`${page.label}: choose on or off.`);
    const url = cleanTutorialUrl(value.url);
    if (url === null) throw new TutorialButtonError(`${page.label}: enter a full link that starts with https://`);
    out[page.key] = { enabled: value.enabled, url };
  }
  return out;
}

/** What the app needs: the link of each page that shows a button. */
export function visibleTutorialLinks(buttons: TutorialButtons): Partial<Record<TutorialPageKey, string>> {
  const links: Partial<Record<TutorialPageKey, string>> = {};
  for (const { key } of TUTORIAL_PAGES) {
    if (buttons[key].enabled && buttons[key].url) links[key] = buttons[key].url;
  }
  return links;
}

async function collection() {
  return (await clientPromise).db().collection<TutorialButtonsDoc>(COLLECTION);
}

export async function getTutorialButtons(): Promise<TutorialButtons> {
  return readTutorialButtons((await (await collection()).findOne({ _id: DOC_ID }))?.pages);
}

/** Saves only the pages sent, so two admins editing different pages do not undo each other. */
export async function saveTutorialButtons(changes: Partial<TutorialButtons>, adminUserId: string): Promise<TutorialButtons> {
  const set: Record<string, unknown> = { updatedAt: new Date().toISOString(), updatedBy: adminUserId };
  for (const [key, button] of Object.entries(changes)) set[`pages.${key}`] = button;
  await (await collection()).updateOne({ _id: DOC_ID }, { $set: set }, { upsert: true });
  return getTutorialButtons();
}
