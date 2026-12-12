import { describe, expect, it } from "vitest";
import { AI_ASSIST_MAX_CHARS, buildAiAssistMessages, cleanAiAssistText, isAiAssistTask } from "./aiAssist";

describe("aiAssist", () => {
  it("knows its tasks", () => {
    expect(isAiAssistTask("summarize-note")).toBe(true);
    expect(isAiAssistTask("summarize-song")).toBe(true);
    expect(isAiAssistTask("write-sermon")).toBe(false);
  });

  it("trims and limits the text", () => {
    expect(cleanAiAssistText("  hi\r\nthere  ")).toBe("hi\nthere");
    expect(cleanAiAssistText("x".repeat(AI_ASSIST_MAX_CHARS + 50)).length).toBe(AI_ASSIST_MAX_CHARS);
    expect(cleanAiAssistText(42)).toBe("");
  });

  it("builds a different question for a song and a note", () => {
    const song = buildAiAssistMessages("summarize-song", "Amazing Grace", "la la");
    const note = buildAiAssistMessages("summarize-note", "", "hello");
    expect(song[0].content).toContain("song");
    expect(song[1].content).toContain("Amazing Grace");
    expect(note[0].content).toContain("sermon note");
    expect(note[1].content).toContain("Untitled");
  });
});
