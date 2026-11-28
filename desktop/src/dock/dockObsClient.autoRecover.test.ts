import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dockObsClient } from "./dockObsClient";
import { overlayBridge } from "./dockOverlayBridge";

const client = dockObsClient as any;
const SOURCE = "MCE Browser - Bible";

async function flush(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}

describe("stuck overlay auto refresh", () => {
  let calls: Array<{ method: string; payload: any }>;
  let rendered: boolean;

  beforeEach(() => {
    calls = [];
    rendered = false;
    client._overlayAutoRecover = new Map();
    client._lastCssOverlayPacketBySource = {};
    client._lastCssOverlayThemeCssBySource = {};
    vi.spyOn(overlayBridge, "isConnected").mockReturnValue(true);
    vi.spyOn(overlayBridge, "hasSeenRenderAck").mockReturnValue(true);
    vi.spyOn(client, "waitForOverlayRenderAck").mockImplementation(async () => rendered);
    vi.spyOn(client, "call").mockImplementation(async (...args: any[]) => {
      const [method, payload] = args;
      calls.push({ method, payload });
      return {};
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const send = (timestamp: number) =>
    client.emitBrowserOverlayPacket("bible", { mode: "fullscreen", timestamp, text: "v" }, "", SOURCE);

  const refreshes = () => calls.filter((c) => c.method === "PressInputPropertiesButton");

  it("refreshes a source that never draws the packet it was sent", async () => {
    await send(1000);
    await flush();
    expect(refreshes()).toHaveLength(1);
    expect(refreshes()[0].payload).toEqual({ inputName: SOURCE, propertyName: "refreshnocache" });
    const css = calls.find((c) => c.method === "SetInputSettings");
    expect(css?.payload.inputSettings.css).toContain("--overlay-data");
  });

  it("leaves a source alone when it draws the packet", async () => {
    rendered = true;
    await send(1000);
    await flush();
    expect(refreshes()).toHaveLength(0);
  });

  it("refreshes at most once every 30 seconds and gives up after two tries", async () => {
    const now = vi.spyOn(Date, "now");
    now.mockReturnValue(100_000);
    await send(1); await flush();
    await send(2); await flush();
    expect(refreshes()).toHaveLength(1);
    now.mockReturnValue(140_000);
    await send(3); await flush();
    expect(refreshes()).toHaveLength(2);
    now.mockReturnValue(200_000);
    await send(4); await flush();
    expect(refreshes()).toHaveLength(2);
  });

  it("does nothing when this window gets no render reports at all", async () => {
    vi.mocked(overlayBridge.hasSeenRenderAck).mockReturnValue(false);
    await send(1000);
    await flush();
    expect(refreshes()).toHaveLength(0);
  });
});
