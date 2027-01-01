import { describe, expect, it, vi } from "vitest";
import { BOOK_CHAPTERS } from "../dock/dockTypes";
import { ScriptureDetectionEngine } from "./scriptureEngine";
import { parseNumberWord, parseScriptureIntent, parseScriptureReference, resolveScriptureSpeech, createScriptureSpeechState } from "./scriptureParser";
import { loadBibleEmbeddings } from "../bible/bibleEmbeddings";

// Keep the regression suite offline; exercise the actual bundled Bible corpus.
vi.mock("../bible/bibleEmbeddings", () => ({
  hasEmbeddings: () => false,
  loadBibleEmbeddings: vi.fn(async () => false),
}));

describe("transcribed reference regressions", () => {
  it.each(Object.entries(BOOK_CHAPTERS))("preserves canonical references and the final chapter of %s", (book, maxChapter) => {
    expect(parseScriptureIntent(`${book} 1:1`)).toMatchObject({ type: "open", book, chapter: 1, verse: 1 });
    expect(parseScriptureIntent(`${book} chapter ${maxChapter}`)).toMatchObject({ type: "open", book, chapter: maxChapter, navigationOnly: true });
  });

  it.each([
    ["Psalm 23", "Psalms", 23, undefined],
    ["Romans chapter 11", "Romans", 11, undefined],
    ["Turn to John three sixteen.", "John", 3, 16],
    ["Romans chapter eight verse twenty eight.", "Romans", 8, 28],
    ["Second Corinthians chapter five verse twenty one.", "2 Corinthians", 5, 21],
    ["Psalm one hundred and nineteen verse one hundred and five", "Psalms", 119, 105],
    ["Song of Solomon two verse one", "Song of Solomon", 2, 1],
    ["Jude verse twenty four", "Jude", 1, 24],
    ["2 John verse six", "2 John", 1, 6],
    ["1 John 4:8.", "1 John", 4, 8],
  ])("resolves %s", (text, book, chapter, verse) => {
    expect(parseScriptureIntent(text)).toMatchObject({ type: "open", book, chapter, verse });
  });

  it.each(["John 3:16 to 18", "John chapter three verses sixteen through eighteen", "John 3 verses 16-18"])("preserves range %s", (text) => {
    expect(parseScriptureReference(text)).toMatchObject({ book: "John", chapter: 3, verse: 16, endVerse: 18 });
  });

  it("does not consume arbitrary number prefixes as verse commands", () => {
    expect(parseNumberWord("19 people came today")).toBeNull();
    expect(parseNumberWord("3:16")).toBeNull();
  });

  it("keeps a new book free of the previous chapter", () => {
    const state = createScriptureSpeechState();
    resolveScriptureSpeech("John 3:16", state, 1000);
    resolveScriptureSpeech("Genesis", state, 1500);
    expect(resolveScriptureSpeech("verse seven", state, 2000)?.shouldProject ?? false).toBe(false);
    expect(state.lastChapter).toBeNull();
  });

  it.each([
    "For God so loved the world that he gave his only begotten son",
    "And the eyes of them both were opened",
    "He has given us all things that pertain to life and godliness",
    "The race is not to the swift",
    "Let us look at what the Lord has done",
  ])("does not classify a quotation as a book reference: %s", (text) => {
    expect(parseScriptureReference(text)).toBeNull();
  });
});

