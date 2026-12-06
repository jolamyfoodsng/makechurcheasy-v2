/**
 * wallClockCountdown.ts — the Dock countdown's clock, without React.
 *
 * It counts down on the wall clock (an end time), not by counting interval ticks, so a throttled
 * or hidden page, a busy main thread or a slow render can delay a tick but never loses time.
 * Seconds are whole and rounded up (60 shows for the whole first second), matching the OBS overlay.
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

  constructor(initialSeconds: number, private readonly listener: WallClockListener, private readonly tickMs = 250) {
    this.remainingValue = Math.max(0, initialSeconds);
  }

  get remaining(): number {
    return this.remainingValue;
  }

  get running(): boolean {
    return this.endAt != null;
  }

  private secondsLeft(): number {
    if (this.endAt == null) return this.remainingValue;
    return Math.max(0, Math.ceil((this.endAt - Date.now()) / 1000 - 1e-6));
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

  start(): void {
    this.stopTicker();
    this.endAt = Date.now() + this.remainingValue * 1000;
    this.listener.onRunning(true);
    this.timer = setInterval(() => {
      const left = this.secondsLeft();
      if (left <= 0) {
        this.stopTicker();
        this.commit(0);
        this.listener.onRunning(false);
        this.listener.onComplete();
        return;
      }
      this.commit(left);
    }, this.tickMs);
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
    this.commit(Math.max(0, seconds));
  }

  /** Moves the time by `delta` seconds, running or not. */
  adjust(delta: number): void {
    if (this.endAt != null) {
      this.endAt += delta * 1000;
      this.commit(this.secondsLeft());
    } else {
      this.commit(Math.max(0, this.remainingValue + delta));
    }
  }

  /** Sets the time, running or not (a running countdown carries on from it). */
  set(seconds: number): void {
    const next = Math.max(0, seconds);
    if (this.endAt != null) this.endAt = Date.now() + next * 1000;
    this.commit(next);
  }

  dispose(): void {
    this.stopTicker();
  }
}
