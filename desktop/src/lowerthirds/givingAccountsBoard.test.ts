import { describe, expect, it } from "vitest";
import { BUNDLED_GRAPHIC_PACKAGES } from "./bundledGraphicPackages";

const board = BUNDLED_GRAPHIC_PACKAGES.find((p) => p.id === "giving-accounts-board")!;

describe("Giving Accounts Board", () => {
  it("centres a single account with no divider", () => {
    const css = String(board.css);
    expect(css).toContain(".gb-e:only-of-type{grid-column:1/-1;align-self:center}");
    expect(css).toContain(".gb-e:only-of-type~.gb-div{display:none}");
  });

  it("keeps the divider after every account so the sibling rule can reach it", () => {
    const html = String(board.html);
    const grid = html.slice(html.indexOf('<div class="gb-grid">'), html.indexOf("{{#footer}}"));
    expect(grid.indexOf('<i class="gb-div"></i>')).toBeGreaterThan(grid.indexOf("{{/bank6}}"));
    // Entries are the only <div> children of the grid; the divider is an <i>.
    expect(grid.match(/<div class="gb-e">/g)).toHaveLength(6);
  });

  it("keeps long bank names inside their own column", () => {
    const css = String(board.css);
    expect(css).toContain("grid-template-columns:minmax(0,1fr) minmax(0,1fr)");
    expect(css).not.toContain("white-space:nowrap");
  });

  it("lines the account numbers up when one name needs more lines than its neighbour", () => {
    expect(String(board.css)).toMatch(/\.gb-grid\{[^}]*align-items:end/);
  });

  it("has an optional purpose for every account, empty so saved boards don't change", () => {
    for (let i = 1; i <= 6; i++) {
      expect(board.fields.find((f) => f.key === `purpose${i}`)?.default).toBe("");
      // The runtime has no nested {{#key}} blocks, so an unused purpose is hidden with CSS.
      expect(board.html).toContain(`<span class="gb-for">{{purpose${i}|br}}</span>`);
    }
    expect(board.html).not.toContain("{{#purpose");
    expect(board.css).toContain(".gb-for:empty{display:none}");
  });
});
