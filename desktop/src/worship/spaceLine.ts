/**
 * A blank line starts a new slide, so "Add space" inside a slide is a line holding only this
 * character. Browsers never draw it (zero-width space), and trim() and \s do not treat it as blank.
 */
export const SPACE_LINE = "\u200B";

/** Earlier versions used the blank Braille cell, which some fonts draw as six empty dots. */
export function replaceOldSpaceLines(text: string): string {
  return text.replace(/\u2800/g, SPACE_LINE);
}
