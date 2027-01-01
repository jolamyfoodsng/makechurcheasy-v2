import { describe, expect, it } from "vitest";
import { sanitizeAdminControls, speechModelsForApps } from "./adminControls";

describe("speech controls", () => {
  it("keeps a valid model and language", () => {
    const { speech } = sanitizeAdminControls({ speech: { model: "universal-3-6-pro", language: "auto", priceFollowsModel: true, dailyMinutesCap: 30 } });
    expect(speech).toEqual({ model: "universal-3-6-pro", language: "auto", priceFollowsModel: true, dailyMinutesCap: 30 });
  });

  it("falls back to the newest model and to each church choosing", () => {
    const { speech } = sanitizeAdminControls({ speech: { model: "nope", language: "xx" } });
    expect(speech).toEqual({ model: "assemblyai-stt-3-7-realtime", language: "church", priceFollowsModel: false, dailyMinutesCap: 0 });
  });

  it("keeps older apps on the old model", () => {
    expect(speechModelsForApps("assemblyai-stt-3-7-realtime"))
      .toEqual({ model: "universal-streaming-english", realtimeModel: "assemblyai-stt-3-7-realtime" });
    expect(speechModelsForApps("universal-streaming-multilingual"))
      .toEqual({ model: "universal-streaming-multilingual", realtimeModel: "universal-streaming-multilingual" });
  });
});
