import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { invoke, getByLabel } = vi.hoisted(() => ({ invoke: vi.fn(async () => undefined), getByLabel: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({ WebviewWindow: { getByLabel }, getCurrentWebviewWindow: vi.fn() }));
vi.mock("./tauriSafe", () => ({ hasTauriInvoke: () => true }));

import { openVmixDockWindow } from "./vmixDockWindow";

describe("openVmixDockWindow", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const open = async () => {
    const result = openVmixDockWindow().then(() => "open", (error: Error) => error.message);
    await vi.advanceTimersByTimeAsync(1500);
    return result;
  };

  it("succeeds when the window stays up", async () => {
    getByLabel.mockResolvedValue({});
    expect(await open()).toBe("open");
  });

  it("says so when the window closed by itself", async () => {
    getByLabel.mockResolvedValue(null);
    expect(await open()).toContain("closed by itself");
  });

  it("does not report a failure when it cannot check", async () => {
    getByLabel.mockRejectedValue(new Error("not allowed"));
    expect(await open()).toBe("open");
  });
});
