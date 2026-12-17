import { describe, expect, it } from "vitest";
import { searchBibleRanked } from "./bibleData";

describe("Bible keyword search", () => {
  it.each([
    ["God loved the world", "John", 3, 16],
    ["shall be called sons of God", "1 John", 3, 1],
    ["they shall be called children of God", "Matthew", 5, 9],
    ["blessed are the peacemakers", "Matthew", 5, 9],
  ])("ranks short spoken wording first: %s", async (query, book, chapter, verse) => {
    expect((await searchBibleRanked(String(query), "KJV", 5))[0]).toMatchObject({ book, chapter, verse, endVerse: undefined });
  });

  it.each([
    ["great shall be the peace", "Isaiah", 54, 13],
    ["greate shall be the peace", "Isaiah", 54, 13],
    ["great shall be the peace of thy children", "Isaiah", 54, 13],
  ])("finds verses whose italic supplied words are missing from the stored text: %s", async (query, book, chapter, verse) => {
    expect((await searchBibleRanked(String(query), "KJV", 5))[0]).toMatchObject({ book, chapter, verse });
  });

  it.each([
    ["lve the world"],
    ["loe the world"],
    ["lov the world"],
    ["luv the world"],
    ["Ive the world"],
  ])("still finds the love verses when love is mistyped: %s", async (query) => {
    const top = (await searchBibleRanked(String(query), "KJV", 3)).map((r) => `${r.book} ${r.chapter}:${r.verse}`);
    expect(top).toContain("John 3:16");
    expect(top).toContain("1 John 2:15");
  });

  it.each([
    ["God so loved the wrld", "John", 3, 16],
    ["blesed are the peacemakers", "Matthew", 5, 9],
  ])("still corrects typos in the middle of a word: %s", async (query, book, chapter, verse) => {
    expect((await searchBibleRanked(String(query), "KJV", 5))[0]).toMatchObject({ book, chapter, verse });
  });

  it.each([
    ["the lord is my sheperd", "Psalms", 23, 1],
    ["I can do all thigns through christ who strenghtens me", "Philippians", 4, 13],
    ["trust in the lord with all your haert", "Proverbs", 3, 5],
    ["in the begining god created", "Genesis", 1, 1],
    ["the fruit of the sprit is lov joy peace", "Galatians", 5, 22],
    ["fear not for I am with yuo", "Isaiah", 41, 10],
    ["the wages of sinn is deth", "Romans", 6, 23],
    ["rejoyce in the lord alwys", "Philippians", 4, 4],
    ["ather forgive them", "Luke", 23, 34],
  ])("finds the verse with several typos, including a wrong or missing first letter: %s", async (query, book, chapter, verse) => {
    expect((await searchBibleRanked(String(query), "KJV", 5))[0]).toMatchObject({ book, chapter, verse });
  });

  it("returns distinct actual verses for a phrase shared by many passages", async () => {
    const results = await searchBibleRanked("sons of men", "KJV", 5);
    expect(results).toHaveLength(5);
    expect(new Set(results.map((r) => `${r.book} ${r.chapter}:${r.verse}`)).size).toBe(5);
    expect(results.every((r) => r.text.toLowerCase().includes("sons of men") && !r.endVerse)).toBe(true);
  });

  it("keeps cached results isolated from callers and book/chapter filters", async () => {
    const first = await searchBibleRanked("sons of men", "KJV", 5);
    first[0].text = "modified by caller";
    expect((await searchBibleRanked("sons of men", "KJV", 5))[0].text).not.toBe("modified by caller");
    const scoped = await searchBibleRanked("sons of men", "KJV", 5, { book: "Psalms", chapter: 33 });
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((r) => r.book === "Psalms" && r.chapter === 33)).toBe(true);
  });
  it("finds adjacent verse matches for phrase fragments", async () => {
    const results = await searchBibleRanked("all things must bow confess", "KJV", 5);
    const top = results[0];

    expect(top).toMatchObject({
      book: "Philippians",
      chapter: 2,
      verse: 10,
      endVerse: 11,
    });
  });

  it("finds exact scripture phrases without a verse-specific alias", async () => {
    const results = await searchBibleRanked("And the eyes of them both were opened.", "KJV", 5);

    expect(results[0]).toMatchObject({
      book: "Genesis",
      chapter: 3,
      verse: 7,
    });
    expect(results[0].score).toBeGreaterThanOrEqual(0.9);
  });

  it("finds KJV phrases from the corpus without a verse-specific alias", async () => {
    const results = await searchBibleRanked("Let him ask God if he lack wisdom.", "KJV", 5);

    expect(results[0]).toMatchObject({
      book: "James",
      chapter: 1,
      verse: 5,
    });
    expect(results[0].score).toBeGreaterThanOrEqual(0.9);
  });

  it("finds scripture from content words when filler words are missing", async () => {
    const results = await searchBibleRanked("eyes both opened", "KJV", 5);

    expect(results[0]).toMatchObject({
      book: "Genesis",
      chapter: 3,
      verse: 7,
    });
  });

  it("finds sermon-style fragments from distinctive verse words", async () => {
    const results = await searchBibleRanked("gift righteousness reign life", "KJV", 5);

    expect(results[0]).toMatchObject({
      book: "Romans",
      chapter: 5,
      verse: 17,
    });
  });

  it("normalizes common KJV wording during corpus search", async () => {
    const results = await searchBibleRanked("god has not given us spirit fear power love sound mind", "KJV", 5);

    expect(results[0]).toMatchObject({
      book: "2 Timothy",
      chapter: 1,
      verse: 7,
    });
  });

  it("finds partial quotes without relying on alias lookup", async () => {
    const results = await searchBibleRanked("made himself no reputation form servant likeness men", "KJV", 5);

    expect(results[0]).toMatchObject({
      book: "Philippians",
      chapter: 2,
      verse: 7,
    });
  });

  it("finds Romans 9:13 from the modern wording of the KJV quote", async () => {
    const results = await searchBibleRanked("JACOB I LOVE, ESAU I HATE", "KJV", 5);

    expect(results[0]).toMatchObject({
      book: "Romans",
      chapter: 9,
      verse: 13,
    });
  });

  it.each([
    ["I love Jacob", 13],
    ["Jacob loved", 13],
    ["Esau hated", 13],
  ])("finds Romans 9:%s from a short natural-language fragment", async (query, verse) => {
    const results = await searchBibleRanked(query, "KJV", 5);

    expect(results[0]).toMatchObject({
      book: "Romans",
      chapter: 9,
      verse,
    });
  });

  it.each([
    ["by his stripes I am healed", "Isaiah", 53, 5],
    ["greater is he that is in me", "1 John", 4, 4],
    ["God will never leave you", "Hebrews", 13, 5],
    ["the race is not to the swift", "Ecclesiastes", 9, 11],
  ])("finds natural-language Bible wording: %s", async (query, book, chapter, verse) => {
    const results = await searchBibleRanked(query, "KJV", 5);
    expect(results[0]).toMatchObject({ book, chapter, verse });
  });

  it.each([
    ["favor in the sight of men", "Proverbs", 3, 4],
    ["favour in the sight of men", "Proverbs", 3, 4],
    ["honour thy father", "Exodus", 20, 12],
    ["honor thy father", "Exodus", 20, 12],
  ])("matches British and American spelling variants: %s", async (query, book, chapter, verse) => {
    const results = await searchBibleRanked(query, "KJV", 5);

    expect(results.some((result) =>
      result.book === book &&
      result.chapter === chapter &&
      result.verse === verse,
    )).toBe(true);
  });

  it.each(["30", "30%", "3", "100"])("keeps numeric searches searchable: %s", async (query) => {
    const results = await searchBibleRanked(query, "KJV", 5);

    expect(results.length).toBeGreaterThan(0);
    expect(
      results.some(
        (result) =>
          /thirty|hundred/i.test(result.text) ||
          result.chapter === Number(query.replace(/%/g, "")) ||
          result.verse === Number(query.replace(/%/g, "")),
      ),
    ).toBe(true);
  });

  it("finds verses with hundred or 100 interchangeably", async () => {
    const wordResults = await searchBibleRanked("hundred sheep", "KJV", 5);
    const digitResults = await searchBibleRanked("100 sheep", "KJV", 5);

    expect(wordResults.length).toBeGreaterThan(0);
    expect(digitResults.length).toBeGreaterThan(0);
    expect(digitResults[0].book).toBe(wordResults[0].book);
    expect(digitResults[0].chapter).toBe(wordResults[0].chapter);
    expect(digitResults[0].verse).toBe(wordResults[0].verse);
  });

  it("finds verses with keyword typos like 'folow me'", async () => {
    const results = await searchBibleRanked("folow me", "KJV", 5);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.text.toLowerCase().includes("follow me"))).toBe(true);
  });
});

