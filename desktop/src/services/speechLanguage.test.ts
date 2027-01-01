import { beforeEach, describe, expect, it, vi } from "vitest";

const store: { value: Record<string, unknown> } = { value: {} };
vi.mock("../multiview/mvStore", () => ({
  getSettings: () => store.value,
  updateSettings: (patch: Record<string, unknown>) => { store.value = { ...store.value, ...patch }; },
}));
const admin: { language?: string } = {};
vi.mock("./desktopConfig", () => ({ getAdminControls: () => ({ speech: admin }) }));
const { getAdminSpeechLanguage, getSpeechLanguage, setSpeechLanguage, speechLanguageCodes, speechModelFor } = await import("./speechLanguage");

describe("speech language", () => {
  beforeEach(() => { store.value = {}; admin.language = "church"; });

  it("is English until a church chooses otherwise", () => {
    expect(getSpeechLanguage()).toBe("en");
    store.value = { speechLanguage: "xx" };
    expect(getSpeechLanguage()).toBe("en");
    setSpeechLanguage("auto");
    expect(getSpeechLanguage()).toBe("auto");
  });

  it("follows the admin when the language is set for everyone", () => {
    setSpeechLanguage("en");
    expect(getAdminSpeechLanguage()).toBeNull();
    admin.language = "auto";
    expect(getAdminSpeechLanguage()).toBe("auto");
    expect(getSpeechLanguage()).toBe("auto");
    setSpeechLanguage("auto");
    admin.language = "en";
    expect(getSpeechLanguage()).toBe("en");
    admin.language = undefined;
    expect(getSpeechLanguage()).toBe("auto");
  });

  it("names only the languages being listened for", () => {
    expect(speechLanguageCodes("en")).toEqual(["en"]);
    expect(speechLanguageCodes("auto")).toEqual(["en", "fr"]);
  });

  it("keeps the admin's model for English and uses the multilingual one for French", () => {
    expect(speechModelFor("en", "universal-streaming-english")).toBe("universal-streaming-english");
    expect(speechModelFor("en", "universal-3-6-pro")).toBe("universal-3-6-pro");
    expect(speechModelFor("auto", "universal-streaming-english")).toBe("universal-streaming-multilingual");
    expect(speechModelFor("auto", "universal-3-6-pro")).toBe("universal-3-6-pro");
  });
});
