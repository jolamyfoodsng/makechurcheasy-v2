import { describe, expect, it, vi } from "vitest";

vi.mock("../services/overlayUrl", () => ({ getOverlayBaseUrl: async () => "" }));
vi.mock("../services/productionSettings", () => ({ buildDockProductionSettingsPayload: async () => ({}) }));
vi.mock("../dock/dockOverlayBridge", () => ({ overlayBridge: { publish: vi.fn() } }));
vi.mock("../dock/dockObsClient", () => ({ dockObsClient: {} }));

import type { Song } from "../worship/types";
import { noteDeck, songDeck, songSlides } from "./studioSlides";

const song = { id: "s1", metadata: { title: "E lu agogo" }, slides: [{ id: "a", label: "Verse 1", type: "verse", content: "one\ntwo\nthree\nfour" }] } as unknown as Song;

describe("the slide staged when an item is opened", () => {
  it("is the song's first slide as written", () => {
    expect(songDeck(song, undefined, null)[0]).toMatchObject({ key: songSlides(song)[0].key, text: "one\ntwo\nthree\nfour", itemTitle: "E lu agogo" });
  });

  it("follows the song's own lines per slide, so it is the card that is highlighted", () => {
    const deck = songDeck(song, 2, null);
    expect(deck).toHaveLength(2);
    expect(deck[0].text).toBe("one\ntwo");
  });

  it("works for notes, and an untitled note still has a name", () => {
    expect(noteDeck({ id: "n1", title: "", content: "Welcome" } as Parameters<typeof noteDeck>[0], null)[0]).toMatchObject({ text: "Welcome", itemTitle: "Note" });
  });
});
