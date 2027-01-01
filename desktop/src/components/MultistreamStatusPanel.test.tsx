import "../i18n";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MultistreamStatusPanel, type MultistreamStatusPanelProps } from "./MultistreamStatusPanel";
import type { StreamReadiness } from "../services/streamReadiness";

const usage: MultistreamStatusPanelProps["usage"] = {
  totalHours: 20, usedSeconds: 3600, usedHours: 1, remainingSeconds: 68400, remainingHours: 19,
  formattedRemaining: "19h", formattedUsed: "1h", isExhausted: false, percentageUsed: 5,
};
const readiness = (over: Partial<StreamReadiness>): StreamReadiness => ({
  state: "ready", headline: "OBS will stream to 2 channels.", tone: "ready", needsSend: false, rows: {}, ...over,
});
const render = (over: Partial<StreamReadiness>, props: Partial<MultistreamStatusPanelProps> = {}) => renderToStaticMarkup(
  <MultistreamStatusPanel readiness={readiness(over)} deliveryCount={2} allowed usage={usage} onApply={() => undefined} {...props} />,
);

describe("MultistreamStatusPanel", () => {
  it("highlights Send to OBS only while something is unsent", () => {
    const unsent = render({ state: "unsent", tone: "warning", needsSend: true, headline: "These channels are not in OBS yet. Press Send to OBS." });
    expect(unsent).toContain("not in OBS yet");
    expect(unsent).toContain("multistream-send-pulse");
    const ready = render({});
    expect(ready).toContain("Send again");
    expect(ready).not.toContain("multistream-send-pulse");
  });

  it("leaves the hours left to the usage panel", () => {
    expect(render({})).not.toContain("time left");
    expect(render({}, { deliveryCount: 1 })).not.toContain("time left");
  });

  it("offers more hours when they are used up, but not on a plan without multi-streaming", () => {
    const onAddHours = () => undefined;
    expect(render({}, { onAddHours })).not.toContain("Add hours");
    expect(render({}, { onAddHours, usage: { ...usage, isExhausted: true } })).toContain("Add hours");
    expect(render({}, { onAddHours, allowed: false })).not.toContain("Add hours");
    expect(render({})).not.toContain("Add hours");
  });

  it("hides the button while live unless the live stream can be updated", () => {
    expect(render({ state: "live" })).not.toContain("<button");
    expect(render({ state: "live-other", needsSend: true })).toContain("Send to OBS");
  });
});
