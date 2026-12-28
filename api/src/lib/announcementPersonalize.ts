/**
 * Lets an admin put {email} in an announcement link (for example a pre-filled
 * Google Form). The API swaps in the viewer's own email, so installed apps
 * receive an ordinary link and need no update.
 */
// The admin form's URL cleaner can encode the braces, so accept both spellings.
const EMAIL_TOKEN = /\{email\}|%7Bemail%7D/gi;

type Personalizable = {
  ctaUrl?: string | null;
  bodyHtml?: string | null;
  buttons?: Array<{ url: string }>;
};

export function personalizeAnnouncementLinks<T extends Personalizable>(announcement: T, email: unknown): T {
  const value = encodeURIComponent(String(email ?? "").trim());
  const fill = (url: string) => url.replace(EMAIL_TOKEN, () => value);
  return {
    ...announcement,
    ctaUrl: announcement.ctaUrl ? fill(announcement.ctaUrl) : announcement.ctaUrl,
    buttons: announcement.buttons?.map((button) => ({ ...button, url: fill(button.url) })),
    // Only inside links, so text that mentions {email} is left as written.
    bodyHtml: announcement.bodyHtml
      ? announcement.bodyHtml.replace(/href\s*=\s*("[^"]*"|'[^']*')/gi, (match) => fill(match))
      : announcement.bodyHtml,
  };
}
