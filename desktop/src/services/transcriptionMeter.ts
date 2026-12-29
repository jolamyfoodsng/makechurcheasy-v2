/**
 * transcriptionMeter.ts — charges a Verse AI listening session.
 *
 * Charging used to live in a React effect on the Speech-to-Scripture page, so a
 * session was only ever billed while that page was on screen. Sessions started
 * from the OBS dock go straight to lmDockService and never mounted that page,
 * so they ran for free and left nothing in the credit ledger. The meter moves
 * the charging to the session itself: lmDockService drives it, and every
 * listening session is billed the same way wherever it was started from.
 *
 * Rules kept from the old page logic:
 *   - 1 credit per started minute (via calculateTranscriptionCredits)
 *   - charged as the session runs, so a long session can't run up an
 *     unpayable bill, with a final top-up charge when it stops
 *   - the session total is the cap: a top-up only ever charges the difference,
 *     so a charge can never be applied twice
 *   - never charged offline — a failed server call is not silently queued. The
 *     unpaid minutes are charged on a later tick, and listening goes on, until
 *     they add up to more than the last balance the server gave us
 *   - admins and unlimited plans are exempt, decided by the backend
 */

import {
  applyCreditSnapshotFromServer,
  calculateTranscriptionCredits,
  deductCreditsWithSync,
  fetchCreditDetails,
  getCreditsBalance,
} from "./credits";

export type MeterOutcome =
  | { status: "charged"; credits: number }
  | { status: "nothing_due" }
  | { status: "exempt" }
  | { status: "insufficient_credits" }
  | { status: "failed" };

type ExhaustedListener = () => void;

/** A release build always has the shared speech key, so only local dev is free. */
function isDevelopmentBuild(): boolean {
  return Boolean((import.meta as any).env?.DEV);
}

export interface TranscriptionMeterDeps {
  calculateCredits: (seconds: number) => Promise<number>;
  deduct: (
    amount: number,
    source: string,
    description: string,
    metadata?: Record<string, unknown>,
  ) => Promise<boolean>;
  /** The last balance the server gave us (-1 = unlimited, 0 = none or not known). */
  knownBalance: () => number;
  /** Resolves whether this church pays for listening time at all. */
  resolveExempt: () => Promise<boolean>;
  isDevBuild: () => boolean;
}

const defaultDeps: TranscriptionMeterDeps = {
  calculateCredits: calculateTranscriptionCredits,
  deduct: (amount, source, description, metadata) =>
    deductCreditsWithSync("device", amount, source, description, metadata, {
      allowOffline: false,
      throwWhenUnavailable: true,
    }),
  knownBalance: getCreditsBalance,
  resolveExempt: async () => {
    const details = await fetchCreditDetails();
    // A balance that can't be read is not a free pass, but it must not stop a
    // service either: the session is charged on the next tick instead.
    if (!details) return false;
    applyCreditSnapshotFromServer(details.credits);
    return details.isAdmin === true || details.unlimited === true;
  },
  isDevBuild: isDevelopmentBuild,
};

export class TranscriptionMeter {
  private deps: TranscriptionMeterDeps;
  private sessionId = 0;
  private chargedCredits = 0;
  private charging = false;
  private exempt: boolean | null = null;
  private exemptProbe: Promise<boolean> | null = null;
  private exhaustedListeners = new Set<ExhaustedListener>();
  private sessionRequestId: string | null = null;
  /** Set once a session has been refused, so stopping it can't charge again. */
  private exhausted = false;
  /** Set once an exempt session's zero-cost row is written, so it is written once. */
  private exemptRecorded = false;

