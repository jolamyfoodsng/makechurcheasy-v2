/** One desktop app page as /api/admin/tutorial-buttons sends it. The list of pages lives in the API. */
export interface TutorialPageButton {
  key: string;
  label: string;
  group: string;
  enabled: boolean;
  url: string;
}

/** True for an empty box (no link) or a full https link. The API checks again on save. */
export function isHttpsLink(value: string): boolean {
  const text = value.trim();
  if (!text) return true;
  if (/\s/.test(text)) return false;
  try {
    const url = new URL(text);
    return url.protocol === "https:" && url.hostname.includes(".") && !url.username && !url.password;
  } catch {
    return false;
  }
}
