import { describe, expect, it } from "vitest";
import { shortReference } from "./shortReference";

describe("shortReference", () => {
  it("shortens long book names and keeps the chapter and verse", () => {
    expect(shortReference("1 Samuel 2:2")).toBe("1 Sam 2:2");
    expect(shortReference("Nehemiah 2:16")).toBe("Neh 2:16");
    expect(shortReference("Song of Solomon 2:1-3")).toBe("Song 2:1-3");
    expect(shortReference("Deuteronomy 28:44")).toBe("Deut 28:44");
  });

  it("leaves short names and unknown names alone", () => {
    expect(shortReference("John 3:1")).toBe("John 3:1");
    expect(shortReference("Jean 3:16")).toBe("Jean 3:16");
  });
});