  constructor(deps: Partial<TranscriptionMeterDeps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  /** Credits already charged for the session in progress. */
  getChargedCredits(): number {
    return this.chargedCredits;
  }

  /**
   * Called when a session is told to stop because the church has run out.
   * lmDockService stops listening; the UI on screen, if any, shows the notice.
   */
  onExhausted(listener: ExhaustedListener): () => void {
    this.exhaustedListeners.add(listener);
    return () => this.exhaustedListeners.delete(listener);
  }

  /** Starts a new billing session. A reconnect must NOT call this. */
  beginSession(): void {
    this.sessionId += 1;
    this.chargedCredits = 0;
    this.charging = false;
    this.exempt = null;
    this.exemptProbe = null;
    this.exhausted = false;
    this.exemptRecorded = false;
    this.sessionRequestId =`vai-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  /**
   * Charges for the time listened so far. Safe to call on a timer: it only
   * sends the credits that the session has run past, and never two at once.
   */
  async recordElapsed(elapsedSeconds: number): Promise<MeterOutcome> {
    return this.charge(elapsedSeconds, "live");
  }

  /**
   * Final charge when a session stops. `serviceFailed` leaves a broken session
   * uncharged, as the page did: a church shouldn't pay for a stream that died.
   */
  async endSession(
    elapsedSeconds: number,
    options: { serviceFailed?: boolean } = {},
  ): Promise<MeterOutcome> {
    if (options.serviceFailed) return { status: "nothing_due" };
    if (await this.isExempt()) return this.recordExemptSession(elapsedSeconds);
    return this.charge(elapsedSeconds, "final");
  }

  /**
   * An admin or unlimited church is not charged, which used to mean nothing of
   * theirs reached the ledger at all and their Credits page looked frozen. One
   * zero-cost row per session puts the activity on the page without billing
   * for it. Written on stop only, so a long service leaves one row, not dozens.
   */
  private async recordExemptSession(elapsedSeconds: number): Promise<MeterOutcome> {
    if (this.deps.isDevBuild()) return { status: "exempt" };
    if (elapsedSeconds <= 0 || this.exemptRecorded) return { status: "exempt" };

    this.exemptRecorded = true;
    const seconds = Math.round(elapsedSeconds);
    try {
      await this.deps.deduct(0, "transcription", `Verse AI session: ${seconds}s audio`, {
        durationSec: seconds,
        source: "speech_to_scripture",
        chargeReason: "record_only",
        requestId: this.sessionRequestId ?? undefined,
      });
    } catch (err) {
      // Never let logging break a session that costs nothing anyway.
      console.warn("[TranscriptionMeter] usage record failed:", err);
    }
    return { status: "exempt" };
  }

  private async isExempt(): Promise<boolean> {
    if (this.deps.isDevBuild()) return true;
    if (this.exempt !== null) return this.exempt;
    if (!this.exemptProbe) {
      this.exemptProbe = this.deps.resolveExempt().catch(() => false);
    }
    const exempt = await this.exemptProbe;
    this.exempt = exempt;
    return exempt;
  }

  private async charge(
    elapsedSeconds: number,
    reason: "live" | "final",
  ): Promise<MeterOutcome> {
    if (elapsedSeconds <= 0) return { status: "nothing_due" };
    // Stopping an exhausted session must not retry the charge it was refused:
    // that would call back into the stop it is already running inside.
    if (this.exhausted) return { status: "insufficient_credits" };
    if (this.charging) return { status: "nothing_due" };

    // Both the lock and the session are taken before the first await. Taken
    // after one, a second tick slips past the lock while this charge is still
    // resolving, and a session restarted mid-charge is read as the same one.
    const session = this.sessionId;
    let due = 0;
    this.charging = true;
    try {
      if (await this.isExempt()) return { status: "exempt" };
      if (session !== this.sessionId) return { status: "nothing_due" };

      const target = await this.deps.calculateCredits(Math.max(1, Math.round(elapsedSeconds)));
      if (session !== this.sessionId) return { status: "nothing_due" };

      const delta = target - this.chargedCredits;
      if (delta <= 0) return { status: "nothing_due" };
      due = delta;

      const seconds = Math.round(elapsedSeconds);
      const ok = await this.deps.deduct(
        delta,
        "transcription",
        reason === "live"
          ? `Verse AI listening: ${delta} credit${delta === 1 ? "" : "s"}`
          : `Verse AI session: ${seconds}s audio`,
        {
          durationSec: seconds,
          source: "speech_to_scripture",
          chargeReason: reason,
          previouslyChargedCredits: this.chargedCredits,
          requestId: this.sessionRequestId ?? undefined,
        },
      );

      if (session !== this.sessionId) return { status: "nothing_due" };

      if (!ok) {
        this.exhausted = true;
        this.emitExhausted();
        return { status: "insufficient_credits" };
      }

      this.chargedCredits += delta;
      return { status: "charged", credits: delta };
    } catch (err) {
      console.warn("[TranscriptionMeter] charge failed:", err);
      if (session === this.sessionId && reason === "live" && this.owesMoreThanBalance(due)) {
        this.exhausted = true;
        this.emitExhausted();
        return { status: "insufficient_credits" };
      }
      return { status: "failed" };
    } finally {
      this.charging = false;
    }
  }

  /**
   * A server problem must not end a service, but it must not make listening free either: once the
   * unpaid minutes pass the last known balance, the church really has run out.
   */
  private owesMoreThanBalance(due: number): boolean {
    const balance = this.deps.knownBalance();
    // 0 with nothing charged yet means the balance was never read, not that it is empty.
    if (balance < 0 || (balance === 0 && this.chargedCredits === 0)) return false;
    return due > balance;
  }

  private emitExhausted(): void {
    for (const listener of this.exhaustedListeners) {
      try {
        listener();
      } catch (err) {
        console.warn("[TranscriptionMeter] exhausted listener failed:", err);
      }
    }
  }
}

export const transcriptionMeter = new TranscriptionMeter();
