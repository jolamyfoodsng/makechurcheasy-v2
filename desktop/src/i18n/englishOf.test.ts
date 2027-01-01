import { afterEach, describe, expect, it } from "vitest";
import i18n from "../i18n";
import { englishOf } from "./englishOf";
import { knownText } from "./knownText";

afterEach(async () => {
  await i18n.changeLanguage("en-US");
});

describe("englishOf", () => {
  it("finds the English wording of a translated message", async () => {
    await i18n.changeLanguage("fr");
    const message = i18n.t("ui.obsIsNotConnected");
    expect(message).not.toBe("OBS is not connected.");
    expect(englishOf(message)).toMatch(/obs is not connected/i);
  });

  it("finds it for a message with values in it", async () => {
    await i18n.changeLanguage("fr");
    const message = i18n.t("ui.couldNotSaveThePassages", { message: "disk full" });
    expect(englishOf(message)).toMatch(/^Could not save the passages/);
  });

  it("leaves messages from elsewhere alone", async () => {
    await i18n.changeLanguage("fr");
    expect(englishOf("ECONNREFUSED 127.0.0.1")).toBe("ECONNREFUSED 127.0.0.1");
  });
});

describe("knownText", () => {
  it("translates shared texts and keeps what an admin wrote", async () => {
    await i18n.changeLanguage("fr");
    expect(knownText("Help videos")).toBe(i18n.t("ui.helpVideos"));
    expect(knownText("Call Brother James")).toBe("Call Brother James");
  });
});
