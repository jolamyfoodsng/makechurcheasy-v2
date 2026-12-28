import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import DockVmixFreeCard from "./DockVmixFreeCard";
import { DOCK_TOUR_WAIT_ATTRIBUTE } from "./DockOnboardingTour";
import dockPage from "../DockPage.tsx?raw";
import onboarding from "../../pages/OnboardingPage.tsx?raw";

describe("vMix on the Free plan", () => {
  const html = renderToStaticMarkup(<DockVmixFreeCard />);

  it("shows vMix steps, never OBS ones", () => {
    expect(html).toContain("Web Browser");
    expect(html).toContain("to turn on Overlay");
    expect(html).not.toMatch(/OBS|Browser Source/);
  });

  it("offers no paid vMix control", () => {
    expect(html).not.toContain("Set up vMix");
    expect(html).toContain("Upgrade");
  });

  it("makes the Dock's tour wait while the steps are open", () => {
    expect(html).toContain(DOCK_TOUR_WAIT_ATTRIBUTE);
  });

  it("replaces the OBS link bar and the OBS pop-ups in the Dock", () => {
    expect(dockPage).toContain("{freeVmix && !hidePresentationLinkCard && <DockVmixFreeCard />}");
    expect(dockPage).toContain("!presentationLinkMode || freeVmix) return;");
    expect(dockPage).toContain("{askProgramBackground && !presentationLinkMode && (");
  });

  it("first-time setup lands on the vMix steps", () => {
    expect(onboarding).toContain('navigate("/setup?software=vmix", { replace: true })');
  });
});
