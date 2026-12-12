import { describe, expect, it } from "vitest";
import { decideFollow, followWords, sameWord } from "./songFollow";

const song = [
  { label: "Verse 1", text: "I love You Lord for Your mercy never fails me\nAll my days I've been held in Your hands" },
  { label: "Verse 2", text: "I have lived to see Your goodness in the land\nOf the living and Your faithfulness is true" },
  { label: "Chorus", text: "All my life You have been faithful\nAll my life You have been so so good" },
  { label: "Bridge", text: "Cause You are good good good\nYou are good all the time" },
];
const hear = (text: string) => followWords(text);

describe("sameWord", () => {
  it("allows a small slip in longer words only", () => {
    expect(sameWord("mercy", "mercey")).toBe(true);
    expect(sameWord("faithful", "faithfull")).toBe(true);
    expect(sameWord("you", "your")).toBe(false);
    expect(sameWord("good", "gold")).toBe(true);
    expect(sameWord("love", "lord")).toBe(false);
  });
});

describe("decideFollow", () => {
  it("stays when too little was heard", () => {
    expect(decideFollow(song, 0, hear("i love")).move).toBe(false);
  });

  it("stays while the first line of the current slide is sung", () => {
    const d = decideFollow(song, 0, hear("i love you lord for your mercy never fails me"));
    expect(d.move).toBe(false);
  });

  it("shows the next slide once the last line is being sung", () => {
    const d = decideFollow(song, 0, hear("all my days i've been"));
    expect(d).toMatchObject({ idx: 1, move: true, ahead: true });
  });

  it("matches despite spelling slips", () => {
    const d = decideFollow(song, 0, hear("all my dayz ive been helld"));
    expect(d).toMatchObject({ idx: 1, move: true });
  });

  it("jumps to the slide that was sung, not just the next one", () => {
    const d = decideFollow(song, 0, hear("all my life you have been faithful"));
    expect(d).toMatchObject({ idx: 2, move: true });
  });

  it("jumps back when the choir returns to an earlier slide", () => {
    const d = decideFollow(song, 3, hear("i have lived to see your goodness in the land"));
    expect(d).toMatchObject({ idx: 1, move: true });
  });

  it("decides from the heard line alone", () => {
    // The last line of verse 2 is being sung, so the chorus goes up: nothing earlier is mixed in.
    const d = decideFollow(song, 1, hear("of the living and your faithfulness is true"));
    expect(d).toMatchObject({ idx: 2, move: true, ahead: true });
    // The first line of the slide on screen is not a reason to move.
    expect(decideFollow(song, 1, hear("i have lived to see your goodness in the land")).move).toBe(false);
  });

  it("does not move on words that match no lyric line", () => {
    expect(decideFollow(song, 1, hear("hallelujah we praise your name today")).move).toBe(false);
  });

  it("does not guess when two slides share the line", () => {
    const repeated = [song[0], song[2], { label: "Chorus 2", text: song[2].text }, song[3]];
    expect(decideFollow(repeated, 0, hear("all my life you have been faithful")).move).toBe(false);
  });

  it("does not go back to the slide it just left", () => {
    const d = decideFollow(song, 1, hear("all my days i've been held in your hands"), { avoidIdx: 0 });
    expect(d.move).toBe(false);
  });

  it("skips a hidden slide when moving ahead", () => {
    const hidden = [song[0], { label: "Hidden", text: "" }, song[2]];
    const d = decideFollow(hidden, 0, hear("all my days i've been held"));
    expect(d).toMatchObject({ idx: 2, move: true, ahead: true });
  });

  it("handles an empty song and a bad index", () => {
    expect(decideFollow([], 0, hear("a b c d e f")).move).toBe(false);
    expect(decideFollow(song, 9, hear("a b c d e f")).move).toBe(false);
  });

  it("puts a slide up when nothing is on screen and the keywords clearly match", () => {
    const d = decideFollow(song, -1, hear("all my life you have been so so good"));
    expect(d).toMatchObject({ idx: 2, move: true });
  });

  it("matches by keywords when the engine mishears the order", () => {
    const d = decideFollow(song, 0, hear("faithful you have been all my life"));
    expect(d).toMatchObject({ idx: 2, move: true });
  });

  it("waits when a few common words fit two different slides far away", () => {
    const many = [
      { label: "A", text: "Water in the desert" },
      { label: "B", text: "Mountains bow down" },
      { label: "C", text: "Rivers run to You" },
      { label: "D", text: "Hold me close" },
      { label: "E", text: "Even in my weakness you are good\nGood good" },
      { label: "F", text: "Even when broken you are good\nGood good" },
    ];
    expect(decideFollow(many, 0, hear("you are good")).move).toBe(false);
  });

  it("picks the near one of two different slides that share the heard words", () => {
    const near = [
      { label: "A", text: "Water in the desert" },
      { label: "B", text: "Even in my weakness you are good" },
      { label: "C", text: "Even when broken you are good" },
    ];
    expect(decideFollow(near, 0, hear("you are good")).idx).toBe(1);
  });
});