describe("plural -ies words match their singular", () => {
  it.each([
    ["mercy that we are not consumed", "Lamentations", 3, 22],
    ["the mercy of the lord that we are not consumed", "Lamentations", 3, 22],
  ])("finds the verse when the query uses the singular: %s", async (query, book, chapter, verse) => {
    expect((await searchBibleRanked(String(query), "KJV", 5))[0]).toMatchObject({ book, chapter, verse });
  });

  it("still finds a verse when the query uses the plural", async () => {
    const top = (await searchBibleRanked("his mercies that we are not consumed", "KJV", 5))
      .map((r) => `${r.book} ${r.chapter}:${r.verse}`);
    expect(top[0]).toBe("Lamentations 3:22");
  });

  it("keeps other -ies words working", async () => {
    const top = (await searchBibleRanked("cities of refuge", "KJV", 5))
      .map((r) => `${r.book} ${r.chapter}:${r.verse}`);
    expect(top).toContain("Numbers 35:11");
  });
});

describe("infers the words people swap in", () => {
  it.each([
    // The KJV word is on the right; the query never uses it.
    ["the greatest of these is love", "1 Corinthians", 13, 13],      // charity
    ["whosoever believeth in him should have eternal life", "John", 3, 16], // everlasting
    ["receive ye the holy spirit", "John", 20, 22],                   // Holy Ghost
    ["blessed is the man that findeth wisdom", "Proverbs", 3, 13],    // happy
    ["the manifestation of the children of god", "Romans", 8, 19],    // sons
    ["resist satan and he will flee from you", "James", 4, 7],        // devil
  ])("reaches the verse through a synonym: %s", async (query, book, chapter, verse) => {
    expect((await searchBibleRanked(String(query), "KJV", 5))[0]).toMatchObject({ book, chapter, verse });
  });

  it("brings the verse back even when the query swaps both the name and the number", async () => {
    const top = (await searchBibleRanked("mercy of god that we are not consumed", "KJV", 5))
      .map((r) => `${r.book} ${r.chapter}:${r.verse}`);
    expect(top).toContain("Lamentations 3:22");
  });

  it("still puts the verse that uses the actual word first", async () => {
    // "charity" is the word on the page, so the synonym must not outrank it.
    expect((await searchBibleRanked("charity suffereth long and is kind", "KJV", 5))[0])
      .toMatchObject({ book: "1 Corinthians", chapter: 13, verse: 4 });
    expect((await searchBibleRanked("charity never faileth", "KJV", 5))[0])
      .toMatchObject({ book: "1 Corinthians", chapter: 13, verse: 8 });
  });
});

