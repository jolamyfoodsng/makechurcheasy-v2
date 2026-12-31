import { beforeEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { createDefaultCountdown, createLayoutCountdown } from "./countdownDefaults";
import { COUNTDOWN_BUNDLE_FILE, CountdownDesignLockedError, countdownFromJson, exportCountdownBundle, importCountdownFile } from "./countdownBundle";
import { isCountdownLocked } from "./timeLocks";
import type { CountdownConfig } from "./types";

const bundle = vi.hoisted(() => ({ saveBytes: vi.fn(), restoreMediaFiles: vi.fn() }));
vi.mock("../dock/dockSessionBundle", async (original) => ({ ...(await original<object>()), ...bundle }));

const wrap = (countdown: unknown) => ({ kind: "makechurcheazy-countdown", version: 1, exportedAt: "x", countdown });
const jsonFile = (value: unknown) => new File([JSON.stringify(value)], "a.countdown.json");
const open = () => false;

function crossover(): CountdownConfig {
  const cd = createLayoutCountdown("minimal-black", "old-id");
  cd.title = "Crossover";
  cd.layout!.layers[0].style.src = "http://127.0.0.1:1111/uploads/countdowns/a b.png".replace(" ", "%20");
  return cd;
}

beforeEach(() => {
  bundle.saveBytes.mockReset().mockResolvedValue({ status: "saved", path: "/x" });
  bundle.restoreMediaFiles.mockReset().mockResolvedValue({ renamed: new Map(), written: 1, skippedSame: 0, uploadsDir: "/up/uploads", failed: 0 });
});

describe("countdown bundle", () => {
  it("round-trips a layer design with its picture", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1, 2, 3]))));
    const source = crossover();
    const out = await exportCountdownBundle({ ...source, userId: "me" } as CountdownConfig);
    vi.unstubAllGlobals();
    expect(out.missingMedia).toEqual([]);
    const [name, blob] = bundle.saveBytes.mock.calls[0] as [string, Blob];
    expect(name).toBe("crossover.countdown.zip");
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(zip.file("media/countdowns/a b.png")).toBeTruthy();
    expect(await zip.file(COUNTDOWN_BUNDLE_FILE)!.async("string")).not.toContain("userId");

    bundle.restoreMediaFiles.mockResolvedValue({ renamed: new Map([["countdowns/a b.png", "countdowns/a b-imported-1.png"]]), written: 1, skippedSame: 0, uploadsDir: "/up/uploads", failed: 0 });
    const { countdown } = await importCountdownFile(new File([await blob.arrayBuffer()], name), open);
    expect(countdown.id).not.toBe("old-id");
    expect(countdown.layout!.layers[0].style.src).toMatch(/\/uploads\/countdowns\/a%20b-imported-1\.png$/);
    expect(countdown.layout!.layers.slice(1)).toEqual(source.layout!.layers.slice(1));
    expect(countdown.timer).toEqual(source.timer);
  });

  it("imports a classic countdown and never switches scenes by itself", async () => {
    const cd = createDefaultCountdown("circular", "c");
    cd.obs = { sceneName: "Mine", autoAction: "switch-scene", autoActionScene: "Main", autoSwitchEnabled: true, autoSwitchScene: "Main" };
    const { countdown } = await importCountdownFile(jsonFile(wrap(cd)), open);
    expect(countdown.obs).toEqual({ sceneName: "", autoAction: "none", autoActionScene: "" });
  });

  it("keeps the upload id in step with a renamed background file", async () => {
    const cd = createDefaultCountdown("circular", "c");
    Object.assign(cd.background, { type: "image", assetId: "abc", imageUrl: "http://127.0.0.1:1/uploads/countdowns/abc.png" });
    const zip = new JSZip();
    zip.file(COUNTDOWN_BUNDLE_FILE, JSON.stringify(wrap(cd)));
    bundle.restoreMediaFiles.mockResolvedValue({ renamed: new Map([["countdowns/abc.png", "countdowns/abc-imported-1.png"]]), written: 1, skippedSame: 0, uploadsDir: "/up/uploads", failed: 0 });
    const { countdown } = await importCountdownFile(new File([await zip.generateAsync({ type: "uint8array" })], "a.zip"), open);
    expect(countdown.background.assetId).toBe("abc-imported-1");
  });

  it("applies the plan's design limit before copying any picture", async () => {
    const zip = new JSZip();
    zip.file(COUNTDOWN_BUNDLE_FILE, JSON.stringify(wrap(crossover())));
    const file = new File([await zip.generateAsync({ type: "uint8array" })], "a.zip");
    await expect(importCountdownFile(file, (cd) => isCountdownLocked(cd, 0))).rejects.toBeInstanceOf(CountdownDesignLockedError);
    expect(bundle.restoreMediaFiles).not.toHaveBeenCalled();
    await expect(importCountdownFile(file, (cd) => isCountdownLocked(cd, 8))).resolves.toBeTruthy();
  });

  it("refuses a layer design with no known ready-made design, which could never lock", () => {
    expect(() => countdownFromJson(wrap({ ...crossover(), presetId: undefined }))).toThrow(/design this version/);
    expect(() => countdownFromJson(wrap({ ...crossover(), presetId: "red-blocks" }))).toThrow(/design this version/);
  });

  it("refuses files that are not countdowns, and points themes to the Themes page", async () => {
    await expect(importCountdownFile(new File(["nope"], "a.json"), open)).rejects.toThrow(/not a MakeChurchEazy countdown/);
    await expect(importCountdownFile(jsonFile({ hello: 1 }), open)).rejects.toThrow(/not a MakeChurchEazy countdown/);
    expect(() => countdownFromJson(wrap({ ...crossover(), layout: { kind: "countdown", layers: [{}] } }))).toThrow(/not a MakeChurchEazy/);
    const theme = new JSZip();
    theme.file("theme.json", "{}");
    await expect(importCountdownFile(new File([await theme.generateAsync({ type: "uint8array" })], "t.zip"), open)).rejects.toThrow(/Themes page/);
  });

  it("falls back to a usable length", () => {
    const cd = crossover();
    cd.timer.durationSeconds = -5;
    expect(countdownFromJson(wrap(cd)).timer.durationSeconds).toBeGreaterThan(0);
  });
});
