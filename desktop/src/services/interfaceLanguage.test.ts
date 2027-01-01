import { beforeEach, describe, expect, it, vi } from "vitest";

const changeLanguage = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("../i18n", () => ({ default: { changeLanguage } }));
const shared = vi.hoisted(() => new Map<string, unknown>());
vi.mock("./localDockSettings", () => ({
  readNativeDockSetting: (key: string) => shared.get(key),
  writeNativeDockSetting: vi.fn(async (key: string, value: unknown) => void shared.set(key, value)),
}));
vi.mock("./dockBridge", () => ({ dockBridge: { sendLanguageChanged: vi.fn() } }));

import { applyInterfaceLanguagePreference, applyProfileLanguage, getStoredInterfaceLanguage, restoreSavedInterfaceLanguage } from "./interfaceLanguage";

describe("church profile language", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it("is used when nothing was chosen on this computer", async () => {
    await applyProfileLanguage("French");
    expect(getStoredInterfaceLanguage()).toBe("fr");
  });

  it("never replaces the language chosen in the app", async () => {
    await applyInterfaceLanguagePreference("yo");
    await applyProfileLanguage("English");
    await applyProfileLanguage("English");
    expect(getStoredInterfaceLanguage()).toBe("yo");
  });

  it("applies when it is later changed on the profile", async () => {
    await applyInterfaceLanguagePreference("yo");
    await applyProfileLanguage("English");
    await applyProfileLanguage("Spanish");
    expect(getStoredInterfaceLanguage()).toBe("es");
  });
});

describe("saved language on start", () => {
  beforeEach(() => {
    shared.clear();
    changeLanguage.mockClear();
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it("comes back in the app when only the shared settings still have it", async () => {
    shared.set("mce_interface_language", "fr");
    await restoreSavedInterfaceLanguage("app");
    expect(getStoredInterfaceLanguage()).toBe("fr");
    expect(changeLanguage).toHaveBeenCalledWith("fr");
  });

  it("is shared with the Dock when it is chosen in the app", async () => {
    await applyInterfaceLanguagePreference("yo");
    changeLanguage.mockClear();
    await restoreSavedInterfaceLanguage("dock");
    expect(changeLanguage).toHaveBeenCalledWith("yo");
  });

  it("understands the language names older Docks saved", async () => {
    shared.set("mce_interface_language", "Ghanaian");
    await restoreSavedInterfaceLanguage("dock");
    expect(changeLanguage).toHaveBeenCalledWith("ak");
  });
});
