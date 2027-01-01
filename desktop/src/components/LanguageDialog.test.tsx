import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import "../i18n";
import { LanguageDialog, findLanguages, languageOwnName } from "./LanguageDialog";

const codes = (search: string) => findLanguages(search).map((locale) => locale.code);

describe("LanguageDialog", () => {
  it("lists every language with the current one picked", () => {
    const html = renderToStaticMarkup(<LanguageDialog value="fr" onSave={() => {}} onClose={() => {}} />);
    expect(html.match(/type="radio"/g)).toHaveLength(8);
    expect(html).toMatch(/<input type="radio"[^>]*checked=""[^>]*value="fr"/);
    expect(html).toContain("Bible translations stay the same.");
    expect(html).toContain("Cancel");
    expect(html).toContain("Save language");
  });

  it("greets on first launch and has no Cancel", () => {
    const html = renderToStaticMarkup(<LanguageDialog welcome value="en-US" onSave={() => {}} />);
    expect(html).toContain("Welcome to MakeChurchEazy");
    expect(html).toContain("Continue");
    expect(html).not.toContain("Cancel");
  });

  it("finds languages by own name, English name or code, with or without accents", () => {
    expect(codes("yoruba")).toEqual(["yo"]);
    expect(codes("FRANCAIS")).toEqual(["fr"]);
    expect(codes("spanish")).toEqual(["es"]);
    expect(codes("twi")).toEqual(["ak"]);
    expect(codes("zzz")).toEqual([]);
    expect(codes(" ")).toHaveLength(8);
  });

  it("shows plain English as English", () => {
    expect(languageOwnName("en-US")).toBe("English");
  });
});
