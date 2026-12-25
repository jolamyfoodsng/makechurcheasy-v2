import { describe, expect, it } from "vitest";
import { refreshMceBrowserSources } from "./obsBrowserSourceRefresh";

const BASE = "http://127.0.0.1:45678";

function fakeObs(options: { onScreen?: string[]; streaming?: boolean; activeFails?: boolean } = {}) {
  const pressed: string[] = [];
  const request = async (type: string, data?: Record<string, unknown>) => {
    if (type === "GetStreamStatus") return { outputActive: options.streaming === true };
    if (type === "GetRecordStatus" || type === "GetVirtualCamStatus") return { outputActive: false };
    if (type === "GetInputList") {
      return { inputs: ["Bible", "Lower Third"].map((inputName) => ({ inputName, inputKind: "browser_source" })) };
    }
    if (type === "GetInputSettings") return { inputSettings: { url: `${BASE}/overlay.html` } };
    if (type === "GetSourceActive") {
      if (options.activeFails) throw new Error("unknown request");
      return { videoActive: options.onScreen?.includes(String(data?.sourceName)) === true };
    }
    if (type === "PressInputPropertiesButton") pressed.push(String(data?.inputName));
    return {};
  };
  return { request, pressed };
}

const run = (obs: ReturnType<typeof fakeObs>) => refreshMceBrowserSources(obs.request, { overlayBaseUrl: BASE, staggerMs: 0 });

describe("refreshing MakeChurchEazy sources after OBS connects", () => {
  it("never reloads a source people can see, even when nothing is streaming", async () => {
    const obs = fakeObs({ onScreen: ["Bible"] });
    await run(obs);
    expect(obs.pressed).toEqual(["Lower Third"]);
  });

  it("still refreshes sources that are off screen", async () => {
    const obs = fakeObs();
    await run(obs);
    expect(obs.pressed).toEqual(["Bible", "Lower Third"]);
  });

  it("still refreshes when OBS cannot say what is on screen", async () => {
    const obs = fakeObs({ activeFails: true });
    await run(obs);
    expect(obs.pressed).toEqual(["Bible", "Lower Third"]);
  });

  it("touches nothing while streaming", async () => {
    const obs = fakeObs({ streaming: true });
    await run(obs);
    expect(obs.pressed).toEqual([]);
  });
});
