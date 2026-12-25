import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ isConnected: false }));
vi.mock("./dockObsClient", () => ({ dockObsClient: client }));

import {
  OBS_PROMPT_GRACE_MS,
  isObsDisconnectedError,
  markObsConnectPromptClosed,
  noteObsPromptGesture,
  onObsConnectPrompt,
  promptIfObsDisconnected,
} from "./obsConnectPrompt";

describe("OBS is not connected prompt", () => {
  const listener = vi.fn();
  let stop: () => void;
  let clock = 0;

  beforeEach(() => {
    vi.useFakeTimers();
    // The module remembers the last click, so every test starts later than the one before.
    clock += 60_000;
    vi.setSystemTime(clock);
    client.isConnected = false;
    listener.mockClear();
    markObsConnectPromptClosed();
    vi.advanceTimersByTime(1_000);
    stop = onObsConnectPrompt(listener);
  });
  afterEach(() => {
    vi.runAllTimers();
    stop();
    vi.useRealTimers();
  });

  const send = () => {
    promptIfObsDisconnected();
    vi.advanceTimersByTime(OBS_PROMPT_GRACE_MS);
  };

  it("shows once after a click while OBS is disconnected", () => {
    noteObsPromptGesture();
    promptIfObsDisconnected();
    send();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when OBS is connected, or reconnects within the grace period", () => {
    noteObsPromptGesture();
    client.isConnected = true;
    send();
    client.isConnected = false;
    promptIfObsDisconnected();
    client.isConnected = true;
    vi.advanceTimersByTime(OBS_PROMPT_GRACE_MS);
    expect(listener).not.toHaveBeenCalled();
  });

  it("never opens for automatic work, and stays closed until the next click", () => {
    send();
    expect(listener).not.toHaveBeenCalled();
    noteObsPromptGesture();
    vi.advanceTimersByTime(10);
    markObsConnectPromptClosed();
    send();
    expect(listener).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10);
    noteObsPromptGesture();
    send();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("recognises only connection errors", () => {
    expect(isObsDisconnectedError("Not connected to OBS")).toBe(true);
    expect(isObsDisconnectedError("OBS connection timed out")).toBe(true);
    expect(isObsDisconnectedError("Could not read the verse")).toBe(false);
  });
});
