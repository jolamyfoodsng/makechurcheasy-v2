import { describe, expect, it } from "vitest";
import { describeField, isMainTextField } from "./fieldGuide";
import { BUNDLED_GRAPHIC_PACKAGES } from "./bundledGraphicPackages";

describe("fieldGuide", () => {
  const prayer = { key: "text", label: "Prayer text (wraps on its own; press Enter for a new line)" };

  it("names the main text box in a word or two and drops its label", () => {
    expect(describeField(prayer).heading).toBe("Prayer text");
    expect(isMainTextField(prayer)).toBe(true);
  });

  it("keeps the label on every other box", () => {
    expect(isMainTextField({ key: "label", label: "Label" })).toBe(false);
    expect(isMainTextField({ key: "name", label: "Name" })).toBe(false);
  });

  it("never shows the wrapping note on a design that ships in the app", () => {
    const fields = BUNDLED_GRAPHIC_PACKAGES.flatMap((item) => item.fields);
    expect(fields.filter(isMainTextField)).toHaveLength(11);
    expect(fields.every((field) => !describeField(field).heading.includes("wraps on its own"))).toBe(true);
  });
});
