import { afterEach, describe, expect, it, vi } from "vitest";
import { dockObsClient } from "./dockObsClient";
import lmTabSource from "./tabs/DockLmTab.tsx?raw";

describe("sending a verse Verse AI heard", () => {
  afterEach(() => vi.restoreAllMocks());

  const ready = () => {
    const client = dockObsClient as any;
    client._bibleLtInitialized = true;
    client._lastBrowserSourceUrlBySource[client._fullscreenSceneDefs["bible"].browserSourceName] = "http://x/";
    vi.spyOn(client, "prepareBrowserThemeAssets").mockResolvedValue(null);
    return vi.spyOn(dockObsClient, "pushBible").mockResolvedValue(null);
  };

  it("shows the verse in the default look when no design was supplied", async () => {
    const push = ready();
    await dockObsClient.pushBibleOverlayFast({ verseText: "For God so loved", referenceText: "John 3:16 (KJV)", verseRange: "16" });
    expect(push).toHaveBeenCalledOnce();
    expect(push.mock.calls[0][0]).toMatchObject({ verseText: "For God so loved", displayReferenceLabel: "John 3:16 (KJV)" });
  });

  it("sends nothing when there is no verse", async () => {
    const push = ready();
    await dockObsClient.pushBibleOverlayFast({ verseText: "" });
    expect(push).not.toHaveBeenCalled();
  });

  it("does not wait for the source, which is itself waiting for the verse", () => {
    expect(lmTabSource).toContain("void dockObsClient.ensureModuleSourceOpenAndOnTop(");
    expect(lmTabSource).not.toContain("await dockObsClient.ensureModuleSourceOpenAndOnTop(");
  });
});
