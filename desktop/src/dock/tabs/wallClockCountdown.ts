/**
 * wallClockCountdown.ts — the Dock countdown's clock, without React.
 *
 * It counts down on the wall clock (an end time), not by counting interval ticks, so a throttled
 * or hidden page, a busy main thread or a slow render can delay a tick but never loses time.
 * Seconds are whole and rounded up (60 shows for the whole first second), matching the OBS overlay.
 * With overtime on it carries on below zero (00:01, 00:00, -00:01) until someone stops it.
 */
export interface WallClockListener {
  onRemaining: (seconds: number) => void;
  onRunning: (running: boolean) => void;
  onComplete: () => void;
}

export class WallClockCountdown {
  private remainingValue: number;
  private endAt: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private overtimeOn = false;

  constructor(initialSeconds: number, private readonly listener: WallClockListener, private readonly tickMs = 250) {
    this.remainingValue = Math.max(0, initialSeconds);
  }

  get remaining(): number {
    return this.remainingValue;
  }

  get running(): boolean {
    return this.endAt != null;
  }

  /** The time left with its part of a second: what to save, so a reload does not lose up to a second. */
  get exactRemaining(): number {
    return this.endAt == null ? this.remainingValue : this.clamp((this.endAt - Date.now()) / 1000);
  }

  private clamp(seconds: number): number {
    return this.overtimeOn ? seconds : Math.max(0, seconds);
  }

  private secondsLeft(): number {
    if (this.endAt == null) return this.remainingValue;
    // "+ 0" turns -0 (the second before -00:01) into a plain 0.
    return this.clamp(Math.ceil((this.endAt - Date.now()) / 1000 - 1e-6)) + 0;
  }

  private commit(value: number): void {
    if (value === this.remainingValue) return;
    this.remainingValue = value;
    this.listener.onRemaining(value);
  }

  private stopTicker(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.endAt = null;
  }

  private finish(): void {
    this.stopTicker();
    this.commit(0);
    this.listener.onRunning(false);
    this.listener.onComplete();
  }

  private tick(): void {
    const left = this.secondsLeft();
    if (left <= 0 && !this.overtimeOn) this.finish();
    else this.commit(left);
  }

  start(): void {
    this.runUntil(Date.now() + this.remainingValue * 1000);
  }

  /** Runs to a known end time (a countdown that was already running before a reload). */
  runUntil(endAt: number): void {
    this.stopTicker();
    this.endAt = endAt;
    this.listener.onRunning(true);
    this.timer = setInterval(() => this.tick(), this.tickMs);
    this.tick();
  }

  /** Whether to carry on below zero. Turning it off while below zero ends the countdown at 00:00. */
  setOvertime(on: boolean): void {
    if (this.overtimeOn === on) return;
    this.overtimeOn = on;
    if (on) return;
    if (this.endAt != null) this.tick();
    else if (this.remainingValue < 0) this.commit(0);
  }

  /** Stops at the time left now and returns it. */
  pause(): number {
    const left = this.secondsLeft();
    this.stopTicker();
    this.commit(left);
    this.listener.onRunning(false);
    return left;
  }

  /** Stops and sets the time (back to the full duration). */
  reset(seconds: number): void {
    this.stopTicker();
    this.listener.onRunning(false);
    this.commit(this.clamp(seconds));
  }

  /** Moves the time by `delta` seconds, running or not. */
  adjust(delta: number): void {
    if (this.endAt != null) {
      this.endAt += delta * 1000;
      this.tick();
    } else {
      this.commit(this.clamp(this.remainingValue + delta));
    }
  }

  /** Sets the time, running or not (a running countdown carries on from it). */
  set(seconds: number): void {
    const next = this.clamp(seconds);
    if (this.endAt != null) this.endAt = Date.now() + next * 1000;
    this.commit(next);
  }

  dispose(): void {
    this.stopTicker();
  }
}
