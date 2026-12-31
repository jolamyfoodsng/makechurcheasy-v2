import { describe, expect, it } from "vitest";
import { markedBibleSlides, markedRangeSlide, verseMarkKey } from "./verseMarks";

const text = "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.";
const verses = [{ verse: 16, text }, { verse: 17, text: "For God sent not his Son into the world to condemn the world." }];
const key = verseMarkKey("KJV", "John", 3, 16);

describe("verseMarks", () => {
  it("leaves unmarked verses as they are", () => {
    const slides = markedBibleSlides("John", 3, "KJV", verses, { highlights: {}, splits: {} });
    expect(slides.map((s) => s.key)).toEqual(["bible:John:3:16:KJV", "bible:John:3:17:KJV"]);
    expect(slides[0].text).toBe(text);
  });

  it("splits a verse into parts and marks highlighted words", () => {
    const marks = { highlights: { [key]: [{ t: "God", c: "yellow" }] }, splits: { [key]: "parts-2" } };
    const slides = markedBibleSlides("John", 3, "KJV", verses, marks);
    expect(slides.map((s) => s.verse)).toEqual([16, 16, 17]);
    expect(slides[0].text).toContain("*[#facc15]God*");
    expect(new Set(slides.map((s) => s.key)).size).toBe(3);
    expect(markedRangeSlide("John", 3, "KJV", [verses[0]], marks, 1)?.key).toBe(slides[1].key);
  });

  it("highlights inside a range without splitting it", () => {
    const marks = { highlights: { [key]: [{ t: "loved", c: "theme" }] }, splits: { [key]: "parts-2" } };
    const slide = markedRangeSlide("John", 3, "KJV", verses, marks);
    expect(slide?.text).toContain("*loved*");
    expect(slide?.key).toContain("~");
  });
});