describe("scripture engine conversations", () => {
  it("finds a short new quotation across old context and follows it with next verse", async () => {
    const engine = new ScriptureDetectionEngine();
    await engine.processChunk("Psalms 91:1", true);
    const matches = await engine.searchQuotesWithText("God loved the world");
    expect(matches[0]?.candidate).toMatchObject({ label: "John 3:16", source: "keyword", confidence: 1 });
    expect((await engine.processChunk("next verse", true)).matches[0]?.candidate.label).toBe("John 3:17");
  });

  it("shows shared exact phrases immediately without loading a semantic model", async () => {
    vi.mocked(loadBibleEmbeddings).mockClear();
    const engine = new ScriptureDetectionEngine();
    const matches = await engine.searchQuotesWithText("sons of men");
    expect(matches).toHaveLength(5);
    expect(matches.every((m) => m.candidate.source === "fuzzy" && m.candidate.snippet.toLowerCase().includes("sons of men"))).toBe(true);
    expect(loadBibleEmbeddings).not.toHaveBeenCalled();
    expect(engine.getBoundPassage()).toBeNull();
  });

  it("offers similar words for an inexact utterance without treating it as a certain quote", async () => {
    vi.mocked(loadBibleEmbeddings).mockClear();
    const engine = new ScriptureDetectionEngine();
    const matches = await engine.searchQuotesWithText("You shall be called sons of men", undefined, { mode: "closest" });
    expect(matches.length).toBeGreaterThan(1);
    expect(matches.every((m) => m.candidate.source === "fuzzy")).toBe(true);
    expect(loadBibleEmbeddings).not.toHaveBeenCalled();
  });
  it.each([
    ["John 3:16", "Genesis chapter 4", "verse 7", "Genesis", 4, 7],
    ["John 3:16", "Genesis", "chapter 4 verse 7", "Genesis", 4, 7],
    ["John 3:16", "sorry chapter four", "next verse", "John", 4, 17],
    ["John 3:16", "next chapter", "sorry verse seven", "John", 4, 7],
  ])("uses current context after %s / %s / %s", async (first, second, third, book, chapter, verse) => {
    const engine = new ScriptureDetectionEngine();
    await engine.processChunk(first, true);
    await engine.processChunk(second, true);
    const result = await engine.processChunk(third, true);
    expect(result.matches[0]?.candidate).toMatchObject({ book, chapter, verse });
  });

  it("supports a book, chapter command, and verse command in separate turns", async () => {
    const engine = new ScriptureDetectionEngine();
    await engine.processChunk("John", true);
    await engine.processChunk("chapter three", true);
    expect((await engine.processChunk("verse sixteen", true)).matches[0]?.candidate.label).toBe("John 3:16");
  });

  it.each([
    ["And the Lord— Exodus 34, I'll read from verse 5.", "Exodus", 34, 5],
    ["Romans chapter 9. Okay, let's read something in the book of Romans chapter 9. Praise God. Let me read from verse 10.", "Romans", 9, 10],
  ])("resolves a verse announced after the chapter in the same turn", async (speech, book, chapter, verse) => {
    const engine = new ScriptureDetectionEngine();
    const result = await engine.processChunk(speech, true);
    expect(result.matches[0]?.candidate).toMatchObject({ book, chapter, verse });
  });

  it("retains the chapter while the verse arrives in a later speech turn", async () => {
    const engine = new ScriptureDetectionEngine();
    await engine.processChunk("Romans chapter 9. Okay, let's read something in the book of Romans chapter 9. Praise God.", true);
    const result = await engine.processChunk("I'm going to read from— let me read from verse 10.", true);
    expect(result.matches[0]?.candidate).toMatchObject({ book: "Romans", chapter: 9, verse: 10 });
  });

  it("uses the correction at the end of the same audio turn", async () => {
    const engine = new ScriptureDetectionEngine();
    const result = await engine.processChunk("John 3:16, sorry verse seventeen", true);
    expect(result.matches[0]?.candidate.label).toBe("John 3:17");
  });

  it("holds book and chapter context across separate finalized chunks", async () => {
    const engine = new ScriptureDetectionEngine();
    await engine.processChunk("John", true);
    await engine.processChunk("three", true);
    const result = await engine.processChunk("sixteen.", true);
    expect(result.matches[0]?.candidate).toMatchObject({ book: "John", chapter: 3, verse: 16 });
  });

  it("does not apply an interim relative command twice", async () => {
    const engine = new ScriptureDetectionEngine();
    await engine.processChunk("John 3:16", true);
    await engine.processChunk("next verse", false);
    const result = await engine.processChunk("next verse", true);
    expect(result.matches[0]?.candidate).toMatchObject({ book: "John", chapter: 3, verse: 17 });
  });

  it("does not project commentary that starts with a number", async () => {
    const engine = new ScriptureDetectionEngine();
    await engine.processChunk("John 3:16", true);
    const result = await engine.processChunk("19 people came today", true);
    expect(result.matches).toEqual([]);
  });

  it("does not reuse the previous verse after a book-only transition", async () => {
    const engine = new ScriptureDetectionEngine();
    await engine.processChunk("John 3:16", true);
    await engine.processChunk("Genesis", true);
    expect((await engine.processChunk("verse 7", true)).matches).toEqual([]);
  });

  it("finds the eyes quotation then navigates within that passage", async () => {
    const engine = new ScriptureDetectionEngine();
    await engine.processChunk("John 3:16", true);
    const matches = await engine.searchQuotesWithText("And the eyes of them both were opened.");
    expect(matches[0]?.candidate).toMatchObject({ book: "Genesis", chapter: 3, verse: 7 });
    expect((await engine.processChunk("next verse", true)).matches[0]?.candidate).toMatchObject({ book: "Genesis", chapter: 3, verse: 8 });
  });

  it.each([
    ["For God so loved the world that he gave his only begotten son", "John", 3, 16],
    ["the race is not to the swift", "Ecclesiastes", 9, 11],
    ["eyes both opened", "Genesis", 3, 7],
  ])("finds quoted words from the actual corpus: %s", async (text, book, chapter, verse) => {
    const engine = new ScriptureDetectionEngine();
    expect((await engine.searchQuotesWithText(text))[0]?.candidate).toMatchObject({ book, chapter, verse });
  });
});

