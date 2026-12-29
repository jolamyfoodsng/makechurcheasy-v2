import { describe, expect, it } from "vitest";
import { buildThemePreviewHtml, stillPreviewHtml, type BroadcastTheme } from "./broadcastPreviewHtml";
import { KINETIC_LOWER_THIRD_THEMES } from "./kineticThemes";

const theme = KINETIC_LOWER_THIRD_THEMES[0] as unknown as BroadcastTheme;
const script = (html: string) => html.slice(html.lastIndexOf("<script>") + 8, html.lastIndexOf("</script>"));

describe("graphic previews", () => {
  it("holds still in thumbnails and in the editor, and plays elsewhere", () => {
    expect(script(buildThemePreviewHtml(theme, { hover: true, crop: true }))).toContain(".then(still)");
    expect(script(buildThemePreviewHtml(theme, { startHeld: true }))).toContain(".then(still)");
    expect(script(buildThemePreviewHtml(theme, { loop: true }))).toContain(".then(play)");
  });

  it("writes a script that parses, and ignores a position that is not one", () => {
    const code = script(buildThemePreviewHtml(theme, { startHeld: true, position: '";alert(1)//' }));
    expect(() => new Function(code)).not.toThrow();
    expect(code).not.toContain("alert(1)");
  });

  it("marks a ticker page as still", () => {
    expect(stillPreviewHtml("<html><head></head><body></body></html>")).toMatch(/<html[^>]*mce-still/);
  });
});
