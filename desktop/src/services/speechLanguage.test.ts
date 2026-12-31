import { beforeEach, describe, expect, it, vi } from "vitest";

const store: { value: Record<string, unknown> } = { value: {} };
vi.mock("../multiview/mvStore", () => ({
  getSettings: () => store.value,
  updateSettings: (patch: Record<string, unknown>) => { store.value = { ...store.value, ...patch }; },
}));
const { getSpeechLanguage, setSpeechLanguage, speechModelFor } = await import("./speechLanguage");

describe("speech language", () => {
  beforeEach(() => { store.value = {}; });

  it("is English until a church chooses otherwise", () => {
    expect(getSpeechLanguage()).toBe("en");
    store.value = { speechLanguage: "xx" };
    expect(getSpeechLanguage()).toBe("en");
    setSpeechLanguage("auto");
    expect(getSpeechLanguage()).toBe("auto");
  });

  it("keeps the admin's model for English and uses the multilingual one for French", () => {
    expect(speechModelFor("en", "universal-streaming-english")).toBe("universal-streaming-english");
    expect(speechModelFor("en", "universal-3-6-pro")).toBe("universal-3-6-pro");
    expect(speechModelFor("auto", "universal-streaming-english")).toBe("universal-streaming-multilingual");
    expect(speechModelFor("auto", "universal-3-6-pro")).toBe("universal-3-6-pro");
  });
});
