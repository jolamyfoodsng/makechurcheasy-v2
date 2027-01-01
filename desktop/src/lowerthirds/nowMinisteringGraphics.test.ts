import { describe, expect, it } from "vitest";
import { BUNDLED_GRAPHIC_PACKAGES } from "./bundledGraphicPackages";
import { packageToTheme } from "./graphicPackages";

describe("Now Ministering graphics", () => {
  const ids = ["crossover-now-ministering", "royal-purple-now-ministering"];

  it.each(ids)("%s ships with placeholder name and logo", (id) => {
    const matches = BUNDLED_GRAPHIC_PACKAGES.filter((p) => p.id === id);
    expect(matches).toHaveLength(1);
    const field = (key: string) => matches[0].fields.find((f) => f.key === key);
    expect(field("name")?.default).toBe("YOUR NAME");
    expect(field("logo")?.type).toBe("image");
    expect(field("logo")?.default).toMatch(/^data:image\/webp;base64,/);
    expect(packageToTheme(matches[0]).id).toBe(`lt-pkg-${id}`);
  });

  it("never ships a real person's or church's details", () => {
    expect(JSON.stringify(BUNDLED_GRAPHIC_PACKAGES)).not.toMatch(/odewale|saviours|revayah/i);
  });
});
