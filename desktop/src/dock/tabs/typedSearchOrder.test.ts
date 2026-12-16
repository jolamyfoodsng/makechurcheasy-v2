import { describe, expect, it } from "vitest";
import { orderTypedSearchMatches } from "./typedSearchOrder";

const v = (book: string, chapter: number, verse: number, text: string) => ({ book, chapter, verse, text });
const refs = (list: Array<{ book: string; chapter: number; verse: number }>) =>
  list.map((m) => `${m.book} ${m.chapter}:${m.verse}`);

describe("orderTypedSearchMatches", () => {
  const exodus = v("Exodus", 16, 24, "And they laid it up till the morning, as Moses bade: and it did not stink");
  const samuel = v("1 Samuel", 26, 12, "So David took the spear and the cruse of water from Saul's bolster; and they gat them away");
  const judges = v("Judges", 6, 40, "And God did so that night: for it was dry upon the fleece only, and there was dew on all the ground.");
  const luke = v("Luke", 5, 5, "And Simon answering said unto him, Master, we have toiled all the night, and have taken nothing: nevertheless at thy word I will let down the net.");
  const john = v("John", 21, 3, "They went forth, and entered into a ship immediately; and that night they caught nothing.");

  it("puts verses with most of the typed words above weak meaning guesses", () => {
    const out = orderTypedSearchMatches("toiled all night and caught nothing", [luke, john], [exodus, samuel, judges]);
    expect(refs(out).slice(0, 2)).toEqual(["Luke 5:5", "John 21:3"]);
    expect(refs(out)).toHaveLength(5);
  });

  it("matches word forms: scatter finds scattered", () => {
    const matt = v("Matthew", 26, 31, "I will smite the shepherd, and the sheep of the flock shall be scattered abroad.");
    const jer = v("Jeremiah", 23, 1, "Woe be unto the pastors that destroy and scatter the sheep of my pasture!");
    const out = orderTypedSearchMatches("strike the shepherd sheep scatter", [matt], [jer]);
    expect(refs(out)).toEqual(["Matthew 26:31", "Jeremiah 23:1"]);
  });

  it("lets a near-complete word match beat a confident meaning guess", () => {
    const matt = v("Matthew", 26, 31, "I will smite the shepherd, and the sheep of the flock shall be scattered abroad.");
    const jer = v("Jeremiah", 23, 1, "Woe be unto the pastors that destroy and scatter the sheep of my pasture!");
    const out = orderTypedSearchMatches("strike the shepherd sheep scatter", [matt], [jer], true);
    expect(refs(out)[0]).toBe("Matthew 26:31");
  });

  it("keeps the meaning matches first when the meaning search is sure", () => {
    const phil = v("Philippians", 4, 13, "I can do all things through Christ which strengtheneth me.");
    const other = v("Proverbs", 1, 1, "I can do the strength of me through Christ and Christ");
    const out = orderTypedSearchMatches("I can do everything through Christ who gives me strength", [other], [phil], true);
    expect(refs(out)[0]).toBe("Philippians 4:13");
  });
});
