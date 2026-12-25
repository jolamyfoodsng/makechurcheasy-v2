import { describe, expect, it } from "vitest";
import {
  detectActiveTranslationPrompt,
  getTranslationDirectiveSuggestions,
  matchesTranslationSearch,
  POPULAR_CATALOG_BIBLES,
} from "./dockBibleCatalog";

describe("dockBibleCatalog — Active translation directive detection", () => {
  it("detects trailing @ trigger", () => {
    const prompt = detectActiveTranslationPrompt("jn3:16 @");
    expect(prompt).not.toBeNull();
    expect(prompt?.trigger).toBe("@");
    expect(prompt?.partial).toBe("");
    expect(prompt?.baseQuery).toBe("jn3:16");
    expect(prompt?.parsedBase?.book).toBe("John");
    expect(prompt?.parsedBase?.chapter).toBe(3);
    expect(prompt?.parsedBase?.verse).toBe(16);
  });

  it("detects glued @ trigger (j3.16@amp)", () => {
    const prompt = detectActiveTranslationPrompt("j3.16@amp");
    expect(prompt).not.toBeNull();
    expect(prompt?.trigger).toBe("@");
    expect(prompt?.partial).toBe("AMP");
    expect(prompt?.baseQuery).toBe("j3.16");
    expect(prompt?.parsedBase?.book).toBe("John");
    expect(prompt?.parsedBase?.chapter).toBe(3);
    expect(prompt?.parsedBase?.verse).toBe(16);
  });

  it("detects glued slash trigger (ps23/kjv)", () => {
    const prompt = detectActiveTranslationPrompt("ps23/kjv");
    expect(prompt).not.toBeNull();
    expect(prompt?.trigger).toBe("/");
    expect(prompt?.partial).toBe("KJV");
    expect(prompt?.baseQuery).toBe("ps23");
    expect(prompt?.parsedBase?.book).toBe("Psalms");

    const promptSpace = detectActiveTranslationPrompt("ps 23/kjv");
    expect(promptSpace?.parsedBase?.book).toBe("Psalms");
    expect(promptSpace?.parsedBase?.chapter).toBe(23);
  });

  it("detects trailing slash trigger (ps23/)", () => {
    const prompt = detectActiveTranslationPrompt("ps23/");
    expect(prompt).not.toBeNull();
    expect(prompt?.trigger).toBe("/");
    expect(prompt?.partial).toBe("");
    expect(prompt?.baseQuery).toBe("ps23");
    expect(prompt?.parsedBase?.book).toBe("Psalms");
  });

  it("detects tilde hot-swap trigger (rom 8:28 ~nlt)", () => {
    const prompt = detectActiveTranslationPrompt("rom 8:28 ~nlt");
    expect(prompt).not.toBeNull();
    expect(prompt?.trigger).toBe("~");
    expect(prompt?.partial).toBe("NLT");
    expect(prompt?.baseQuery).toBe("rom 8:28");
    expect(prompt?.parsedBase?.book).toBe("Romans");
    expect(prompt?.parsedBase?.chapter).toBe(8);
    expect(prompt?.parsedBase?.verse).toBe(28);
  });

  it("detects quick compare triggers (jn 3:16 // and jn 3:16 // msg)", () => {
    const emptyPrompt = detectActiveTranslationPrompt("jn 3:16 //");
    expect(emptyPrompt).not.toBeNull();
    expect(emptyPrompt?.trigger).toBe("//");
    expect(emptyPrompt?.partial).toBe("");

    const partialPrompt = detectActiveTranslationPrompt("jn 3:16 // msg");
    expect(partialPrompt).not.toBeNull();
    expect(partialPrompt?.trigger).toBe("//");
    expect(partialPrompt?.partial).toBe("MSG");
  });

  it("detects standalone directive triggers (@amp, ~msg, /esv)", () => {
    const atPrompt = detectActiveTranslationPrompt("@amp");
    expect(atPrompt).not.toBeNull();
    expect(atPrompt?.trigger).toBe("@");
    expect(atPrompt?.partial).toBe("AMP");
    expect(atPrompt?.baseQuery).toBe("");

    const tildePrompt = detectActiveTranslationPrompt("~msg");
    expect(tildePrompt?.trigger).toBe("~");
    expect(tildePrompt?.partial).toBe("MSG");

    const slashPrompt = detectActiveTranslationPrompt("/esv");
    expect(slashPrompt?.trigger).toBe("/");
    expect(slashPrompt?.partial).toBe("ESV");
  });

  it("returns null for non-directive scripture queries", () => {
    expect(detectActiveTranslationPrompt("jn 3:16")).toBeNull();
    expect(detectActiveTranslationPrompt("romans 8:28")).toBeNull();
    expect(detectActiveTranslationPrompt("psalm 23")).toBeNull();
  });
});

