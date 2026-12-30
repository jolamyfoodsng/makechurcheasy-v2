import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import DockMotionControls, { isStyleSelect } from "./DockMotionControls";
import editorSource from "./DockLowerThirdEditor.tsx?raw";
import { BUNDLED_GRAPHIC_PACKAGES } from "../../lowerthirds/bundledGraphicPackages";
import { KINETIC_LOWER_THIRD_THEMES } from "../../lowerthirds/kineticThemes";
import { packageToTheme } from "../../lowerthirds/graphicPackages";

const themes = [...BUNDLED_GRAPHIC_PACKAGES.map((p) => packageToTheme(p)), ...KINETIC_LOWER_THIRD_THEMES];
const prayer = themes.find((t) => ["align", "size", "tabt"].every((k) => t.variables.some((v) => v.key === k)))!;
const noop = () => undefined;

describe("Style & timing in the Dock lower-third editor", () => {
  it("starts folded, so only its title shows", () => {
    const html = renderToStaticMarkup(
      <DockMotionControls
        theme={prayer}
        speakers={[]}
        selectedSpeakerIdx={null}
        onSelectSpeaker={noop}
        values={{}}
        onValueChange={noop}
        position="bottom-left"
        onPositionChange={noop}
        styleScope="all"
        onStyleScopeChange={noop}
      />,
    );
    expect(html).toContain("Style &amp; timing");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("<select");
    expect(html).not.toContain('type="range"');
  });

  it("folds alignment and text size away, and leaves dropdowns that choose content outside", () => {
    const styleKeys = prayer.variables.filter(isStyleSelect).map((v) => v.key);
    expect(styleKeys).toEqual(["align", "size"]);
    const selects = themes.flatMap((t) => t.variables).filter((v) => v.type === "select");
    const outside = new Set(selects.filter((v) => !isStyleSelect(v)).map((v) => v.key.replace(/\d+$/, "")));
    expect([...outside].sort()).toEqual(["brand", "clockPeriod", "count", "i", "icon", "net", "s", "timerMode"]);
  });

  it("still counts a Show / Hide icon dropdown as look", () => {
    const toggles = themes.flatMap((t) => t.variables).filter((v) => v.key === "icon" && v.options?.some((o) => /^(show|hide)$/i.test(o.label)));
    expect(toggles.length).toBeGreaterThan(0);
    expect(toggles.every(isStyleSelect)).toBe(true);
  });

  it("shows every dropdown once: in the section or in the form, never both", () => {
    expect(editorSource).toContain("!(kineticTheme && isStyleSelect(v))");
  });

  it("keeps Reset all in the action bar, outside the folding section", () => {
    const bar = editorSource.indexOf('className="dock-lt-editor-layout__bar"');
    expect(editorSource.indexOf('"Reset all")}\n')).toBeGreaterThan(bar);
  });
});
