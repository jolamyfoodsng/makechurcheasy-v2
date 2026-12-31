import { describe, expect, it } from "vitest";
import { moveSongSlide } from "./songReorder";
import type { Song } from "../worship/types";

const slide = (label: string, content: string, type: "verse" | "chorus") => ({ id: content, label, content, type, isContinuation: false });
const song: Song = {
  id: "s",
  metadata: { title: "T", artist: "" },
  lyrics: "[T]\n\nfirst\n\n[Chorus]\nsing\n\nsecond",
  slides: [slide("Verse 1", "first", "verse"), slide("Chorus", "sing", "chorus"), slide("Verse 2", "second", "verse")],
  createdAt: "",
  updatedAt: "",
};

describe("moveSongSlide", () => {
  it("moves a slide, renumbers verses and rewrites the lyrics", () => {
    const next = moveSongSlide(song, 2, 0);
    expect(next.slides.map((s) => `${s.label}:${s.content}`)).toEqual(["Verse 1:second", "Verse 2:first", "Chorus:sing"]);
    expect(next.lyrics).toBe("[T]\n\nsecond\n\nfirst\n\n[Chorus]\nsing");
  });

  it("returns the same song when nothing moves", () => {
    expect(moveSongSlide(song, 1, 1)).toBe(song);
  });
});
