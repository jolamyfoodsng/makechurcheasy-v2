import { describe, expect, it } from "vitest";
import { fuzzyMatchTranslations } from "./dockBibleFuzzySearch";
import { POPULAR_CATALOG_BIBLES, TRANSLATION_SEARCH_ALIASES } from "./dockBibleCatalog";

const abbrs = (query: string) => fuzzyMatchTranslations(POPULAR_CATALOG_BIBLES, query, TRANSLATION_SEARCH_ALIASES).map((item) => item.abbr);

describe("fuzzyMatchTranslations", () => {
  it.each(["nkjvv", "nkjcc", "nkvj", "nkjv", "nkjb", "nkkjv", "nkj"])("finds NKJV first for %s", (query) => {
    expect(abbrs(query)[0]).toBe("NKJV");
  });
  it("finds close names, not just abbreviations", () => {
    expect(abbrs("amplifed")).toContain("AMP");
    expect(abbrs("pasion")).toContain("TPT");
  });
  it("finds KJV for a one-letter slip", () => {
    expect(abbrs("kjvv")[0]).toBe("KJV");
  });
  it("returns nothing for gibberish or very short text", () => {
    expect(abbrs("zqxwv")).toEqual([]);
    expect(abbrs("nk")).toEqual([]);
  });
});
