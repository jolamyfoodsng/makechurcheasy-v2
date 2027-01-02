import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../i18n";
import WatchTutorialButton from "./WatchTutorialButton";
import DashboardHeader from "./DashboardHeader";

const links = vi.hoisted(() => ({ current: {} as Record<string, string> }));
vi.mock("../services/tutorialButtons", () => ({ useTutorialLink: (page: string) => links.current[page] }));
afterEach(() => { links.current = {}; });

const dashboard = () => renderToStaticMarkup(
  <DashboardHeader greeting="Hello" userName="Ada" workspace={null} obsConnected={false} onChooseWorkspace={() => {}} onNavigate={() => {}} onOpenTutorials={() => {}} />,
);

describe("WatchTutorialButton", () => {
  it("draws nothing for a page that is off or has no link", () => {
    links.current = { songs: "https://youtu.be/a" };
    expect(renderToStaticMarkup(<WatchTutorialButton page="studio" />)).toBe("");
  });

  it("shows the button for a page with a link", () => {
    links.current = { studio: "https://youtu.be/a" };
    const html = renderToStaticMarkup(<WatchTutorialButton page="studio" size="tight" />);
    expect(html).toContain("Watch tutorial");
    expect(html).toContain("watch-tutorial--tight");
  });

  it("takes the place of the dashboard's Tutorials button only when the dashboard has a link", () => {
    expect(dashboard()).toContain("dash-head__tutorials");
    links.current = { dashboard: "https://youtu.be/a" };
    expect(dashboard()).toContain("watch-tutorial");
    expect(dashboard()).not.toContain("dash-head__tutorials");
  });
});
