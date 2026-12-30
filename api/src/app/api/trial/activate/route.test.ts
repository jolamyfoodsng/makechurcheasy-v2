import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const recordActivationEvent = vi.hoisted(() => vi.fn());
const activateDeferredTrial = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ getAuthUserFromRequest: async () => ({ mongoUser: { _id: "u1" } }) }));
vi.mock("@/lib/activation", () => ({ recordActivationEvent }));
vi.mock("@/lib/trialActivation", () => ({ activateDeferredTrial }));

import { POST } from "./route";

const send = (event: string) => POST({ json: async () => ({ event }) } as unknown as NextRequest);

describe("starting a trial from the desktop app", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    activateDeferredTrial.mockResolvedValue({ activated: true, reason: "ok", trialRecord: null });
  });

  it("starts the trial on an OBS connection without saving that connection a second time", async () => {
    expect((await send("obs_connected")).status).toBe(200);
    expect(activateDeferredTrial).toHaveBeenCalledWith("u1", "obs_connected");
    expect(recordActivationEvent).not.toHaveBeenCalled();
  });

  it("still saves first use", async () => {
    await send("first_use");
    expect(recordActivationEvent).toHaveBeenCalledWith("u1", "first_use", { source: "trial_activation" });
  });
});
