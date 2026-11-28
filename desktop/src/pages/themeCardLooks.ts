import type { BibleTheme } from "../bible/types";

export type ThemeCardLook = "lower-third" | "fullscreen";

/**
 * The looks a theme card previews. A theme with both a full-screen and a lower-third
 * look shows both side by side (full screen first); any other theme shows its one look.
 */
export function themeCardLooks(
  theme: Pick<BibleTheme, "variants">,
  singleLook: ThemeCardLook,
): ThemeCardLook[] {
  if (theme.variants?.fullscreen && theme.variants?.lowerThird) return ["fullscreen", "lower-third"];
  return [singleLook];
}
