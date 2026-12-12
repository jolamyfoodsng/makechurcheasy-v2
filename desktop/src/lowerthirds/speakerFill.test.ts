import { describe, expect, it } from "vitest";
import { speakerValuesFor } from "./speakerFill";

const vars = [
  { key: "name", label: "Speaker name", defaultValue: "Pastor Daniel" },
  { key: "title", label: "Title", defaultValue: "Guest Speaker" },
  { key: "ministry", label: "Ministry", defaultValue: "Church" },
  { key: "verse", label: "Verse", defaultValue: "John 3:16" },
];

describe("speakerValuesFor", () => {
  it("fills name, role with church, and church; leaves other boxes out", () => {
    const patch = speakerValuesFor(vars, { name: "Pastor Henry Odewale" }, "Saviours Assembly", "Lead Pastor");
    expect(patch).toEqual({
      name: "Pastor Henry Odewale",
      title: "Lead Pastor, Saviours Assembly",
      ministry: "Saviours Assembly",
    });
  });

  it("splits the name into first and last boxes", () => {
    const patch = speakerValuesFor(
      [{ key: "firstName", label: "First name" }, { key: "lastName", label: "Last name" }],
      { name: "Henry Adeola Odewale" },
      "",
      "",
    );
    expect(patch).toEqual({ firstName: "Henry Adeola", lastName: "Odewale" });
  });
});
