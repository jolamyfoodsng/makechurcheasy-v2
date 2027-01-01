import "../i18n";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MultistreamUsagePanel, recentMonths, streamDuration, timeLeft, usageTitle } from "./MultistreamUsagePanel";

const usage = {
  totalHours: 20, usedSeconds: 7200, usedHours: 2, remainingSeconds: 64800, remainingHours: 18,
  formattedRemaining: "18h", formattedUsed: "2h", isExhausted: false, percentageUsed: 10,
};
const render = (props = {}) => renderToStaticMarkup(
  <MultistreamUsagePanel usage={usage} unlimited={false} onAddHours={() => {}} renderPlatformIcon={() => null} {...props} />,
);

describe("MultistreamUsagePanel", () => {
  it("shows the hours used, the share and what is left", () => {
    const html = render();
    for (const text of ["2 of 20 hours used", "10%", "18h left this month", "Usage history", "Add hours"]) expect(html).toContain(text);
  });

  it("says when no hours are left, and hides the limit on an unlimited plan", () => {
    expect(render({ usage: { ...usage, isExhausted: true, percentageUsed: 100 } })).toContain("No hours left");
    const unlimited = render({ unlimited: true });
    expect(unlimited).toContain("2h used this month");
    expect(unlimited).not.toContain("Add hours");
    expect(unlimited).not.toContain("%");
  });

  it("writes part hours, durations and months plainly", () => {
    expect(usageTitle({ ...usage, usedSeconds: 9000 }, false)).toBe("2h 30m of 20 hours used");
    // 2m 45s used: "2m used" and "19h 58m left" must add up to 20 hours.
    expect(timeLeft({ ...usage, usedSeconds: 165, remainingSeconds: 71_835 })).toBe("19h 58m");
    expect(usageTitle({ ...usage, usedSeconds: 0 }, false)).toBe("0 of 20 hours used");
    expect([30, 1200, 3600, 5400].map(streamDuration)).toEqual(["Under 1 min", "20 min", "1 hr", "1 hr 30 min"]);
    expect(recentMonths(new Date("2027-01-31T12:00:00Z"))).toEqual(["2027-01", "2026-12", "2026-11"]);
  });
});
