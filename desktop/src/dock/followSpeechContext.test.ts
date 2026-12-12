import { describe, expect, it } from "vitest";
import { buildSongSpeechContext, SPEECH_CONTEXT_MAX_CHARS } from "./followSpeechContext";

const SONG = [
  { text: "Great is Thy faithfulness\nO God my Father" },
  { text: "Morning by morning\nNew mercies I see" },
  { text: "Great is Thy faithfulness\nO God my Father" },
  { text: "Great is Thy faithfulness!\nGreat is Thy faithfulness" },
];

describe("buildSongSpeechContext", () => {
  it("sends each distinct line once, in order", () => {
    const text = buildSongSpeechContext(SONG, 0, "Great Is Thy Faithfulness");
    expect(text).toContain('"Great Is Thy Faithfulness"');
    expect(text.match(/O God my Father/g)).toHaveLength(1);
    expect(text.indexOf("Great is Thy faithfulness")).toBeLessThan(text.indexOf("Morning by morning"));
  });

  it("starts at the slide on screen and wraps to the top", () => {
    const text = buildSongSpeechContext(SONG, 2, "");
    // Starts one slide back from slide 2, so the lyrics around "now" come first.
    expect(text.indexOf("Morning by morning")).toBeLessThan(text.indexOf("O God my Father"));
  });

  it("stays under the limit and never cuts a line in half", () => {
    const long = Array.from({ length: 60 }, (_, i) => ({ text: `Line number ${i} of a very long worship song that keeps going` }));
    const text = buildSongSpeechContext(long, 0, "Long");
    expect(text.length).toBeLessThanOrEqual(SPEECH_CONTEXT_MAX_CHARS);
    expect(text.endsWith(".")).toBe(true);
    expect(text).toContain("Line number 0 ");
    expect(text).not.toContain("Line number 59");
  });

  it("sends nothing for a song with no lyrics", () => {
    expect(buildSongSpeechContext([], 0)).toBe("");
    expect(buildSongSpeechContext([{ text: "  \n " }], 0)).toBe("");
  });
});
