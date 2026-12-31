import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const activate = vi.fn(async () => ({}));
const auth = vi.fn();

vi.mock("@/lib/trialActivation", () => ({ activateDeferredTrial: activate }));
vi.mock("@/lib/auth", () => ({ getAuthUserFromRequest: auth }));
vi.mock("@/lib/mongodb", () => ({
  default: Promise.resolve({ db: () => ({ collection: () => ({ updateOne: async () => ({}), findOne: async () => null }) }) }),
}));
vi.mock("@/lib/activation", () => ({ recordActivationEvent: vi.fn() }));
vi.mock("@/lib/broadcastGraphicUsage", () => ({ recordGraphicUsage: vi.fn() }));
vi.mock("@/lib/downloadSetup", () => ({ sendSetupTutorials: vi.fn() }));
vi.mock("@/lib/problemTelegramAlerts", () => ({ alertProblem: vi.fn() }));
vi.mock("@/lib/obsPasswordEmail", () => ({ emailObsPasswordHelp: vi.fn() }));

const { POST } = await import("./route");

const send = (event: string, source: string) =>
  POST(new NextRequest("http://localhost/api/tracking/event", {
    method: "POST",
    body: JSON.stringify({ event, userId: "typed-id", properties: { source } }),
  }));

describe("trial start from Studio", () => {
  beforeEach(() => {
    activate.mockClear();
    auth.mockResolvedValue({ mongoUser: { _id: "u1" } });
  });

  it("starts a waiting trial when Studio shows something", async () => {
    await send("media_presented", "studio");
    expect(activate).toHaveBeenCalledWith("u1", "first_presentation");
  });

  it("ignores the Dock, which starts it itself, and other Studio events", async () => {
    await send("media_presented", "dock");
    await send("transcript_created", "studio");
    expect(activate).not.toHaveBeenCalled();
  });

  it("ignores a user id that is only typed into the payload", async () => {
    auth.mockResolvedValue(null);
    await send("bible_present", "studio");
    expect(activate).not.toHaveBeenCalled();
  });
});
