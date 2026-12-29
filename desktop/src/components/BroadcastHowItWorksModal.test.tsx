import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import "../i18n";
import BroadcastHowItWorksModal from "./BroadcastHowItWorksModal";
import { getMultistreamPlanAllocation } from "../services/broadcastSettingsService";

describe("BroadcastHowItWorksModal", () => {
  it("does not render when open is false", () => {
    const allocation = getMultistreamPlanAllocation("free");
    const html = renderToStaticMarkup(
      <BroadcastHowItWorksModal
        open={false}
        onClose={() => {}}
        allocation={allocation}
      />
    );
    expect(html).toBe("");
  });

  it("renders guide, steps, and clean plan continuation text when open", () => {
    const allocation = getMultistreamPlanAllocation("free");
    const html = renderToStaticMarkup(
      <BroadcastHowItWorksModal
        open={true}
        onClose={() => {}}
        allocation={allocation}
        onOpenUpgrade={() => {}}
      />
    );

    // Title & subtitle & clean continuation text
    expect(html).toContain("How Multi-Stream works");
    expect(html).toContain("Set up once, then switch without copying stream keys.");
    expect(html).toContain("Free Plan");

    // Steps matching mockup
    expect(html).toContain("Create profiles");
    expect(html).toContain("Pastor’s Wife Account");
    expect(html).toContain("Add channels");
    expect(html).toContain("Choose a profile");
    expect(html).toContain("Send to OBS");
    expect(html).toContain("Go live");

    // Centered Got it button, no Change Plan button
    expect(html).toContain("Got it");
    expect(html).not.toContain("Change Plan");
  });

  it("strictly enforces zero occurrences of the forbidden word and displays Growth plan continuation text", () => {
    const allocation = getMultistreamPlanAllocation("growth");
    const html = renderToStaticMarkup(
      <BroadcastHowItWorksModal
        open={true}
        onClose={() => {}}
        allocation={allocation}
        onOpenUpgrade={() => {}}
      />
    );
    expect(html).toContain("Your Growth Plan includes 20 hours of multi-streaming a month.");
    expect(html.toLowerCase()).not.toContain("sanctuary");
  });

  it("tells ambassadors and Unlimited churches their real monthly hours", () => {
    for (const plan of ["unlimited", "ambassador"]) {
      const html = renderToStaticMarkup(
        <BroadcastHowItWorksModal open onClose={() => {}} allocation={getMultistreamPlanAllocation(plan)} />
      );
      expect(html).toContain("40 hours of multi-streaming a month");
      expect(html).not.toContain("unlimited streaming");
    }
  });
});
