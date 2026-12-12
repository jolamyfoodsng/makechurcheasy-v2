import { describe, expect, it } from "vitest";
import { regroupLines } from "./regroupLines";

const SONG = "Oh, He touched me, oh He touched me, He touched me\n\nAnd oh, the joy that floods my soul\n\nSomething happened and now I know\nHe touched me and made me whole";

describe("regroupLines", () => {
  it("puts a blank line after every two lines", () => {
    expect(regroupLines(SONG, 2)).toBe(
      "Oh, He touched me, oh He touched me, He touched me\nAnd oh, the joy that floods my soul\n\nSomething happened and now I know\nHe touched me and made me whole",
    );
  });

  it("one line per slide separates every line", () => {
    expect(regroupLines("a\nb\nc", 1)).toBe("a\n\nb\n\nc");
  });

  it("four lines per slide joins short blocks", () => {
    expect(regroupLines("a\n\nb\n\nc\n\nd\n\ne", 4)).toBe("a\nb\nc\nd\n\ne");
  });

  it("keeps a section tag with the lyrics after it and starts a new block there", () => {
    expect(regroupLines("[Verse 1]\na\nb\nc\n[Chorus]\nd\ne", 2)).toBe("[Verse 1]\na\nb\n\nc\n\n[Chorus]\nd\ne");
  });

  it("never changes the words", () => {
    const words = (s: string) => s.split(/\s+/).filter(Boolean).join(" ");
    expect(words(regroupLines(SONG, 3))).toBe(words(SONG));
  });

  it("leaves empty text empty", () => {
    expect(regroupLines("  \n ", 2)).toBe("");
  });
});
