import { describe, expect, it } from "vitest";
import { fieldBlocks, liveSources, type CustomField } from "./screenFields";
import type { ScreenItem } from "./screenModel";

const field = (name: string, extra: Partial<CustomField> = {}): CustomField =>
  ({ id: name, name, type: "short", sample: "", helper: "", required: false, ...extra });
const names = (list: string[]) => list.map((name) => field(name));

describe("fieldBlocks", () => {
  it("puts repeating numbered fields in one table and keeps the others", () => {
    const blocks = fieldBlocks(names(["Heading", "Day 1", "Time 1", "Event 1", "Day 2", "Time 2", "Event 2", "Footer"]));
    expect(blocks.map((block) => block.kind)).toEqual(["field", "table", "field"]);
    expect(blocks[1]).toMatchObject({ columns: ["Day", "Time", "Event"], rows: [[{ name: "Day 1" }, { name: "Time 1" }, { name: "Event 1" }], [{ name: "Day 2" }, {}, {}]] });
  });

  it("leaves fields alone when the numbers do not make full rows", () => {
    for (const list of [["Point 1", "Point 2"], ["Day 1", "Time 1", "Day 2"], ["Day 1", "Time 1"], ["Speaker Name"]]) {
      expect(fieldBlocks(names(list)).map((block) => block.kind)).toEqual(list.map(() => "field"));
    }
  });

  it("keeps long fields and fields with a note out of a table", () => {
    const list = [field("Name 1"), field("Text 1", { type: "long" }), field("Name 2"), field("Text 2", { type: "long" })];
    expect(fieldBlocks(list)).toHaveLength(4);
  });
});

describe("liveSources", () => {
  it("lists each tab that fills the screen once, without the church's own fields", () => {
    const items = ["worship-section", "custom:speaker", "worship-lyrics", "bible-text"].map((name) => ({ kind: "field", field: name })) as ScreenItem[];
    expect(liveSources(items)).toEqual(["worship", "bible"]);
    expect(liveSources([{ kind: "text" }] as ScreenItem[])).toEqual([]);
  });
});
