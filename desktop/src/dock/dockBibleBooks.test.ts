import { describe, expect, it } from "vitest";
import { filterBooksForTranslation, getAdjacentAvailableBook } from "./dockBibleBooks";

const ORDER = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua"];
// TPT has Genesis and Joshua but not Exodus–Deuteronomy.
const TPT = new Set(["Genesis", "Joshua"]);

describe("Dock book picker for partial translations", () => {
  it("lists only books the translation has", () => {
    expect(filterBooksForTranslation(ORDER, TPT)).toEqual(["Genesis", "Joshua"]);
  });

  it("lists every book while the translation's books are unknown", () => {
    expect(filterBooksForTranslation(ORDER, null)).toEqual(ORDER);
    expect(filterBooksForTranslation(ORDER, new Set())).toEqual(ORDER);
  });

  it("skips missing books when moving to the next or previous book", () => {
    expect(getAdjacentAvailableBook(ORDER, "Genesis", 1, TPT)).toBe("Joshua");
    expect(getAdjacentAvailableBook(ORDER, "Joshua", -1, TPT)).toBe("Genesis");
    expect(getAdjacentAvailableBook(ORDER, "Numbers", 1, TPT)).toBe("Joshua");
    expect(getAdjacentAvailableBook(ORDER, "Joshua", 1, TPT)).toBeNull();
    expect(getAdjacentAvailableBook(ORDER, "Genesis", 1, null)).toBe("Exodus");
  });
});
