import { describe, expect, it } from "vitest";
import { searchBibleRanked } from "./bibleData";

const SENTENCE = "somebody lift up your hands and give him praise because he has been good to us and to our families this week";

describe("a long quote search leaves room for new speech", () => {
  it("lets other work run while it is searching", async () => {
    await searchBibleRanked("warm up the word lists", "KJV", 5);
    let turns = 0;
    let searching = true;
    const other = (async () => {
      while (searching) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        turns += 1;
      }
    })();
    const results = await searchBibleRanked(SENTENCE, "KJV", 5, undefined, 0.1);
    searching = false;
    await other;
    expect(results.length).toBeGreaterThan(0);
    expect(turns).toBeGreaterThan(2);
  });

  it("stops when cancelled, and does not remember the empty answer", async () => {
    const sentence = `${SENTENCE} and we thank the lord for his mercy`;
    const controller = new AbortController();
    const cancelled = searchBibleRanked(sentence, "KJV", 5, undefined, 0.1, controller.signal);
    controller.abort();
    expect(await cancelled).toEqual([]);
    expect((await searchBibleRanked(sentence, "KJV", 5, undefined, 0.1)).length).toBeGreaterThan(0);
  });
});
