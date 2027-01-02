import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BUNDLED_GRAPHIC_PACKAGES } from "./bundledGraphicPackages";
import { graphicCategoryOf } from "./graphicCategory";
import { packageToTheme } from "./graphicPackages";

describe("Paper Cut, Clean Giving and bubble-letter Welcome graphics", () => {
  const find = (id: string) => BUNDLED_GRAPHIC_PACKAGES.filter((p) => p.id === id);

  it.each([
    ["paper-cut-giving", "giving"],
    ["paper-cut-declaration", "announcements"],
    ["paper-cut-giving-bar", "giving"],
    ["clean-giving-bar", "giving"],
    ["first-time-here", "welcome"],
    ["welcome-to-church", "welcome"],
  ])("%s is in the library once, under %s", (id, category) => {
    expect(find(id)).toHaveLength(1);
    expect(graphicCategoryOf(packageToTheme(find(id)[0]))).toBe(category);
  });

  it.each(["paper-cut-giving", "paper-cut-declaration", "paper-cut-giving-bar", "clean-giving-bar", "first-time-here", "welcome-to-church"])("every colour in %s can be changed", (id) => {
    const pkg = find(id)[0];
    const css = String(pkg.css);
    // Only neutral black shadows and dots may be fixed.
    expect(css.match(/#[0-9a-f]{3,6}\b/gi)?.filter((c) => c !== "#000") ?? []).toEqual([]);
    const colours = pkg.fields.filter((f) => f.type === "color").map((f) => f.key);
    for (const key of colours) expect(css).toContain(`var(--${key})`);
    for (const [, key] of css.matchAll(/var\(--([a-z]+)/g)) expect(colours).toContain(key);
  });

  it.each(["paper-cut-giving", "paper-cut-giving-bar", "clean-giving-bar"])("%s ships a dummy account, never a real one", (id) => {
    const field = (key: string) => find(id)[0].fields.find((f) => f.key === key)?.default;
    expect(field("number")).toBe("0123456789");
    expect(field("bank")).toBe("YOUR BANK NAME");
    expect(field("account")).toMatch(/^YOUR CHURCH/);
  });

  it.each(["paper-cut-giving", "paper-cut-declaration", "paper-cut-giving-bar", "clean-giving-bar", "first-time-here", "welcome-to-church"])("text in %s has a limit and shrinks to fit", (id) => {
    const pkg = find(id)[0];
    const theme = packageToTheme(pkg);
    for (const field of pkg.fields.filter((f) => f.type === "text")) {
      expect(field.maxLength).toBeGreaterThan(0);
      expect(theme.variables.find((v) => v.key === field.key)?.maxLength).toBe(field.maxLength);
      // The element that shows the field carries the space it must stay inside.
      expect(pkg.html).toMatch(new RegExp(`data-pkg-maxw="\\d+"[^>]*>\\{\\{(image:logo\\|)?${field.key}[|}]`));
    }
    // See-through digits filled by a background can go missing while the text is resized.
    expect(pkg.css).not.toContain("background-clip");
  });

  it.each(["first-time-here", "welcome-to-church"])("%s has its own intro and outro, and its font is bundled", (id) => {
    const pkg = find(id)[0];
    const { in: intro, out: outro } = pkg.animation as { in: unknown[]; out: unknown[] };
    expect(intro.length).toBeGreaterThan(4);
    expect(outro.length).toBeGreaterThan(4);
    expect(pkg.css).toContain("'MCE Bubble'");
    const publicDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../public");
    expect(readFileSync(resolve(publicDir, "kinetic/mce-graphic-packages.js"), "utf8")).toContain("/fonts/church/mce-bubble-400.woff2");
    expect(existsSync(resolve(publicDir, "fonts/church/mce-bubble-400.woff2"))).toBe(true);
  });
});
