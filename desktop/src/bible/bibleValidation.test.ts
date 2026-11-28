import { describe, expect, it } from "vitest";
import {
  assertCompleteBibleData,
  filterDownloadableCatalogBibles,
  isCompleteBibleData,
  isSupersededInstalledBible,
} from "./bibleValidation";
import type { CatalogBible, RawBibleData } from "./types";

const OLD_TPT_ID = "b6a75cb9-e04f-de09-da37-d47abc295f66";
const NEW_TPT_ID = "ca3edf8a-07ad-99e0-0b07-e2eb9456ee9a";

function catalog(id: string, filename: string): CatalogBible {
  return { id, filename, name: "The Passion Translation", language: "English", country: "", version: "TPT", filesize: 1, sha256: "" };
}

describe("Bible validation", () => {
  it("accepts a partial translation such as TPT (no Exodus, only some books)", () => {
    const partial: RawBibleData = {
      Genesis: { "1": { "1": "When God created the heavens and the earth,", "8": "" } },
      John: { "3": { "16": "For here is the way God loved the world—" } },
    };
    expect(isCompleteBibleData(partial)).toBe(true);
    expect(() => assertCompleteBibleData(partial, "TPT")).not.toThrow();
  });

  it("still refuses a Bible with no verse text at all", () => {
    expect(isCompleteBibleData({})).toBe(false);
    expect(isCompleteBibleData({ Genesis: { "1": { "1": "  " } } })).toBe(false);
    expect(() => assertCompleteBibleData({}, "TPT")).toThrow(/no verse text/);
  });

  it("hides the retired TPT and raw Passion files but offers the new TPT", () => {
    const visible = filterDownloadableCatalogBibles([
      catalog(OLD_TPT_ID, "EnglishTPTBible.xml"),
      catalog("0a5f01d6-4856-f192-44bd-3a665f8e3d39", "EnglishPassionBible.xml"),
      catalog(NEW_TPT_ID, "EnglishPassionTranslationBible.xml"),
    ]);
    expect(visible.map((bible) => bible.id)).toEqual([NEW_TPT_ID]);
  });

  it("flags an installed copy of the old TPT as replaced", () => {
    expect(isSupersededInstalledBible({ id: OLD_TPT_ID })).toBe(true);
    expect(isSupersededInstalledBible({ id: NEW_TPT_ID })).toBe(false);
    expect(isSupersededInstalledBible({ id: "TPT" })).toBe(false);
    expect(isSupersededInstalledBible(undefined)).toBe(false);
  });
});
