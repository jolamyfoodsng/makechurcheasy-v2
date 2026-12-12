import {
  evaluateBachsCheckout,
  type BachsCheckoutSession,
} from "./bachs";

/**
 * Settle a stored Bachs.io checkout intent: re-read the checkout session from
 * Bachs, compare it with the intent, and grant the plan exactly once. Shared by
 * the customer's status check and the webhook so both apply the same rules.
 */

export type BachsIntentStatus = "CREATING" | "PENDING" | "PROCESSING" | "SUCCESSFUL" | "FAILED";

export interface BachsIntent {
  _id: string;
  reference: string;
  userId: string;
  email?: string;
  expectedAmount: number;
  expectedCurrency: string;
  providerCheckoutId?: string | null;
  metadata?: Record<string, unknown>;
  status: BachsIntentStatus;
  failureReason?: string;
  result?: Record<string, unknown>;
  expiresAt?: string;
  [key: string]: unknown;
}

/** The two Mongo operations settlement needs, so tests can use an in-memory store. */
export interface BachsIntentStore {
  /** Apply `set` only when the intent is in one of `fromStatuses`. Returns true when it changed. */
  transition(id: string, fromStatuses: BachsIntentStatus[], set: Record<string, unknown>): Promise<boolean>;
  findById(id: string): Promise<BachsIntent | null>;
}

export interface BachsSettlementDeps {
  store: BachsIntentStore;
  getCheckoutSession: (checkoutId: string) => Promise<BachsCheckoutSession>;
  completePayment: (input: {
    providerReference: string;
    userId: string;
    email: string;
    amount: number;
    currency: string;
    metadata: Record<string, any>;
  }) => Promise<Record<string, unknown>>;
  reportFailure?: (intent: BachsIntent, reason: string) => void;
  now?: () => Date;
}

export type BachsSettlement =
  | { status: "SUCCESSFUL"; result: Record<string, unknown> }
  | { status: "PENDING"; message?: string }
  | { status: "FAILED"; reason: string };

const OPEN_STATUSES: BachsIntentStatus[] = ["PENDING", "CREATING"];

export async function settleBachsIntent(intent: BachsIntent, deps: BachsSettlementDeps): Promise<BachsSettlement> {
  const nowIso = () => (deps.now ? deps.now() : new Date()).toISOString();

  if (intent.status === "SUCCESSFUL" && intent.result) return { status: "SUCCESSFUL", result: intent.result };
  if (intent.status === "FAILED") return { status: "FAILED", reason: intent.failureReason || "Bachs.io payment failed." };
  if (intent.status === "PROCESSING") return { status: "PENDING" };
  if (!intent.providerCheckoutId) return { status: "PENDING", message: "Waiting for Bachs.io to open the checkout." };

  const session = await deps.getCheckoutSession(intent.providerCheckoutId);
  const verdict = evaluateBachsCheckout(session, {
    reference: intent.reference,
    amount: intent.expectedAmount,
    currency: intent.expectedCurrency,
    checkoutId: intent.providerCheckoutId,
  });

  if (verdict.outcome === "pending") {
    await deps.store.transition(intent._id, OPEN_STATUSES, {
      providerStatus: String(session.status || ""),
      providerPaymentStatus: session.payment_status ?? null,
      updatedAt: nowIso(),
    });
    return { status: "PENDING", message: verdict.reason };
  }

  if (verdict.outcome === "failed") {
    const changed = await deps.store.transition(intent._id, OPEN_STATUSES, {
      status: "FAILED",
      failureReason: verdict.reason,
      providerStatus: String(session.status || ""),
      updatedAt: nowIso(),
    });
    if (changed) deps.reportFailure?.(intent, verdict.reason);
    return { status: "FAILED", reason: verdict.reason };
  }

  const claimed = await deps.store.transition(intent._id, OPEN_STATUSES, {
    status: "PROCESSING",
    providerStatus: String(session.status || ""),
    providerPaymentId: verdict.paymentId,
    updatedAt: nowIso(),
  });
  if (!claimed) {
    const latest = await deps.store.findById(intent._id);
    if (latest?.status === "SUCCESSFUL" && latest.result) return { status: "SUCCESSFUL", result: latest.result };
    return { status: "PENDING" };
  }

  try {
    const result = await deps.completePayment({
      providerReference: intent.reference,
      userId: String(intent.userId),
      email: String(intent.email || ""),
      amount: Number(intent.expectedAmount),
      currency: String(intent.expectedCurrency),
      metadata: (intent.metadata || {}) as Record<string, any>,
    });
    await deps.store.transition(intent._id, ["PROCESSING"], {
      status: "SUCCESSFUL",
      providerPayload: {
        checkoutId: session.checkout_id ?? intent.providerCheckoutId,
        paymentId: verdict.paymentId,
        status: session.status ?? null,
        paymentStatus: session.payment_status ?? null,
        amount: session.amount ?? null,
        currency: session.currency ?? null,
        paymentMethod: session.payment_method ?? null,
        reference: session.reference ?? null,
      },
      result,
      completedAt: nowIso(),
      updatedAt: nowIso(),
    });
    return { status: "SUCCESSFUL", result };
  } catch (error) {
    await deps.store.transition(intent._id, ["PROCESSING"], { status: "PENDING", updatedAt: nowIso() });
    throw error;
  }
}
