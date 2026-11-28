import { describe, expect, it } from "vitest";
import { getTranslationMetadata, matchesTranslationAlias } from "./translation-metadata";
import { isKnownIncompleteBibleFile } from "./incomplete-bibles";

describe("TPT (English Passion Bible) catalog entry", () => {
  it("maps the new file to TPT", () => {
    expect(getTranslationMetadata("EnglishPassionTranslationBible.xml")?.abbreviation).toBe("TPT");
  });

  it("retires the old TPT file and the raw Passion source", () => {
    expect(isKnownIncompleteBibleFile("EnglishTPTBible.xml")).toBe(true);
    expect(isKnownIncompleteBibleFile("EnglishPassionBible.xml")).toBe(true);
    expect(isKnownIncompleteBibleFile("EnglishPassionTranslationBible.xml")).toBe(false);
  });

  it.each(["passion", "The Passion", "PASSION TRANSLATION", "english passion bible", "English Passion Translation"])(
    "matches %s by alias",
    (query) => {
      expect(matchesTranslationAlias("TPT", query)).toBe(true);
    },
  );

  it("does not alias-match other translations or unrelated words", () => {
    expect(matchesTranslationAlias("KJV", "passion")).toBe(false);
    expect(matchesTranslationAlias("TPT", "message")).toBe(false);
    expect(matchesTranslationAlias(null, "passion")).toBe(false);
  });
});
