import { describe, expect, it } from "vitest";
import {
  deriveBibleAbbr,
  isCatalogBibleInstalled,
  normalizeBibleAbbr,
  resolveInstallAbbr,
} from "./bibleInstallService";
import type { CatalogBible, InstalledBible } from "./types";

function installed(overrides: Partial<InstalledBible>): Pick<InstalledBible, "id" | "abbr"> {
  return {
    id: overrides.id ?? "installed-id",
    abbr: overrides.abbr ?? "KJV",
  };
}

function catalog(overrides: Partial<CatalogBible>): CatalogBible {
  return {
    id: overrides.id ?? "catalog-id",
    name: overrides.name ?? "King James Version",
    language: overrides.language ?? "English",
    country: overrides.country ?? "US",
    version: overrides.version ?? "KJV",
    filename: overrides.filename ?? "kjv.xml",
    filesize: overrides.filesize ?? 1024,
    sha256: overrides.sha256 ?? "",
  };
}

describe("Bible install helpers", () => {
  it("normalizes Bible abbreviations before duplicate checks", () => {
    expect(normalizeBibleAbbr(" b ")).toBe("B");
  });

  it("treats a catalog row as installed when the abbreviation already exists", () => {
    expect(
      isCatalogBibleInstalled(
        [installed({ id: "different-catalog-id", abbr: "B" })],
        "new-catalog-id",
        " b ",
      ),
    ).toBe(true);
  });

  it("still treats a catalog row as installed when the catalog id matches", () => {
    expect(
      isCatalogBibleInstalled(
        [installed({ id: "same-catalog-id", abbr: "OTHER" })],
        "same-catalog-id",
        "B",
      ),
    ).toBe(true);
  });

  it("derives normalized abbreviations from catalog versions", () => {
    expect(deriveBibleAbbr(catalog({ version: " b " }))).toBe("B");
  });

  describe("Bibles that share initials", () => {
    const akuapem = { id: "akuapem", abbr: "AB", name: "Akuapem Bible", language: "Twi" };
    const asante = catalog({ id: "asante", name: "Asante Bible", language: "Twi", version: "AB" });

    it("lets a second Twi Bible install next to the first, under its own short name", () => {
      expect(isCatalogBibleInstalled([akuapem], asante.id, "AB", asante)).toBe(false);
      expect(resolveInstallAbbr(asante, [akuapem])).toBe("ASANTE");
    });

    it("keeps the initials when they are free", () => {
      expect(resolveInstallAbbr(asante, [])).toBe("AB");
    });

    it("separates same-named editions in different languages", () => {
      const yoruba = { id: "yor", abbr: "2B", name: "2010 Bible", language: "Yoruba" };
      const hausa = catalog({ id: "hau", name: "2010 Bible", language: "Hausa", version: "2010" });
      expect(isCatalogBibleInstalled([yoruba], hausa.id, "2B", hausa)).toBe(false);
      expect(resolveInstallAbbr(hausa, [yoruba])).toBe("HAU2B");
    });

    it("never returns a short name that is taken", () => {
      const taken = ["AB", "ASANTE", "TWIAB", "AB2"].map((abbr) => ({ id: abbr, abbr }));
      expect(resolveInstallAbbr(asante, taken)).toBe("AB3");
    });

    it("still refuses another copy of a real version", () => {
      const kjv = { id: "bundled", abbr: "KJV", name: "King James Bible", language: "English" };
      expect(isCatalogBibleInstalled([kjv], "other", "KJV", catalog({}))).toBe(true);
    });
  });
});
