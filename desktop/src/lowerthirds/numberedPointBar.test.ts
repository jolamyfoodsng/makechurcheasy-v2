import { describe, expect, it } from "vitest";
import { BUNDLED_GRAPHIC_PACKAGES } from "./bundledGraphicPackages";
import { packageToTheme } from "./graphicPackages";

describe("Numbered Point Bar", () => {
  const pkg = BUNDLED_GRAPHIC_PACKAGES.find((p) => p.id === "numbered-point-bar")!;

  it("ships with the app as a service graphic with a number and a multi-line point", () => {
    expect(pkg).toBeTruthy();
    expect(pkg.category).toBe("service");
    const num = pkg.fields.find((f) => f.key === "num");
    const text = pkg.fields.find((f) => f.key === "text");
    expect(num?.default).toBe("1");
    expect(text?.multiline).toBe(true);
  });

  it("only draws the badge when there is a number, and breaks lines in the point", () => {
    expect(pkg.html).toContain("{{#num}}");
    expect(pkg.html).toContain("{{text|br}}");
  });

  it("has a unique id and turns into a Dock theme", () => {
    expect(BUNDLED_GRAPHIC_PACKAGES.filter((p) => p.id === pkg.id)).toHaveLength(1);
    expect(packageToTheme(pkg).name).toBe("Numbered Point Bar");
  });
});
