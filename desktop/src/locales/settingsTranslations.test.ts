import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DOCK_FONT_FAMILY_GROUPS } from "../dock/dockFontFamily";
import { APP_APPEARANCE_PALETTES } from "../services/appAppearance";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const strings = (code: string): Record<string, string> => ({
  ...JSON.parse(read(`./dock-${code}.json`)),
  ...JSON.parse(read(`./app-${code}.json`)),
});

/** The Settings page and everything it opens. */
const FILES = [
  "multiview/pages/MVSettings.tsx",
  "multiview/components/VmixSettingsPanel.tsx",
  "components/BroadcastSettingsPanel.tsx",
  "components/CloudSyncSettingsCard.tsx",
  "components/CloudSyncRestoreModal.tsx",
  "components/AccountSummaryCards.tsx",
  "worship/EasyWorshipOneClickImportModal.tsx",
  "worship/easyWorshipBackgroundImporter.ts",
  "worship/easyWorshipAssetImport.ts",
];
const PREFIXES = "mvSettings|broadcastSettings|vmixSettings|easyWorshipImport|cloudSync";
const LANGUAGES = ["fr", "es", "pt", "yo", "ig", "ha", "ak"];

const english = strings("en-US");
const settingsPage = read("../multiview/pages/MVSettings.tsx");
const categories = settingsPage.slice(
  settingsPage.indexOf("SETTINGS_CATEGORIES: "),
  settingsPage.indexOf("];", settingsPage.indexOf("SETTINGS_CATEGORIES: ")),
);
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const used = FILES.flatMap((file) =>
  [...read(`../${file}`).matchAll(new RegExp(`["'\`]((?:${PREFIXES})\\.[\\w.-]+[\\w-])["'\`]`, "g"))].map((m) => m[1]));
// Keys built from an id or a name.
const built = [
  ...[...categories.matchAll(/\bid: "(\w+)"/g)].map((m) => `mvSettings.nav.tab.${m[1]}`),
  ...[...categories.matchAll(/\bgroup: "([^"]+)"/g)].map((m) => `mvSettings.nav.group.${slug(m[1])}`),
  ...APP_APPEARANCE_PALETTES.flatMap(({ id }) => [`mvSettings.appearance.palette.${id}`, `mvSettings.appearance.paletteDesc.${id}`]),
  ...DOCK_FONT_FAMILY_GROUPS.map((group) => `mvSettings.appearance.fontGroup.${slug(group)}`),
  ...["connected", "connecting", "disconnected"].map((state) => `mvSettings.obs.${state}`),
  ...["free", "basic", "growth", "pro"].map((plan) => `broadcastSettings.plan.${plan}`),
  ...["youtube", "facebook", "instagram", "tiktok", "kick", "twitch", "custom"].map((id) => `broadcastSettings.guide.${id}`),
];
const keys = [...new Set([...used, ...built])].flatMap((key) =>
  english[`${key}_other`] ? [`${key}_one`, `${key}_other`] : [key]);
const placeholders = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort().join();

describe("Settings translations", () => {
  it("has English for every label", () => {
    expect(built.filter((key) => key.startsWith("mvSettings.nav.tab.")).length).toBeGreaterThan(10);
    expect(keys.filter((key) => !english[key])).toEqual([]);
  });

  it.each(LANGUAGES)("%s has every label, with the same placeholders", (code) => {
    const translated = strings(code);
    expect(keys.filter((key) => !translated[key])).toEqual([]);
    expect(keys.filter((key) => placeholders(translated[key]) !== placeholders(english[key]))).toEqual([]);
  });
});
