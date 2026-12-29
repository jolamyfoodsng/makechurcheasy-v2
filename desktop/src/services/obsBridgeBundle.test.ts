// @vitest-environment node
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import buildScript from "../../scripts/build-obs-bridge.cjs?raw";

const { verifyObsBridge } = createRequire(import.meta.url)("../../scripts/verify-obs-bridge.cjs") as {
  verifyObsBridge: (platform: string, resourcesDir?: string) => string;
};

/**
 * Regression: the Windows installer held the OBS dock plugin in "win32" while the app looked in
 * "windows", so one-click OBS setup said the dock was "not included in this app build".
 */
describe("the OBS dock plugin is bundled where the app looks for it", () => {
  let resources: string;
  beforeEach(() => { resources = mkdtempSync(path.join(tmpdir(), "mce-bridge-")); });
  afterEach(() => { rmSync(resources, { recursive: true, force: true }); });

  const stage = (folder: string, ...file: string[]) => {
    const target = path.join(resources, "obs-mce-bridge", folder, ...file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, "plugin");
  };
  const DLL = ["mce-obs-bridge", "bin", "64bit", "mce-obs-bridge.dll"];

  it("finds the plugin in the folders the build script uses", () => {
    expect(buildScript).toContain("path.join(outputRoot, platform)");
    expect(buildScript).toContain('return "win32"');
    stage("win32", ...DLL);
    stage("darwin", "mce-obs-bridge.plugin", "Contents", "MacOS", "mce-obs-bridge");
    expect(verifyObsBridge("win32", resources)).toContain("win32");
    expect(verifyObsBridge("darwin", resources)).toContain("darwin");
  });

  it("fails when the plugin is missing or in another folder", () => {
    expect(() => verifyObsBridge("win32", resources)).toThrow("it is not there");
    stage("windows", ...DLL);
    expect(() => verifyObsBridge("win32", resources)).toThrow("it is not there");
  });
});
