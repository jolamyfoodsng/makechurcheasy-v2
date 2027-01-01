import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import DockSceneRoutingControl from "./DockSceneRoutingControl";
import type { DockSceneRoute } from "../dockSceneRouting";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => undefined },
  useTranslation: () => ({
    t: (key: string, defaultValue?: string | Record<string, unknown>, options?: Record<string, unknown>) => {
      let str = typeof defaultValue === "string" ? defaultValue : key;
      const opts = (typeof defaultValue === "object" ? defaultValue : options) || {};
      for (const [k, v] of Object.entries(opts)) {
        str = str.replace(new RegExp(`{{${k}}}`, "g"), String(v));
      }
      return str;
    },
  }),
}));

describe("DockSceneRoutingControl", () => {
  it("renders basic unrouted button when scene routing is disabled", () => {
    const route: DockSceneRoute = {
      enabled: false,
      sceneName: "",
      targets: [],
      syncPresentation: true,
    };

    const html = renderToStaticMarkup(
      <DockSceneRoutingControl
        module="bible"
        route={route}
        onRouteChange={vi.fn()}
      />
    );

    expect(html).toContain("dock-btm-toolbar__icon-btn");
    expect(html).not.toContain("dock-btm-toolbar__icon-btn--active");
    expect(html).not.toContain("dock-scene-route-send-btn--routed");
    expect(html.toLowerCase()).not.toContain("sanctuary");
  });

  it("renders active badge with target scene name when scene routing is enabled", () => {
    const route: DockSceneRoute = {
      enabled: true,
      sceneName: "BRB SCENE",
      targets: [{ sceneName: "BRB SCENE", mode: "inherit" }],
      syncPresentation: true,
    };

    const html = renderToStaticMarkup(
      <DockSceneRoutingControl
        module="bible"
        route={route}
        onRouteChange={vi.fn()}
      />
    );

    expect(html).toContain("dock-btm-toolbar__icon-btn--active");
    expect(html).toContain("dock-scene-route-send-btn--routed");
    expect(html).toContain("dock-scene-route-send-btn__route-badge");
    expect(html).toContain("BRB SCENE");
    expect(html.toLowerCase()).not.toContain("sanctuary");
  });

  it("renders multi-target scene count badge when multiple targets are routed", () => {
    const route: DockSceneRoute = {
      enabled: true,
      sceneName: "LIVESTREAM",
      targets: [
        { sceneName: "LIVESTREAM", mode: "inherit" },
        { sceneName: "BRB SCENE", mode: "inherit" },
      ],
      syncPresentation: true,
    };

    const html = renderToStaticMarkup(
      <DockSceneRoutingControl
        module="worship"
        route={route}
        onRouteChange={vi.fn()}
      />
    );

    expect(html).toContain("dock-scene-route-send-btn--routed");
    expect(html).toContain("dock-scene-route-send-btn__route-badge");
    expect(html).toContain("2 outputs");
    expect(html.toLowerCase()).not.toContain("sanctuary");
  });

  it("says where the content is on screen, with a count only when there is more than one place", () => {
    const route: DockSceneRoute = { enabled: true, sceneName: "A", targets: [{ sceneName: "A", mode: "inherit" }], syncPresentation: true };
    const draw = (onScreenIn: string[]) => renderToStaticMarkup(
      <DockSceneRoutingControl module="bible" route={route} onRouteChange={vi.fn()} onScreenIn={onScreenIn} />,
    );
    expect(draw(["MCE Presentation", "A"])).toContain('title="On screen: MCE Presentation, A"');
    expect(draw(["MCE Presentation", "A"])).toContain('on-screen-count">2<');
    expect(draw(["A"])).not.toContain("on-screen-count");
    expect(draw(["A"])).not.toContain("route-badge");
  });

  it("names the menu row by what it does and says where content goes now", () => {
    const draw = (route: DockSceneRoute) => renderToStaticMarkup(
      <DockSceneRoutingControl module="bible" route={route} onRouteChange={vi.fn()} title="Choose where this shows" showLabel />,
    );
    const off: DockSceneRoute = { enabled: false, sceneName: "", targets: [], syncPresentation: true };
    expect(draw(off)).toContain("Choose where this shows");
    expect(draw(off)).toContain("<small>Now: MCE Presentation</small>");
    expect(draw({ ...off, enabled: true, targets: [{ sceneName: "Livestream", mode: "inherit" }] }))
      .toContain("<small>Now: Livestream, MCE Presentation</small>");
  });
});
