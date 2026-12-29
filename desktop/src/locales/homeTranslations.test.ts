import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const strings = (code: string): Record<string, string> => ({
  ...JSON.parse(read(`./dock-${code}.json`)),
  ...JSON.parse(read(`./app-${code}.json`)),
});

/** Everything on the dashboard home page, plus the sidebar. */
const FILES = [
  "pages/ProductionHomePage",
  "components/DashboardHeader",
  "components/ConnectSoftwareCard",
  "components/DashboardSidebar",
  "components/DashboardFeatureDeck",
  "components/DeckAiUsage",
  "components/LiveHelpBanner",
  "components/LiveStatusBar",
  "components/AppStatusStrip",
  "components/TrialPlanBanner",
  "components/BroadcastHowItWorksModal",
];
const LANGUAGES = ["fr", "es", "pt", "yo", "ig", "ha", "ak"];

const english = strings("en-US");
const used = new Set(
  FILES.flatMap((file) => [...read(`../${file}.tsx`).matchAll(/["'`]((?:home|sidebar|dashboard)\.[\w.]+)["'`]/g)].map((m) => m[1])),
);
// Keys built from an id (home.help.topic.setup, home.how.liveTitle) and plural forms are listed in English.
const keys = [...new Set([
  ...[...used].flatMap((key) => (english[`${key}_other`] ? [`${key}_one`, `${key}_other`] : [key])),
  ...Object.keys(english).filter((key) => key.startsWith("home.")),
])];
const placeholders = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();

describe("home page and sidebar translations", () => {
  it("has English for every label", () => {
    expect(keys.filter((key) => !english[key])).toEqual([]);
  });

  it.each(LANGUAGES)("%s has every label, with the same placeholders", (code) => {
    const translated = strings(code);
    expect(keys.filter((key) => !translated[key])).toEqual([]);
    expect(keys.filter((key) => placeholders(translated[key]).join() !== placeholders(english[key]).join())).toEqual([]);
  });
});
