import { describe, expect, it } from "vitest";
import { MAX_FIELD_VERSIONS, describeFieldVersion, recordFieldVersion } from "./fieldVersionHistory";

describe("recordFieldVersion", () => {
  it("puts the newest version first", () => {
    const list = recordFieldVersion(recordFieldVersion([], "one", 1), "two", 2);
    expect(list.map((v) => v.text)).toEqual(["two", "one"]);
  });
  it("ignores blank text and a repeat of the newest version", () => {
    const list = recordFieldVersion([], "one", 1);
    expect(recordFieldVersion(list, "   ", 2)).toEqual(list);
    expect(recordFieldVersion(list, "one", 3)).toEqual(list);
  });
  it("moves an older copy to the top instead of listing it twice", () => {
    let list = recordFieldVersion([], "one", 1);
    list = recordFieldVersion(list, "two", 2);
    list = recordFieldVersion(list, "one", 3);
    expect(list.map((v) => v.text)).toEqual(["one", "two"]);
  });
  it("keeps only the newest versions", () => {
    let list: ReturnType<typeof recordFieldVersion> = [];
    for (let i = 0; i < MAX_FIELD_VERSIONS + 5; i++) list = recordFieldVersion(list, `v${i}`, i);
    expect(list).toHaveLength(MAX_FIELD_VERSIONS);
    expect(list[0].text).toBe(`v${MAX_FIELD_VERSIONS + 4}`);
  });
});

describe("describeFieldVersion", () => {
  it("shows the age and a short one-line preview", () => {
    const text = describeFieldVersion({ text: "1. FASTING IS\nA DEMONSTRATION OF SPIRITUAL HUNGER.", at: 0 }, 5 * 60 * 1000);
    expect(text).toBe("5 min ago · 1. FASTING IS A DEMONSTRATION OF SPI…");
  });
});
