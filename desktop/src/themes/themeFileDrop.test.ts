import { beforeEach, describe, expect, it, vi } from "vitest";
import { fileNameFromPath, pickThemeFile, themeFileFromPath } from "./themeFileDrop";

const readFile = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/plugin-fs", () => ({ readFile }));

const pick = (...names: string[]) => pickThemeFile(names, (name) => name);

describe("picking the theme file", () => {
  it("takes a .zip or .json, whatever the case", () => {
    expect(pick("crossover.theme.zip")).toEqual({ status: "ok", item: "crossover.theme.zip" });
    expect(pick("Old.THEME.JSON")).toEqual({ status: "ok", item: "Old.THEME.JSON" });
  });

  it("ignores other files dropped with the theme", () => {
    expect(pick("preview.png", "a.zip")).toEqual({ status: "ok", item: "a.zip" });
  });

  it("rejects files that are not themes", () => {
    expect(pick("photo.png").status).toBe("not-a-theme");
    expect(pick("notes.zip.txt").status).toBe("not-a-theme");
    expect(pick().status).toBe("not-a-theme");
  });

  it("asks for one theme at a time", () => {
    expect(pick("a.zip", "b.json").status).toBe("too-many");
  });
});

describe("themes dropped as paths", () => {
  beforeEach(() => { readFile.mockReset(); });

  it("reads Mac and Windows file names", () => {
    expect(fileNameFromPath("/Users/me/My Themes/a.zip")).toBe("a.zip");
    expect(fileNameFromPath("C:\\Users\\me\\b.json")).toBe("b.json");
  });

  it("turns the path into a file with its name and bytes", async () => {
    readFile.mockResolvedValue(new Uint8Array([0x50, 0x4b, 3, 4]));
    const file = await themeFileFromPath("C:\\Downloads\\a.theme.zip");
    expect(readFile).toHaveBeenCalledWith("C:\\Downloads\\a.theme.zip");
    expect(file.name).toBe("a.theme.zip");
    expect([...new Uint8Array(await file.arrayBuffer())]).toEqual([0x50, 0x4b, 3, 4]);
  });

  it("passes on a file that can't be read", async () => {
    readFile.mockRejectedValue(new Error("no access"));
    await expect(themeFileFromPath("/a.zip")).rejects.toThrow("no access");
  });
});
