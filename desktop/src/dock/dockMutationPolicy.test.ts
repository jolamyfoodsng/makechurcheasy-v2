import { describe, expect, it, vi } from "vitest";
import {
  assertDockObsMutationAllowed,
  FREE_DOCK_OBS_MUTATION_MESSAGE,
  isDockObsCommand,
  isDockObsMutationRequest,
} from "./dockMutationPolicy";
import { isDockFreePlan } from "./dockEntitlement";

vi.mock("./dockEntitlement", () => ({ isDockFreePlan: vi.fn(() => false) }));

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

  it("lets Free change nothing in OBS, Multi-View scenes included", () => {
    vi.mocked(isDockFreePlan).mockReturnValue(true);
    for (const type of ["CreateScene", "CreateSceneItem", "SetCurrentPreviewScene", "CreateInput"]) {
      expect(() => assertDockObsMutationAllowed(type)).toThrow(FREE_DOCK_OBS_MUTATION_MESSAGE);
    }
    expect(() => assertDockObsMutationAllowed("GetSceneList")).not.toThrow();
    vi.mocked(isDockFreePlan).mockReturnValue(false);
    expect(() => assertDockObsMutationAllowed("CreateScene")).not.toThrow();
  });
});
