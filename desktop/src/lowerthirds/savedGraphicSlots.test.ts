import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildSavedGraphicTheme, type SavedBroadcastGraphic } from "../services/broadcastGraphicsStorage";
import { loadSlots, resolveSlotState, saveSlot, type SlotState } from "./contentSlots";
import { clearOutdatedSlot, slotDefaultPosition, slotDefaults, syncSlotsWithSavedGraphic } from "./savedGraphicSlots";
import { LT_DEFAULT_CUSTOM_STYLE, type LowerThirdTheme } from "./types";

const template = {
  id: "t", name: "T", description: "", category: "general", icon: "", html: "", css: "", accentColor: "", tags: [], usesTailwind: false,
  variables: [
    { key: "name", label: "Name", type: "text", defaultValue: "YOUR NAME" },
    { key: "title", label: "Title", type: "text", defaultValue: "Your title" },
    { key: "logo", label: "Logo", type: "image", defaultValue: "church-logo" },
  ],
} as unknown as LowerThirdTheme;

const graphic = (variables: Record<string, string>, updatedAt: string, position = "bottom-left"): SavedBroadcastGraphic => ({
  id: "g", name: "G", templateId: "t", category: "others", displayType: "lower-third", variables, isAddedToObs: true,
  animation: { position, speed: "normal" }, createdAt: "2026-01-01", updatedAt,
} as SavedBroadcastGraphic);
const theme = (variables: Record<string, string>, updatedAt: string, position?: string) =>
  buildSavedGraphicTheme(graphic(variables, updatedAt, position), template);

function useSlot(t: LowerThirdTheme, changes: Record<string, string> = {}) {
  const variableValues = { ...slotDefaults(t), ...changes };
  saveSlot(t.id, "e", 0, variableValues, t, {
    variableValues, customStyles: { ...LT_DEFAULT_CUSTOM_STYLE }, position: slotDefaultPosition(t), animationIn: "slide-left", exitStyle: "fade",
  } as SlotState);
}
const slot = () => resolveSlotState(loadSlots("saved-g", "e")[0]!);

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

describe("a saved graphic in the Dock", () => {
  it("keeps an emptied text box empty and carries text styles; an empty picture is the church logo", () => {
    const t = theme({ name: "Ada", title: "", logo: "", name__style: "case:upper" }, "2026-01-01");
    expect(slotDefaults(t)).toEqual({ name: "Ada", title: "", logo: "church-logo", name__style: "case:upper" });
  });

  it("takes an edit made on the page into boxes the Dock left alone, and keeps the Dock's own words", () => {
    const first = theme({ name: "Ada", title: "Pastor" }, "2026-01-01");
    syncSlotsWithSavedGraphic(first, "e");
    useSlot(first, { title: "Guest" });

    const edited = theme({ name: "Ada B", title: "Elder" }, "2026-02-01", "top-left");
    expect(syncSlotsWithSavedGraphic(edited, "e")).toEqual([0]);
    expect(slot().variableValues).toMatchObject({ name: "Ada B", title: "Guest" });
    expect(slot().position).toBe("top-left");
    // Still offered after a restart, until the person answers.
    expect(syncSlotsWithSavedGraphic(edited, "e")).toEqual([0]);
    clearOutdatedSlot(edited, "e", 0);
    expect(syncSlotsWithSavedGraphic(edited, "e")).toEqual([]);
  });

  it("only offers the new version for a slot used before versions were kept", () => {
    useSlot(theme({ name: "Old" }, "2026-01-01"));
    const later = theme({ name: "New" }, new Date(Date.now() + 60_000).toISOString());
    expect(syncSlotsWithSavedGraphic(later, "e")).toEqual([0]);
    expect(slot().variableValues.name).toBe("Old");
  });
});