describe("gets the verse even when the typing is rough", () => {
  it.each([
    ["the lordd is my shepard", "Psalms", 23, 1],
    ["trut in the lord with all thine hart", "Proverbs", 3, 5],
    ["god so loevd the wrld", "John", 3, 16],
    ["in the begining god creatd the heaven", "Genesis", 1, 1],
    ["i can do all thigns thru chirst", "Philippians", 4, 13],
    ["casting all yur cae upon him", "1 Peter", 5, 7],
    ["all have sined and come shrot of the glory", "Romans", 3, 23],
    ["the joy of the lrd is your strenght", "Nehemiah", 8, 10],
    ["enter into his gates with thanksgivng", "Psalms", 100, 4],
  ])("finds the verse through the typos: %s", async (query, book, chapter, verse) => {
    expect((await searchBibleRanked(String(query), "KJV", 5))[0]).toMatchObject({ book, chapter, verse });
  });

  it("keeps the first letter when the word is long", async () => {
    // "shepard" is two edits from both "shepherd" and "heard"; only one of them
    // starts the way the person typed.
    const top = (await searchBibleRanked("shepard", "KJV", 5)).map((r) => r.text.toLowerCase());
    expect(top.some((text) => text.includes("shepherd"))).toBe(true);
    expect(top.every((text) => !text.includes("heard") || text.includes("shepherd"))).toBe(true);
  });

  it("lets the surrounding words settle an ambiguous slip", async () => {
    // "trut" is one letter from "truth" (commoner) and "trust" (wanted here).
    expect((await searchBibleRanked("trut in the lord with all thine heart", "KJV", 5))[0])
      .toMatchObject({ book: "Proverbs", chapter: 3, verse: 5 });
    // ... and the commoner reading still wins where the verse actually supports it.
    const top = (await searchBibleRanked("thy word is trut", "KJV", 5)).map((r) => r.text.toLowerCase());
    expect(top.some((text) => text.includes("truth"))).toBe(true);
  });
});
