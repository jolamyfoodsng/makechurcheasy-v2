import { describe, expect, it } from "vitest";
import { capToPlanRoom, fileMatchesKind, formatFileSize, planLimitReason, splitFilesByKind } from "./mediaUpload";

describe("fileMatchesKind", () => {
  it("goes by the file's type when it has one", () => {
    expect(fileMatchesKind({ name: "a.bin", type: "image/png" }, "image")).toBe(true);
    expect(fileMatchesKind({ name: "a.png", type: "video/mp4" }, "image")).toBe(false);
    expect(fileMatchesKind({ name: "clip", type: "video/quicktime" }, "video")).toBe(true);
  });

  it("falls back to the extension", () => {
    expect(fileMatchesKind({ name: "Photo.JPG", type: "" }, "image")).toBe(true);
    expect(fileMatchesKind({ name: "loop.mov" }, "video")).toBe(true);
    expect(fileMatchesKind({ name: "notes.doc" }, "image")).toBe(false);
  });
});

describe("splitFilesByKind", () => {
  it("keeps pictures for a picture background and sets the rest aside", () => {
    const files = [
      { name: "a.png", type: "image/png" },
      { name: "b.mp4", type: "video/mp4" },
      { name: "c.webp", type: "" },
    ];
    const { accepted, rejected } = splitFilesByKind(files, "image");
    expect(accepted.map((f) => f.name)).toEqual(["a.png", "c.webp"]);
    expect(rejected.map((f) => f.name)).toEqual(["b.mp4"]);
  });
});

describe("formatFileSize", () => {
  it("uses short, familiar units", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(90 * 1024)).toBe("90 KB");
    expect(formatFileSize(7.5 * 1024 * 1024)).toBe("7.5 MB");
    expect(formatFileSize(undefined)).toBe("");
  });
});

describe("capToPlanRoom", () => {
  it("adds only as many as the plan has room for", () => {
    expect(capToPlanRoom(["a", "b", "c"], 2)).toEqual({ allowed: ["a", "b"], overLimit: ["c"] });
    expect(capToPlanRoom(["a"], 0)).toEqual({ allowed: [], overLimit: ["a"] });
  });

  it("lets everything through on an unlimited plan", () => {
    expect(capToPlanRoom(["a", "b"], Infinity)).toEqual({ allowed: ["a", "b"], overLimit: [] });
  });

  it("says which limit was reached", () => {
    expect(planLimitReason("video")).toBe("Your plan's video limit is reached");
  });
});
