import { describe, expect, it } from "vitest";
import { generateSlides, parseWorshipSectionLabelLine } from "./slideEngine";

describe("heading tag", () => {
  it("sets the slide heading and is not shown as lyrics", () => {
    const slides = generateSlides("[heading: Verse 3 of 3]\nWhat have I to dread,\nWhat have I to fear", 4, false);
    expect(slides).toHaveLength(1);
    expect(slides[0].label).toBe("Verse 3 of 3");
    expect(slides[0].content).toBe("What have I to dread,\nWhat have I to fear");
  });

  it("works with curly brackets and any capitalisation", () => {
    const slides = generateSlides("{Heading: Refrain}\nLeaning, leaning", 4, false);
    expect(slides[0].label).toBe("Refrain");
    expect(slides[0].content).toBe("Leaning, leaning");
  });

  it("replaces the automatic Verse number for that slide only", () => {
    const slides = generateSlides("First stanza line\n\n[heading: Last verse]\nSecond stanza line\n\nThird stanza line", 4, false);
    expect(slides.map((s) => s.label)).toEqual(["Verse 1", "Last verse", "Verse 2"]);
  });

  it("keeps the heading as typed on every slide of a split stanza", () => {
    const slides = generateSlides("[heading: Verse 3 of 3]\none\ntwo\nthree\nfour", 2, true);
    expect(slides.map((s) => s.label)).toEqual(["Verse 3 of 3", "Verse 3 of 3"]);
  });

  it("starts a new slide when the tag follows lyrics with no blank line", () => {
    const slides = generateSlides("one\ntwo\n[heading: Refrain]\nthree", 4, false);
    expect(slides.map((s) => s.label)).toEqual(["Verse 1", "Refrain"]);
  });

  it("is read by the label parser, including the text after the tag", () => {
    expect(parseWorshipSectionLabelLine("[h: Bridge 2] Oh oh")).toMatchObject({ label: "Bridge 2", rest: "Oh oh" });
    expect(parseWorshipSectionLabelLine("[heading: ]")).toBeNull();
  });
});
