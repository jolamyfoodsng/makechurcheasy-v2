import { describe, it, expect, vi } from "vitest";
import { TranscriptionMeter, type TranscriptionMeterDeps } from "./transcriptionMeter";

/** 1 credit per started minute, as the real plan config gives for Speech-to-Scripture. */
const creditsForSeconds = (seconds: number) => Math.ceil(seconds / 60);

function makeMeter(overrides: Partial<TranscriptionMeterDeps> = {}) {
  const deduct = vi.fn<TranscriptionMeterDeps["deduct"]>(async () => true);
  const deps: TranscriptionMeterDeps = {
    calculateCredits: async (seconds) => creditsForSeconds(seconds),
    deduct,
    knownBalance: () => 1000,
    resolveExempt: async () => false,
    isDevBuild: () => false,
    ...overrides,
  };
  return { meter: new TranscriptionMeter(deps), deduct: deps.deduct as typeof deduct };
}

describe("TranscriptionMeter", () => {
  it("charges only the credits the session has run past", async () => {
    const { meter, deduct } = makeMeter();
    meter.beginSession();

    await meter.recordElapsed(30); // 1 credit
    await meter.recordElapsed(50); // still 1 credit — nothing more due
    await meter.recordElapsed(70); // 2 credits — one more due

    expect(deduct).toHaveBeenCalledTimes(2);
    expect(deduct.mock.calls[0][0]).toBe(1);
    expect(deduct.mock.calls[1][0]).toBe(1);
    expect(meter.getChargedCredits()).toBe(2);
  });

  it("does not charge the same minute twice when the session ends", async () => {
    const { meter, deduct } = makeMeter();
    meter.beginSession();

    await meter.recordElapsed(100); // 2 credits
    await meter.endSession(100);

    expect(deduct).toHaveBeenCalledTimes(1);
    expect(meter.getChargedCredits()).toBe(2);
  });

  it("charges the remainder a running session had not reached yet", async () => {
    const { meter, deduct } = makeMeter();
    meter.beginSession();

    await meter.recordElapsed(30); // 1 credit
    await meter.endSession(190); // 4 credits total, so 3 more

    expect(deduct).toHaveBeenCalledTimes(2);
    expect(deduct.mock.calls[1][0]).toBe(3);
    expect(meter.getChargedCredits()).toBe(4);
  });

  it("leaves a session that died in the service uncharged", async () => {
    const { meter, deduct } = makeMeter();
    meter.beginSession();

    const outcome = await meter.endSession(120, { serviceFailed: true });

    expect(outcome).toEqual({ status: "nothing_due" });
    expect(deduct).not.toHaveBeenCalled();
  });

  it("charges nothing for an admin or unlimited church", async () => {
    const { meter, deduct } = makeMeter({ resolveExempt: async () => true });
    meter.beginSession();

    expect(await meter.recordElapsed(300)).toEqual({ status: "exempt" });
    await meter.endSession(300);

    // The one call is the zero-cost record below, never a charge.
    expect(deduct.mock.calls.every((call) => call[0] === 0)).toBe(true);
    expect(meter.getChargedCredits()).toBe(0);
  });

  it("charges nothing in a local development build", async () => {
    const { meter, deduct } = makeMeter({ isDevBuild: () => true });
    meter.beginSession();

    expect(await meter.recordElapsed(300)).toEqual({ status: "exempt" });
    expect(deduct).not.toHaveBeenCalled();
  });

  it("asks the backend about exemption once per session", async () => {
    const resolveExempt = vi.fn(async () => false);
    const { meter } = makeMeter({ resolveExempt });
    meter.beginSession();

    await meter.recordElapsed(60);
    await meter.recordElapsed(120);
    await meter.endSession(180);

    expect(resolveExempt).toHaveBeenCalledTimes(1);
  });

  it("reports exhaustion once and stops charging that session", async () => {
    const deduct = vi.fn(async () => false);
    const { meter } = makeMeter({ deduct });
    const onExhausted = vi.fn();
    meter.onExhausted(onExhausted);
    meter.beginSession();

    expect(await meter.recordElapsed(60)).toEqual({ status: "insufficient_credits" });
    // Stopping the session must not retry the refused charge.
    expect(await meter.endSession(120)).toEqual({ status: "insufficient_credits" });

    expect(deduct).toHaveBeenCalledTimes(1);
    expect(onExhausted).toHaveBeenCalledTimes(1);
  });

  it("keeps listening when the server cannot be reached, and charges for that time later", async () => {
    const deduct = vi.fn<TranscriptionMeterDeps["deduct"]>()
      .mockRejectedValueOnce(new Error("server error"))
      .mockResolvedValue(true);
    const { meter } = makeMeter({ deduct });
    const onExhausted = vi.fn();
    meter.onExhausted(onExhausted);
    meter.beginSession();

    expect(await meter.recordElapsed(60)).toEqual({ status: "failed" });
    expect(await meter.recordElapsed(120)).toEqual({ status: "charged", credits: 2 });
    expect(onExhausted).not.toHaveBeenCalled();
  });

  it("does not listen for free for ever while the server is down", async () => {
    const deduct = vi.fn(async () => { throw new Error("offline"); });
    const { meter } = makeMeter({ deduct, knownBalance: () => 2 });
    const onExhausted = vi.fn();
    meter.onExhausted(onExhausted);
    meter.beginSession();

    expect(await meter.recordElapsed(120)).toEqual({ status: "failed" });
    expect(await meter.recordElapsed(180)).toEqual({ status: "insufficient_credits" });
    expect(onExhausted).toHaveBeenCalledTimes(1);
  });

  it("starts a fresh bill for the next session", async () => {
    const { meter, deduct } = makeMeter();
    meter.beginSession();
    await meter.recordElapsed(120); // 2 credits
    await meter.endSession(120);

    meter.beginSession();
    await meter.recordElapsed(60); // 1 credit again, not 0

    expect(deduct).toHaveBeenCalledTimes(2);
    expect(deduct.mock.calls[1][0]).toBe(1);
    expect(meter.getChargedCredits()).toBe(1);
  });

  it("sends one request id for the whole session, and a new one next time", async () => {
    const { meter, deduct } = makeMeter();
    meter.beginSession();
    await meter.recordElapsed(60);
    await meter.recordElapsed(120);
    const first = (deduct.mock.calls[0][3] as any).requestId;
    const second = (deduct.mock.calls[1][3] as any).requestId;

    meter.beginSession();
    await meter.recordElapsed(60);
    const third = (deduct.mock.calls[2][3] as any).requestId;

    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it("does not run two charges at once", async () => {
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const deduct = vi.fn(async () => { await gate; return true; });
    const { meter } = makeMeter({ deduct });
    meter.beginSession();

    const first = meter.recordElapsed(60);
    const second = await meter.recordElapsed(300); // while the first is in flight

    // The second tick is turned away rather than charging alongside the first.
    expect(second).toEqual({ status: "nothing_due" });

    release!();
    expect(await first).toEqual({ status: "charged", credits: 1 });
    expect(deduct).toHaveBeenCalledTimes(1);
  });

  it("ignores a charge that lands after the session was restarted", async () => {
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const calculateCredits = vi.fn(async (seconds: number) => {
      await gate;
      return creditsForSeconds(seconds);
    });
    const { meter, deduct } = makeMeter({ calculateCredits });
    meter.beginSession();

    const pending = meter.recordElapsed(120);
    meter.beginSession(); // operator restarted before the first charge resolved
    release!();

    expect(await pending).toEqual({ status: "nothing_due" });
    expect(deduct).not.toHaveBeenCalled();
  });

  it("treats an unreadable balance as chargeable rather than free", async () => {
    const { meter, deduct } = makeMeter({
      resolveExempt: async () => { throw new Error("offline"); },
    });
    meter.beginSession();

    await meter.recordElapsed(60);

    expect(deduct).toHaveBeenCalledTimes(1);
  });

  // An exempt church pays nothing, but their activity should still be visible
  // on the Credits page — that silence is what made the ledger look frozen.
  it("records an exempt session at zero cost so it appears in the ledger", async () => {
    const { meter, deduct } = makeMeter({ resolveExempt: async () => true });
    meter.beginSession();

    await meter.recordElapsed(60);
    expect(deduct).not.toHaveBeenCalled(); // nothing while it runs

    const outcome = await meter.endSession(185);

    expect(outcome).toEqual({ status: "exempt" });
    expect(deduct).toHaveBeenCalledTimes(1);
    expect(deduct.mock.calls[0][0]).toBe(0);
    expect(deduct.mock.calls[0][3]).toMatchObject({ durationSec: 185, chargeReason: "record_only" });
    expect(meter.getChargedCredits()).toBe(0);
  });

  it("records one row per exempt session, not one per stop", async () => {
    const { meter, deduct } = makeMeter({ resolveExempt: async () => true });
    meter.beginSession();

    await meter.endSession(60);
    await meter.endSession(60);

    expect(deduct).toHaveBeenCalledTimes(1);

    meter.beginSession();
    await meter.endSession(60);

    expect(deduct).toHaveBeenCalledTimes(2);
  });

  it("records nothing for an exempt session that died in the service", async () => {
    const { meter, deduct } = makeMeter({ resolveExempt: async () => true });
    meter.beginSession();

    await meter.endSession(120, { serviceFailed: true });

    expect(deduct).not.toHaveBeenCalled();
  });

  it("records nothing in a local development build", async () => {
    const { meter, deduct } = makeMeter({ resolveExempt: async () => true, isDevBuild: () => true });
    meter.beginSession();

    await meter.endSession(120);

    expect(deduct).not.toHaveBeenCalled();
  });

  it("still ends the session cleanly when recording the row fails", async () => {
    const { meter } = makeMeter({
      resolveExempt: async () => true,
      deduct: vi.fn<TranscriptionMeterDeps["deduct"]>(async () => {
        throw new Error("offline");
      }),
    });
    meter.beginSession();

    await expect(meter.endSession(120)).resolves.toEqual({ status: "exempt" });
  });
});
