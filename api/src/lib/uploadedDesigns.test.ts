import { describe, expect, it, vi } from "vitest";

vi.mock("./mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("./db", () => ({ COLLECTIONS: {}, ensureIndexes: async () => undefined }));
const { MAX_DESIGN_BYTES, readDesignPackage } = await import("./uploadedDesigns");

const page = { kind: "multiview", plan: "basic", name: "Youth Night", html: "<!DOCTYPE html><html><body></body></html>" };
const camera = { label: "Main", x: 100, y: 100, width: 800, height: 600 };

describe("readDesignPackage", () => {
  it("names the design after its name and tidies field keys", () => {
    const design = readDesignPackage({ ...page, fields: [{ key: "Speaker Name", sample: "John" }] });
    expect(design.id).toBe("youth-night");
    expect(design.fields).toEqual([{ key: "speaker-name", label: "speaker-name", sample: "John" }]);
  });

  it("keeps cameras on the screen", () => {
    const [cut] = readDesignPackage({ ...page, cameras: [{ ...camera, x: -50, width: 400 }] }).cameras;
    expect([cut.x, cut.width]).toEqual([0, 350]);
    expect(() => readDesignPackage({ ...page, cameras: [{ ...camera, x: 1915 }] })).toThrow("off the screen");
  });

  it("gives a countdown no cameras", () => {
    expect(readDesignPackage({ ...page, kind: "countdown", cameras: [camera] }).cameras).toEqual([]);
  });

  it("needs a plan for Multi-View, and leaves it out of a countdown", () => {
    expect(readDesignPackage({ ...page, plan: "growth" }).plan).toBe("growth");
    expect(() => readDesignPackage({ ...page, plan: "free" })).toThrow("Basic or Growth");
    expect(readDesignPackage({ ...page, kind: "countdown" })).not.toHaveProperty("plan");
  });

  it("refuses what cannot work", () => {
    expect(() => readDesignPackage({ ...page, html: "<div>part</div>" })).toThrow("complete HTML page");
    expect(() => readDesignPackage({ ...page, name: "" })).toThrow("needs a name");
    expect(() => readDesignPackage({ ...page, kind: "other" })).toThrow("Multi-View or Countdown");
    expect(() => readDesignPackage({ ...page, fields: [{ key: "a" }, { key: "A" }] })).toThrow("same key");
    expect(() => readDesignPackage({ ...page, html: `<html>${"x".repeat(MAX_DESIGN_BYTES)}</html>` })).toThrow("The limit is 6 MB");
  });
});
