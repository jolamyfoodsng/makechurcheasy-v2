import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import DockOnScreenButton from "./DockOnScreenButton";
import type { DockSceneRoute } from "../dockSceneRouting";

const onScreen = vi.hoisted(() => ({ names: ["MCE Presentation"] }));
vi.mock("../useOutputsOnScreen", () => ({ useOutputsOnScreen: () => onScreen.names }));
vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => undefined }, useTranslation: () => ({ t: (_key: string, text: string) => text }) }));

const off: DockSceneRoute = { enabled: false, sceneName: "A", targets: [{ sceneName: "A", mode: "inherit" }], syncPresentation: true };
const draw = (route: DockSceneRoute) => renderToStaticMarkup(
  <DockOnScreenButton module="worship" route={route} onRouteChange={vi.fn()} />,
);

describe("DockOnScreenButton", () => {
  it("stays hidden until the operator turns on another scene or a display, even with content on screen", () => {
    onScreen.names = ["MCE Presentation"];
    expect(draw(off)).toBe("");
    expect(draw({ ...off, enabled: true })).toContain("on-screen");
    expect(draw({ ...off, display: { enabled: true, monitorKey: "tv", monitorName: "TV", mode: "fullscreen" } })).toContain("on-screen");
  });

  it("is hidden while nothing is on screen", () => {
    onScreen.names = [];
    expect(draw({ ...off, enabled: true })).toBe("");
  });
});
