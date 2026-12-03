import { describe, expect, it } from "vitest";
import { mergeLiveBibleTheme } from "./dockScheduleTheme";
import type { DockBibleResolvedOutputTheme } from "./dockBibleThemeResolution";

const saved = {
  overlayMode: "fullscreen",
  theme: {},
  themeId: "saved-theme",
  themeSettings: { fontSize: 40 },
  liveOverrides: { a: 1 },
} as unknown as DockBibleResolvedOutputTheme;

describe("mergeLiveBibleTheme", () => {
  it("keeps the saved theme when the Bible tab has not published one", () => {
    expect(mergeLiveBibleTheme(saved, undefined)).toBe(saved);
  });
  it("uses the theme the Bible tab is showing now", () => {
    const out = mergeLiveBibleTheme(saved, { themeId: "live-theme", themeSettings: { fontSize: 60 }, liveOverrides: null });
    expect(out.themeId).toBe("live-theme");
    expect(out.themeSettings).toEqual({ fontSize: 60 });
    expect(out.liveOverrides).toBeNull();
  });
  it("keeps the saved overrides when the live theme does not set any", () => {
    const out = mergeLiveBibleTheme(saved, { themeId: "live-theme", themeSettings: { fontSize: 60 } });
    expect(out.liveOverrides).toEqual({ a: 1 });
  });
});
