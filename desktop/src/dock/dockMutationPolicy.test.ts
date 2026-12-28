import { describe, expect, it } from "vitest";
import {
  FREE_DOCK_OBS_MUTATION_MESSAGE,
  isDockObsCommand,
  isDockObsMutationRequest,
  isFreeMultiviewRequest,
} from "./dockMutationPolicy";

describe("dock mutation policy", () => {
  it("treats OBS reads as safe and all Dock writes as mutations", () => {
    expect(isDockObsMutationRequest("GetSceneList")).toBe(false);
    expect(isDockObsMutationRequest("GetSceneItemList")).toBe(false);
    expect(isDockObsMutationRequest("CreateScene")).toBe(true);
    expect(isDockObsMutationRequest("CreateInput")).toBe(true);
    expect(isDockObsMutationRequest("SetInputSettings")).toBe(true);
  });

  it("recognizes legacy Dock commands that can reach OBS services", () => {
    expect(isDockObsCommand("bible:go-live")).toBe(true);
    expect(isDockObsCommand("speaker:clear")).toBe(true);
    expect(isDockObsCommand("worship:save-preferences")).toBe(false);
    expect(isDockObsCommand("ping")).toBe(false);
  });

  it("keeps the user-facing Free-plan explanation stable", () => {
    expect(FREE_DOCK_OBS_MUTATION_MESSAGE).toContain("MCE Presentation");
    expect(FREE_DOCK_OBS_MUTATION_MESSAGE).toContain("Free plan");
  });

  it("lets Free place scenes in the Dock's own Multi-View scenes and nothing else", () => {
    const own = { sceneName: "MV: Multiview 1" };
    expect(isFreeMultiviewRequest("CreateScene", own)).toBe(true);
    expect(isFreeMultiviewRequest("CreateSceneItem", own)).toBe(true);
    expect(isFreeMultiviewRequest("CreateSceneItem", { sceneName: "Camera 1" })).toBe(false);
    expect(isFreeMultiviewRequest("CreateSceneItem", { sceneName: "MCE Presentation" })).toBe(false);
    expect(isFreeMultiviewRequest("CreateSceneItem", { sceneName: "MV: Multiview 1 box - Camera" })).toBe(false);
    expect(isFreeMultiviewRequest("CreateSceneItem")).toBe(false);
    for (const type of ["CreateInput", "RemoveInput", "SetInputSettings", "CreateSourceFilter", "RemoveScene", "SetCurrentProgramScene"]) {
      expect(isFreeMultiviewRequest(type, own)).toBe(false);
    }
  });
});
