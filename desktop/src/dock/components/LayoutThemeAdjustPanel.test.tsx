import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import "../../i18n";
import { BUILTIN_THEMES } from "../../bible/themes/builtinThemes";
import { writeNativeDockSetting } from "../../services/localDockSettings";
import type { ThemeLayout } from "../../themes/layout/types";
import LayoutThemeAdjustPanel, { readOpenAdjustSections } from "./LayoutThemeAdjustPanel";

const KEY = "dtb-layout-adjust-open-sections";

function layoutFor(format: ThemeLayout["format"]): ThemeLayout {
  for (const theme of BUILTIN_THEMES) {
    for (const settings of [theme.settings, theme.variants?.fullscreen?.settings, theme.variants?.lowerThird?.settings]) {
      const layout = (settings as { layout?: ThemeLayout } | undefined)?.layout;
      if (layout?.format === format) return layout;
    }
  }
  throw new Error(`No built-in ${format} layer theme`);
}

const render = (format: ThemeLayout["format"]) => renderToStaticMarkup(
  <LayoutThemeAdjustPanel themeName="Test" layout={layoutFor(format)} quickSettings={{} as never} onQuickSettingsChange={() => {}} scope="bible" />,
);

describe("Quick Edits Size sections", () => {
  beforeEach(() => { void writeNativeDockSetting(KEY, undefined); });

  it("opens the verse settings and keeps the rest closed with their values showing", () => {
    const html = render("lower-third");
    expect(html.match(/aria-expanded="true"/g)).toHaveLength(1);
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Text size"');
    expect(html).not.toContain('aria-label="Reference size"');
    expect(html).toContain("As designed");
  });

  it("only offers Position on lower thirds", () => {
    expect(render("fullscreen").match(/aria-expanded=/g)).toHaveLength(2);
  });

  it("remembers which sections were left open and ignores damaged values", () => {
    void writeNativeDockSetting(KEY, { text: false, reference: true, position: "yes" });
    expect(readOpenAdjustSections()).toEqual({ text: false, reference: true, position: false });
    expect(render("lower-third")).toContain('aria-label="Reference size"');
  });
});
