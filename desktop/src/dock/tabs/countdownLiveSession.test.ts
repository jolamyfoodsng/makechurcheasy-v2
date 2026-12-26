import { beforeEach, describe, expect, it, vi } from "vitest";
import { describeTargets, sendCountdownUpdate, sessionFor, writeCountdownSession } from "./countdownLiveSession";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const A = [{ sceneName: "Main", contentSourceName: "Countdown" }];
const B = [{ sceneName: "Other", contentSourceName: "Countdown 2" }];

describe("live countdown updates", () => {
  beforeEach(() => writeCountdownSession(null));

  it("updates in place only for the same countdown in the same place", () => {
    expect(sessionFor("one", A)).toBeNull();
    writeCountdownSession({ session: "s1", countdownId: "one", targets: describeTargets(A) });
    expect(sessionFor("one", A)?.session).toBe("s1");
    expect(sessionFor("two", A)).toBeNull();
    expect(sessionFor("one", B)).toBeNull();
    writeCountdownSession(null);
    expect(sessionFor("one", A)).toBeNull();
  });

  it("sends the state to the open page, never a new address", async () => {
    const call = vi.fn().mockResolvedValue({});
    expect(await sendCountdownUpdate(call, "s1", { timestamp: 1 })).toBe(true);
    expect(call).toHaveBeenCalledTimes(1);
    expect(call.mock.calls[0][0]).toBe("CallVendorRequest");
    expect(call.mock.calls[0][1].requestData).toEqual({ event_name: "mce-countdown-update", event_data: { session: "s1", payload: { timestamp: 1 } } });
  });

  it("reports a failure so the caller can push normally", async () => {
    expect(await sendCountdownUpdate(vi.fn().mockRejectedValue(new Error("no vendor")), "s1", {})).toBe(false);
  });
});
