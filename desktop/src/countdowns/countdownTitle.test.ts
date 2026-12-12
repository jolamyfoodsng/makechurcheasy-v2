import { describe, expect, it } from "vitest";
import { createDefaultCountdown, createLayoutCountdown } from "./countdownDefaults";
import type { CountdownTemplateId } from "./types";

const TEMPLATES: CountdownTemplateId[] = [
  "circular", "minimal", "modern", "conference", "lower-third", "full-screen", "custom",
];

describe("a new countdown is named", () => {
  // A countdown saved with an empty title drew as a blank row in the Dock list,
  // so a church ended up with a column of nameless cards.
  it.each(TEMPLATES)("gives a %s countdown a title", (templateId) => {
    const cd = createDefaultCountdown(templateId, "id-1");
    expect(cd.title.trim()).not.toBe("");
  });

  it("names a design countdown after its preset", () => {
    const cd = createLayoutCountdown("flip-clock", "id-2");
    expect(cd.title.trim()).not.toBe("");
    expect(cd.presetId).toBe("flip-clock");
  });
});
