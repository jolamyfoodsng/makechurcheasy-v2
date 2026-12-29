import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import BroadcastGraphicsDrawer from "./BroadcastGraphicsDrawer";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

// The Studio redraws on every verse click. With the drawer open, that rebuilt over a hundred graphics.
describe("the graphics drawer stays out of verse clicks", () => {
  it("only redraws when its own props change", () => {
    expect((BroadcastGraphicsDrawer as unknown as { $$typeof: symbol }).$$typeof).toBe(Symbol.for("react.memo"));
  });

  it("is given props that stay the same between clicks", () => {
    const use = read("../../pages/StudioPage.tsx").match(/<BroadcastGraphicsDrawer[^\n]*\/>/)?.[0] ?? "";
    expect(use).toContain("onProject={projectGraphic}");
    expect(use).toContain("onClose={closeGraphic}");
    expect(use).not.toContain("=>");
    expect(use).not.toContain("={{");
  });

  it("loads thumbnails only near the screen", () => {
    expect(read("./BroadcastGraphicsDrawer.tsx")).toMatch(/className="st-bg__thumb"[\s\S]{0,200}<LazyPreviewFrame/);
  });
});
