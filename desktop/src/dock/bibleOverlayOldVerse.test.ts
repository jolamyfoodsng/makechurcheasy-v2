import { describe, expect, it, vi } from "vitest";
import overlaySource from "../../public/mce-bible-overlay.html?raw";

const start = overlaySource.indexOf("const STARTUP_PACKET_MAX_AGE_MS");
const end = overlaySource.indexOf("function readFromCssVar()", start);
const load = (draw: (packet: unknown) => void) => new Function(
  "processOverlayUpdate",
  `${overlaySource.slice(start, end)}; return { processStartupPacket, processUrlPacket };`,
)(draw) as { processStartupPacket: (p: unknown) => boolean; processUrlPacket: (raw: string) => boolean };

const MINUTE = 60_000;

describe("scripture page opened by OBS with saved content", () => {
  it("never draws an old verse, which is what OBS keeps after a restart", () => {
    const draw = vi.fn();
    const page = load(draw);
    const old = { slide: { text: "old" }, timestamp: Date.now() - 3 * MINUTE };
    expect(page.processStartupPacket(old)).toBe(false);
    expect(page.processUrlPacket(encodeURIComponent(JSON.stringify(old)))).toBe(false);
    expect(draw).not.toHaveBeenCalled();
  });

  it("draws the verse the page was just opened with", () => {
    const draw = vi.fn();
    const page = load(draw);
    const fresh = { slide: { text: "new" }, timestamp: Date.now() - 2_000 };
    expect(page.processStartupPacket(fresh)).toBe(true);
    expect(page.processUrlPacket(encodeURIComponent(JSON.stringify(fresh)))).toBe(true);
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it("keeps a theme of any age, because it has no verse in it", () => {
    const draw = vi.fn();
    expect(load(draw).processStartupPacket({ theme: {}, timestamp: Date.now() - 60 * MINUTE })).toBe(true);
    expect(draw).toHaveBeenCalledOnce();
  });

  it("decodes an ignored URL only once, so an idle page costs nothing", () => {
    const page = load(vi.fn());
    const raw = encodeURIComponent(JSON.stringify({ slide: {}, timestamp: 1 }));
    page.processUrlPacket(raw);
    const parse = vi.spyOn(JSON, "parse");
    page.processUrlPacket(raw);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
  });
});
