import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WallClockCountdown } from "./wallClockCountdown";

function make(initial: number) {
  const log = { remaining: initial, running: false, complete: false };
  const clock = new WallClockCountdown(initial, {
    onRemaining: (v) => { log.remaining = v; },
    onRunning: (v) => { log.running = v; },
    onComplete: () => { log.complete = true; },
  });
  return { clock, log };
}

describe("Dock countdown clock", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("counts down on the wall clock, even when ticks arrive late", () => {
    const { clock, log } = make(60);
    clock.start();
    expect(log.running).toBe(true);
    // The page was throttled: ten seconds pass but only one tick runs.
    vi.setSystemTime(Date.now() + 10_000);
    vi.advanceTimersByTime(250);
    expect(log.remaining).toBe(50);
  });

  it("shows the full time for the whole first second", () => {
    const { clock, log } = make(60);
    clock.start();
    vi.advanceTimersByTime(500);
    expect(log.remaining).toBe(60);
    vi.advanceTimersByTime(1000);
    expect(log.remaining).toBe(59);
  });

  it("pause keeps the time and start carries on from it", () => {
    const { clock, log } = make(60);
    clock.start();
    vi.advanceTimersByTime(5_000);
    expect(clock.pause()).toBe(55);
    vi.advanceTimersByTime(30_000);
    expect(log.remaining).toBe(55);
    expect(log.running).toBe(false);
    clock.start();
    vi.advanceTimersByTime(5_000);
    expect(log.remaining).toBe(50);
  });

  it("adjusting while running moves the finish time", () => {
    const { clock, log } = make(60);
    clock.start();
    vi.advanceTimersByTime(10_000);
    clock.adjust(30);
    expect(log.remaining).toBe(80);
    vi.advanceTimersByTime(10_000);
    expect(log.remaining).toBe(70);
  });

  it("adjusting while paused changes the time only", () => {
    const { clock, log } = make(60);
    clock.adjust(-20);
    expect(log.remaining).toBe(40);
    expect(log.running).toBe(false);
  });

  it("a restored time followed straight by start keeps that time", () => {
    const { clock, log } = make(60);
    clock.set(42);
    clock.start();
    vi.advanceTimersByTime(2_000);
    expect(log.remaining).toBe(40);
  });

  it("setting the time while running carries on from it", () => {
    const { clock, log } = make(60);
    clock.start();
    vi.advanceTimersByTime(3_000);
    clock.set(100);
    vi.advanceTimersByTime(2_000);
    expect(log.remaining).toBe(98);
  });

  it("finishes at zero", () => {
    const { clock, log } = make(3);
    clock.start();
    vi.advanceTimersByTime(4_000);
    expect(log.remaining).toBe(0);
    expect(log.complete).toBe(true);
    expect(log.running).toBe(false);
  });

  it("reset stops and restores the time", () => {
    const { clock, log } = make(60);
    clock.start();
    vi.advanceTimersByTime(10_000);
    clock.reset(60);
    vi.advanceTimersByTime(10_000);
    expect(log.remaining).toBe(60);
    expect(log.running).toBe(false);
  });

  it("counts overtime below zero, on the wall clock", () => {
    const { clock, log } = make(2);
    const seen: number[] = [];
    clock.setOvertime(true);
    clock.start();
    for (let i = 0; i < 5; i += 1) { seen.push(clock.remaining); vi.advanceTimersByTime(1000); }
    expect(seen).toEqual([2, 1, 0, -1, -2]);
    expect(log.complete).toBe(false);
    expect(log.running).toBe(true);
    // Hidden for a while: one late tick puts it right.
    vi.setSystemTime(Date.now() + 27_000);
    vi.advanceTimersByTime(250);
    expect(log.remaining).toBe(-30);
  });

  it("pauses, resumes and adds time in overtime", () => {
    const { clock, log } = make(1);
    clock.setOvertime(true);
    clock.start();
    vi.advanceTimersByTime(33_000);
    expect(clock.pause()).toBe(-32);
    vi.advanceTimersByTime(60_000);
    clock.start();
    vi.advanceTimersByTime(1000);
    expect(log.remaining).toBe(-33);
    clock.adjust(60);
    expect(log.remaining).toBe(27);
  });

  it("switching to stop while in overtime ends at zero", () => {
    const { clock, log } = make(1);
    clock.setOvertime(true);
    clock.start();
    vi.advanceTimersByTime(10_000);
    clock.setOvertime(false);
    expect(log).toEqual({ remaining: 0, running: false, complete: true });
  });

  it("carries on from a saved end time without losing part of a second", () => {
    const { clock, log } = make(60);
    clock.start();
    vi.advanceTimersByTime(10_400);
    const saved = { left: clock.exactRemaining, at: Date.now() };
    expect(saved.left).toBeCloseTo(49.6);
    clock.dispose();
    vi.advanceTimersByTime(5_000);
    clock.runUntil(saved.at + saved.left * 1000);
    expect(log.remaining).toBe(45);
    vi.advanceTimersByTime(50_000);
    expect(log.complete).toBe(true);
  });
});