describe("dockBibleCatalog — getTranslationDirectiveSuggestions", () => {
  const installed = [
    { value: "KJV", label: "King James Version", language: "English" },
    { value: "NKJV", label: "New King James Version", language: "English" },
  ];

  it("ranks installed translations first followed by downloadable catalog translations", () => {
    const prompt = detectActiveTranslationPrompt("jn 3:16 @")!;
    const suggestions = getTranslationDirectiveSuggestions(prompt, installed, 6);

    expect(suggestions.length).toBeGreaterThanOrEqual(4);
    // Installed items first
    expect(suggestions[0].abbr).toBe("KJV");
    expect(suggestions[0].isInstalled).toBe(true);
    expect(suggestions[0].isDownloadable).toBe(false);

    expect(suggestions[1].abbr).toBe("NKJV");
    expect(suggestions[1].isInstalled).toBe(true);

    // Downloadable items follow
    const downloadable = suggestions.filter((s) => s.isDownloadable);
    expect(downloadable.length).toBeGreaterThan(0);
    expect(downloadable.some((d) => d.abbr === "AMP" || d.abbr === "NIV" || d.abbr === "NLT")).toBe(true);
  });

  it("filters suggestions by partial match (e.g. @a matches AMP, AMPC, ASV)", () => {
    const prompt = detectActiveTranslationPrompt("jn 3:16 @a")!;
    const suggestions = getTranslationDirectiveSuggestions(prompt, installed, 10);

    const abbrs = suggestions.map((s) => s.abbr);
    expect(abbrs).toContain("AMP");
    expect(abbrs).toContain("AMPC");
    expect(abbrs).toContain("ASV");
    expect(abbrs).not.toContain("MSG");
    expect(abbrs).not.toContain("KJV");
  });

  it("formats prompt label cleanly with canonical book name if resolved", () => {
    const prompt = detectActiveTranslationPrompt("j3.16@amp")!;
    const suggestions = getTranslationDirectiveSuggestions(prompt, installed, 5);

    const amp = suggestions.find((s) => s.abbr === "AMP");
    expect(amp).toBeDefined();
    expect(amp?.label).toBe("John 3:16 @amp");
  });
});

describe("dockBibleCatalog — curated list", () => {
  // These ids once pointed at Bibles the live catalog does not have, so every download failed.
  it("does not offer catalog ids that no longer exist", () => {
    const missing = [
      "53a1fe73-671c-300e-362c-fa94d8bc0734", "d31317ae-8547-5e92-3c87-897ea4f9c522",
      "a68f6bf2-628a-7c9c-2fe1-24891b29a286", "1b0337b5-22d7-b7d6-7c0b-33c94d03e945",
      "1cb0616b-ebcc-d88e-61c0-eb26c483d3e3", "3d9f3794-2790-2508-3cfc-5b6531393630",
      "8f7bfa69-1c9f-3a05-a827-84bc46313b5e", "9b36d0bc-5221-508b-aa58-54c34a2e5d7a",
      "211832bc-2234-582d-a2f0-f942ba6017b2",
    ];
    const ids = POPULAR_CATALOG_BIBLES.map((bible) => bible.id);
    expect(ids.filter((id) => missing.includes(id))).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("dockBibleCatalog — TPT (English Passion Bible) search", () => {
  const tpt = { abbr: "TPT", name: "The Passion Translation", language: "English" };

  it.each(["tpt", "TPT", "passion", "Passion", "the passion", "THE PASSION", "passion translation", "english passion bible", "English  Passion Bible", "passion bible"])(
    "finds TPT for %s",
    (query) => {
      expect(matchesTranslationSearch(tpt, query)).toBe(true);
    },
  );

  it("does not match unrelated searches", () => {
    expect(matchesTranslationSearch(tpt, "message")).toBe(false);
    expect(matchesTranslationSearch({ abbr: "KJV", name: "King James Version" }, "passion")).toBe(false);
  });

  it("offers the new TPT download in the curated list", () => {
    const entry = POPULAR_CATALOG_BIBLES.find((bible) => bible.abbr === "TPT");
    expect(entry?.id).toBe("ca3edf8a-07ad-99e0-0b07-e2eb9456ee9a");
  });

  it("suggests TPT for @passion and @tpt directives", () => {
    for (const query of ["jn3:16 @passion", "jn3:16 @tpt"]) {
      const prompt = detectActiveTranslationPrompt(query);
      expect(prompt).not.toBeNull();
      const suggestions = getTranslationDirectiveSuggestions(prompt!, []);
      expect(suggestions.some((s) => s.abbr === "TPT" && s.isDownloadable)).toBe(true);
    }
  });
});
