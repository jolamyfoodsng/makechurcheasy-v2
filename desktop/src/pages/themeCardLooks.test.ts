import { describe, expect, it } from "vitest";
import type { BibleThemeVariant } from "../bible/types";
import { themeCardLooks } from "./themeCardLooks";

const variant = {} as BibleThemeVariant;

describe("themeCardLooks", () => {
  it("shows full screen and lower third side by side when a theme has both", () => {
    expect(themeCardLooks({ variants: { fullscreen: variant, lowerThird: variant } }, "lower-third")).toEqual(["fullscreen", "lower-third"]);
  });

  it("shows the one look of a single-look theme", () => {
    expect(themeCardLooks({ variants: { lowerThird: variant } }, "lower-third")).toEqual(["lower-third"]);
    expect(themeCardLooks({}, "fullscreen")).toEqual(["fullscreen"]);
  });
});
