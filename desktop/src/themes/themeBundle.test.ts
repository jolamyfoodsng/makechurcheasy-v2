import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { DEFAULT_THEME_SETTINGS, type BibleTheme } from "../bible/types";
import { importThemeFile, themeFromJson, THEME_BUNDLE_FILE } from "./themeBundle";

const theme: BibleTheme = {
  id: "preset-x",
  name: "Split Chapter",
  source: "builtin",
  templateType: "fullscreen",
  settings: { ...DEFAULT_THEME_SETTINGS },
  createdAt: "2020-01-01T00:00:00.000Z",
  updatedAt: "2020-01-01T00:00:00.000Z",
};
const envelope = { kind: "makechurcheazy-theme", version: 1, exportedAt: "x", theme };

async function zipFile(files: Record<string, string>): Promise<File> {
  const zip = new JSZip();
  for (const [name, body] of Object.entries(files)) zip.file(name, body);
  return new File([await zip.generateAsync({ type: "uint8array" })], "t.theme.zip");
}

describe("theme bundle import", () => {
  it("reads both the envelope and a bare theme", () => {
    expect(themeFromJson(envelope).name).toBe("Split Chapter");
    expect(themeFromJson(theme).name).toBe("Split Chapter");
  });

  it("rejects things that are not themes", () => {
    expect(() => themeFromJson({ hello: 1 })).toThrow(/not a MakeChurchEazy theme/);
  });

  it("imports a plain .json as a new custom theme", async () => {
    const result = await importThemeFile(new File([JSON.stringify(envelope)], "a.theme.json"));
    expect(result.theme.id).not.toBe("preset-x");
    expect(result.theme.source).toBe("custom");
    expect(result.theme.name).toBe("Split Chapter");
  });

  it("imports a zip", async () => {
    const result = await importThemeFile(await zipFile({ [THEME_BUNDLE_FILE]: JSON.stringify(envelope) }));
    expect(result.theme.source).toBe("custom");
    expect(result.theme.id).not.toBe("preset-x");
  });

  it("rejects a zip without theme.json and invalid JSON", async () => {
    await expect(importThemeFile(await zipFile({ "other.txt": "x" }))).rejects.toThrow(/theme.json is missing/);
    await expect(importThemeFile(new File(["nope"], "a.json"))).rejects.toThrow(/not a MakeChurchEazy theme/);
  });
});
