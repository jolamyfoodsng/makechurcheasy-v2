import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import "../i18n";
import DashboardHeader from "./DashboardHeader";

const render = (workspace: "obs" | "vmix" | "studio" | null, obsConnected: boolean) =>
  renderToStaticMarkup(
    <DashboardHeader
      greeting="Good morning"
      userName="Ada"
      workspace={workspace}
      obsConnected={obsConnected}
      onChooseWorkspace={() => {}}
      onNavigate={() => {}}
      onOpenTutorials={() => {}}
    />,
  );

describe("DashboardHeader connection status", () => {
  it("shows Connected beside OBS and says it to screen readers", () => {
    const html = render("obs", true);
    expect(html).toContain("dash-head__status--on");
    expect(html).toContain('aria-label="How you send to your screens, OBS, Connected"');
    expect(html).not.toContain("Not connected");
  });

  it("shows Not connected beside OBS and keeps the setup button", () => {
    const html = render("obs", false);
    expect(html).toContain('aria-label="How you send to your screens, OBS, Not connected"');
    expect(html).not.toContain("dash-head__status--on");
    expect(html).toContain("OBS setup");
  });

  it("shows no OBS status for vMix, Studio Mode or no choice", () => {
    for (const workspace of ["vmix", "studio", null] as const) {
      expect(render(workspace, false)).not.toContain("dash-head__status");
    }
  });
});
