import { describe, expect, it } from "vitest";
import { CLOCK_TEMPLATES, isSvgClockTheme, renderClockScene } from "./clockFaces";
import timeOverlaySource from "../../public/time-overlay.html?raw";

const now = new Date(2026, 0, 4, 10, 9, 30);

describe("clock templates", () => {
  it("draws every template in full screen and lower third", () => {
    for (const template of CLOCK_TEMPLATES) {
      for (const mode of ["fullscreen", "lower-third"] as const) {
        const svg = renderClockScene({ theme: template.id, mode, now, label: "Service time", showDate: true });
        expect(svg.startsWith("<svg")).toBe(true);
        expect(svg).toContain('viewBox="0 0 1920 1080"');
        expect(svg).toContain("SERVICE TIME");
      }
    }
  });

  it("points the hands at the time", () => {
    const svg = renderClockScene({ theme: "minimal-ring", mode: "fullscreen", now });
    // 10:09:30 → hour 304.75°, minute 57°, second 180°
    expect(svg).toContain("rotate(304.75)");
    expect(svg).toContain("rotate(57.00)");
    expect(svg).toContain("rotate(180.00)");
  });

  it("leaves the second hand out when seconds are off", () => {
    const withSeconds = renderClockScene({ theme: "classic-wall", mode: "fullscreen", now });
    const without = renderClockScene({ theme: "classic-wall", mode: "fullscreen", now, showSeconds: false });
    expect(withSeconds).toContain("rotate(180.00)");
    expect(without).not.toContain("rotate(180.00)");
  });

  it("escapes the label and ignores unsafe colours", () => {
    const svg = renderClockScene({ theme: "bold-digital", mode: "lower-third", now, label: "<script>", color: "red;}" });
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;SCRIPT&gt;");
    expect(svg).toContain('fill="#ffffff"');
  });

  it("puts a backdrop behind full screen only when the background is solid", () => {
    expect(renderClockScene({ theme: "sunburst", mode: "fullscreen", now, transparent: false })).toContain('<rect width="1920" height="1080"');
    expect(renderClockScene({ theme: "sunburst", mode: "fullscreen", now, transparent: true })).not.toContain('<rect width="1920" height="1080"');
  });

  it("lets a custom background colour override the theme default, and keeps the default when it's missing", () => {
    const fullDefault = renderClockScene({ theme: "sunburst", mode: "fullscreen", now, transparent: false });
    expect(fullDefault).toContain('fill="#0c0c0e"');
    const fullCustom = renderClockScene({ theme: "sunburst", mode: "fullscreen", now, transparent: false, backgroundColor: "#ff00aa" });
    expect(fullCustom).toContain('fill="#ff00aa"');
    expect(fullCustom).not.toContain('fill="#0c0c0e"');

    const cardDefault = renderClockScene({ theme: "sunburst", mode: "lower-third", now, transparent: false });
    expect(cardDefault).toContain('fill="#0e0e10"');
    const cardCustom = renderClockScene({ theme: "sunburst", mode: "lower-third", now, transparent: false, backgroundColor: "#112233" });
    expect(cardCustom).toContain('fill="#112233"');
    expect(cardCustom).not.toContain('fill="#0e0e10"');

    // An unsafe value falls back to the theme default rather than being injected.
    const unsafe = renderClockScene({ theme: "sunburst", mode: "fullscreen", now, transparent: false, backgroundColor: "red;}<script>" });
    expect(unsafe).toContain('fill="#0c0c0e"');
  });

  it("tells drawn templates apart from the original styles", () => {
    expect(isSvgClockTheme("station")).toBe(true);
    expect(isSvgClockTheme("digital-modern")).toBe(false);
    expect(isSvgClockTheme("nope")).toBe(false);
  });

  it("is drawn by the OBS time overlay through the theme renderer bundle", () => {
    expect(timeOverlaySource).toContain('<script src="/theme-renderer.js"></script>');
    expect(timeOverlaySource).toContain("faces.isSvgClockTheme(theme)");
    expect(timeOverlaySource).toContain("faces.renderClockScene(");
  });
});