describe("keyword index suggestions (no AI, fast)", () => {
  const FAMOUS_GOOD = ["Psalms 34:8", "Psalms 100:5", "Psalms 136:1", "Psalms 107:1", "1 Chronicles 16:34", "Nahum 1:7"];
  const label = (m: { candidate: { book: string; chapter: number; verse: number } }) =>
    `${m.candidate.book} ${m.candidate.chapter}:${m.candidate.verse}`;

  it("suggests verses when the pastor does not use the King James wording", async () => {
    vi.mocked(loadBibleEmbeddings).mockClear();
    const engine = new ScriptureDetectionEngine();
    const matches = await engine.quickQuoteSuggestions("God has been so good");
    expect(matches.length).toBeGreaterThanOrEqual(3);
    expect(matches.some((m) => FAMOUS_GOOD.includes(label(m)))).toBe(true);
    // Suggestions only: never confident enough to project on their own.
    expect(matches.every((m) => m.candidate.source === "fuzzy" && m.confidence < 0.9)).toBe(true);
    expect(loadBibleEmbeddings).not.toHaveBeenCalled();
  }, 30_000);

  it("finds the verse for modern wording of a famous passage", async () => {
    const engine = new ScriptureDetectionEngine();
    const matches = await engine.quickQuoteSuggestions("the Lord is my shepherd and I will not lack anything");
    expect(label(matches[0])).toBe("Psalms 23:1");
  }, 30_000);

  it("answers in well under 100 ms once the index is built", async () => {
    const engine = new ScriptureDetectionEngine();
    await engine.quickQuoteSuggestions("God is good");
    const started = performance.now();
    await engine.quickQuoteSuggestions("don't worry about anything but pray about everything");
    expect(performance.now() - started).toBeLessThan(100);
  }, 30_000);

  it("fills in suggestions from the index when the exact-quote search finds little", async () => {
    const engine = new ScriptureDetectionEngine();
    const matches = await engine.searchQuotesWithText("don't be anxious about anything", undefined, { mode: "closest" });
    expect(matches.map(label)).toEqual(expect.arrayContaining(["Philippians 4:6"]));
  }, 60_000);

  it("ignores ordinary sermon chatter", async () => {
    const engine = new ScriptureDetectionEngine();
    expect(await engine.quickQuoteSuggestions("you know what I mean church")).toEqual([]);
  }, 30_000);
});

describe("English and French listening", () => {
  it("opens French references, follows on from them, and still opens English ones", async () => {
    const engine = new ScriptureDetectionEngine({ french: true });
    const heard = async (text: string) => (await engine.processChunk(text, true)).matches.map((m) => m.candidate.label);
    expect(engine.isReferenceSpeech("Ouvrons nos Bibles dans Jean chapitre trois verset seize.")).toBe(true);
    expect(await heard("Ouvrons nos Bibles dans Jean chapitre trois verset seize.")).toEqual(["John 3:16"]);
    expect(await heard("Le verset suivant.")).toEqual(["John 3:17"]);
    expect(await heard("Lisons le verset vingt.")).toEqual(["John 3:20"]);
    expect(await heard("Romans chapter 8 verse 28")).toEqual(["Romans 8:28"]);
    expect(await heard("Matthieu 5 versets 3 à 5")).toEqual(["Matthew 5:3", "Matthew 5:4", "Matthew 5:5"]);
    expect(engine.isReferenceSpeech("Le 3 janvier nous avons prié avec vous.")).toBe(false);
    expect(await engine.searchQuotesWithText("Car Dieu a tant aimé le monde qu'il a donné son Fils unique")).toEqual([]);
  });

  it("shows nothing when the French book is unclear, and does not go back to the last book", async () => {
    const engine = new ScriptureDetectionEngine({ french: true });
    const heard = async (text: string) => (await engine.processChunk(text, true)).matches.map((m) => m.candidate.label);
    expect(await heard("Romains chapitre 8, verset 28.")).toEqual(["Romans 8:28"]);
    expect(engine.isReferenceSpeech("Song 91, verset 1.")).toBe(true);
    expect(await heard("Song 91, verset 1.")).toEqual([]);
    expect(await heard("Verset 2.")).toEqual([]);
    expect(await heard("Le verset suivant.")).toEqual([]);
    expect(await heard("Psaume 91, verset 1.")).toEqual(["Psalms 91:1"]);
    expect(await heard("Verset 2.")).toEqual(["Psalms 91:2"]);
  });

  it("does not read French unless it was chosen", () => {
    expect(new ScriptureDetectionEngine().isReferenceSpeech("Jean chapitre 3 verset 16")).toBe(false);
  });
});
