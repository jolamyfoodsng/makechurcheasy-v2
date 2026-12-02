import { describe, expect, it, vi } from "vitest";

// A TPT-shaped Bible: Genesis 1:7–8 are merged (no verse 8), and Exodus is missing.
vi.mock("./bibleDb", () => ({
  getTranslationData: vi.fn(async (abbr: string) =>
    abbr === "TPT"
      ? {
          Genesis: { "1": { "1": "When God created the heavens and the earth,", "7": "He made the dome… day two.", "9": "And God said…", "10": "God called the dry ground “Land.”" } },
          Joshua: { "1": { "1": "After the death of Moses…" } },
        }
      : undefined),
}));

const { getAvailableBooks, getChapter } = await import("./bibleData");

describe("Partial translations (TPT)", () => {
  it("lists only the books the translation has, in Bible order", async () => {
    expect(await getAvailableBooks("TPT")).toEqual(["Genesis", "Joshua"]);
  });

  it("keeps the last verse of a chapter with merged verses", async () => {
    const passage = await getChapter("Genesis", 1, "TPT");
    expect(passage.verses.map((v) => v.verse)).toEqual([1, 7, 9, 10]);
  });

  it("returns no verses for a book the translation lacks", async () => {
    expect((await getChapter("Exodus", 1, "TPT")).verses).toEqual([]);
  });
});
