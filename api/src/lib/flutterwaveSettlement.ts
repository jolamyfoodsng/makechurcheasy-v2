import type { FlutterwaveTransaction } from "./flutterwave";

/**
 * Settle a stored Flutterwave checkout intent: ask Flutterwave whether the money
 * arrived, compare it with the intent, and grant the plan exactly once. Shared by
 * the customer's return page, the webhook and the scheduled check, so a church
 * gets its plan even when it never comes back to the site after paying.
 */

export type FlutterwaveIntentStatus = "CREATING" | "PENDING" | "PROCESSING" | "SUCCESSFUL" | "FAILED";

export interface FlutterwaveIntent {
  _id: string;
  reference?: string;
  userId: string;
  email?: string;
  amount?: number;
  currency?: string;
  expectedTxRef?: string;
  expectedAmount?: number;
  expectedCurrency?: string;
  metadata?: Record<string, unknown>;
  status: FlutterwaveIntentStatus;
  failureReason?: string;
  result?: Record<string, unknown>;
  createdAt?: string;
  expiresAt?: string;
  [key: string]: unknown;
}

export interface FlutterwaveIntentStore {
  /** Apply `set` only when the intent is in one of `fromStatuses`. Returns true when it changed. */
  transition(id: string, fromStatuses: FlutterwaveIntentStatus[], set: Record<string, unknown>): Promise<boolean>;
  findById(id: string): Promise<FlutterwaveIntent | null>;
}

export interface FlutterwaveSettlementDeps {
  store: FlutterwaveIntentStore;
  /** Both return null when Flutterwave has no such transaction, and throw when it cannot be asked. */
  getTransactionById: (transactionId: string) => Promise<FlutterwaveTransaction | null>;
  getTransactionByReference: (reference: string) => Promise<FlutterwaveTransaction | null>;
  completePayment: (input: {
    providerReference: string;
    userId: string;
    email: string;
    amount: number;
    currency: string;
    metadata: Record<string, any>;
  }) => Promise<Record<string, unknown>>;
  /** True when an admin already started a paid plan by hand after this checkout began. */
  activatedByAdmin?: (intent: FlutterwaveIntent) => Promise<boolean>;
  reportFailure?: (intent: FlutterwaveIntent, reason: string) => void;
  onAlreadyActivated?: (intent: FlutterwaveIntent) => Promise<void> | void;
  now?: () => Date;
}

export interface FlutterwaveSettlementOptions {
  /** Transaction ID from the webhook or return link. Only a hint: it is always checked against the intent. */
  transactionId?: string;
  /** Status in the customer's return link. Only used when Flutterwave has no transaction. */
  returnStatus?: string;
  /** Close the intent when its session has expired and Flutterwave has no payment for it. */
  closeWhenExpired?: boolean;
}

export type FlutterwaveSettlement =
  | { status: "SUCCESSFUL"; result: Record<string, unknown> }
  | { status: "PENDING"; message?: string }
  | { status: "FAILED"; reason: string };

/** FAILED is included: a customer can fail once, then pay on the same link, or pay after we gave up waiting. */
const SETTLEABLE: FlutterwaveIntentStatus[] = ["PENDING", "CREATING", "FAILED"];
const OPEN: FlutterwaveIntentStatus[] = ["PENDING", "CREATING"];
const FAILED_STATUSES = ["failed", "cancelled", "canceled"];

type Verdict =
  | { outcome: "paid"; transactionId: string; transaction: FlutterwaveTransaction }
  | { outcome: "failed"; reason: string }
  | { outcome: "pending" }
  | { outcome: "none" };

function cents(value: unknown) {
  return Math.round(Number(value) * 100);
}

/** Checkout sends Sierra Leone's new leone as the old one (see createFlutterwavePayment). */
export function chargedAmount(amount: number, currency: string) {
  const normalized = currency.trim().toUpperCase();
  if (normalized !== "SLE") return { amount, currency: normalized };
  return { amount: amount < 1000 ? amount * 1000 : amount, currency: "SLL" };
}

export function evaluateFlutterwaveTransaction(
  transaction: FlutterwaveTransaction | null,
  expected: { reference: string; amount: number; currency: string },
): Verdict {
  const data = transaction?.data;
  if (!transaction || !data) return { outcome: "none" };
  // Someone else's transaction says nothing about this payment.
  if (String(data.tx_ref || "").trim() !== expected.reference) return { outcome: "none" };

  const status = String(data.status || "").trim().toLowerCase();
  if (FAILED_STATUSES.includes(status)) return { outcome: "failed", reason: `Flutterwave payment ${status}.` };
  if (String(transaction.status || "").toLowerCase() !== "success" || status !== "successful") return { outcome: "pending" };

  const charge = chargedAmount(expected.amount, expected.currency);
  if (!Number.isFinite(cents(data.amount)) || cents(data.amount) !== cents(charge.amount)) {
    return { outcome: "failed", reason: "Payment amount mismatch." };
  }
  if (String(data.currency || "").trim().toUpperCase() !== charge.currency) {
    return { outcome: "failed", reason: "Payment currency mismatch." };
  }
  return { outcome: "paid", transactionId: String(data.id ?? ""), transaction };
}

export async function settleFlutterwaveIntent(
  intent: FlutterwaveIntent,
  deps: FlutterwaveSettlementDeps,
  options: FlutterwaveSettlementOptions = {},
): Promise<FlutterwaveSettlement> {
  const now = () => (deps.now ? deps.now() : new Date());
  const nowIso = () => now().toISOString();
  const reference = String(intent.expectedTxRef || intent.reference || intent._id);
  const amount = Number(intent.expectedAmount ?? intent.amount);
  const currency = String(intent.expectedCurrency || intent.currency || "");

  if (intent.status === "SUCCESSFUL") return { status: "SUCCESSFUL", result: intent.result || {} };
  if (intent.status === "PROCESSING") return { status: "PENDING" };

  const fail = async (reason: string): Promise<FlutterwaveSettlement> => {
    const changed = await deps.store.transition(intent._id, OPEN, { status: "FAILED", failureReason: reason, updatedAt: nowIso() });
    if (changed) deps.reportFailure?.(intent, reason);
    return { status: "FAILED", reason };
  };

  const expected = { reference, amount, currency };
  let verdict: Verdict = options.transactionId
    ? evaluateFlutterwaveTransaction(await deps.getTransactionById(options.transactionId), expected)
    : { outcome: "none" };
  if (verdict.outcome !== "paid") {
    const byReference = evaluateFlutterwaveTransaction(await deps.getTransactionByReference(reference), expected);
    if (byReference.outcome !== "none") verdict = byReference;
  }

  if (verdict.outcome === "failed") return fail(verdict.reason);
  if (verdict.outcome === "pending") return { status: "PENDING", message: "Flutterwave is still confirming the payment." };
  if (verdict.outcome === "none") {
    if (intent.status === "FAILED") return { status: "FAILED", reason: intent.failureReason || "Flutterwave payment failed." };
    const returnStatus = String(options.returnStatus || "").trim().toLowerCase();
    if (FAILED_STATUSES.includes(returnStatus)) return fail(`Flutterwave payment ${returnStatus} before completion.`);
    if (options.closeWhenExpired && intent.expiresAt && new Date(intent.expiresAt).getTime() <= now().getTime()) {
      return fail("Payment session expired.");
    }
    return { status: "PENDING", message: "Waiting for Flutterwave to confirm the payment." };
  }

  const { transactionId, transaction } = verdict;
  const claimed = await deps.store.transition(intent._id, SETTLEABLE, {
    status: "PROCESSING",
    providerTransactionId: transactionId,
    providerStatus: "successful",
    updatedAt: nowIso(),
  });
  if (!claimed) {
    const latest = await deps.store.findById(intent._id);
    if (latest?.status === "SUCCESSFUL") return { status: "SUCCESSFUL", result: latest.result || {} };
    return { status: "PENDING" };
  }

  try {
    // Do not replace a plan an admin has already set for this payment.
    const alreadyActivated = (await deps.activatedByAdmin?.(intent)) === true;
    const result = alreadyActivated
      ? { success: true, type: "subscription", alreadyActivated: true, ...pickPlan(intent) }
      : await deps.completePayment({
        providerReference: String(intent.reference || intent._id),
        userId: String(intent.userId),
        email: String(intent.email || ""),
        amount,
        currency,
        metadata: (intent.metadata || {}) as Record<string, any>,
      });
    await deps.store.transition(intent._id, ["PROCESSING"], {
      status: "SUCCESSFUL",
      failureReason: null,
      providerPayload: {
        id: transactionId,
        status: transaction.data?.status ?? null,
        amount: transaction.data?.amount ?? null,
        currency: transaction.data?.currency ?? null,
        reference: transaction.data?.tx_ref ?? null,
      },
      result,
      completedAt: nowIso(),
      updatedAt: nowIso(),
    });
    if (alreadyActivated) await deps.onAlreadyActivated?.(intent);
    return { status: "SUCCESSFUL", result };
  } catch (error) {
    await deps.store.transition(intent._id, ["PROCESSING"], { status: "PENDING", updatedAt: nowIso() });
    throw error;
  }
}

function pickPlan(intent: FlutterwaveIntent) {
  return {
    plan: intent.plan ?? intent.metadata?.plan ?? null,
    billingCycle: intent.billingCycle ?? intent.metadata?.billingCycle ?? null,
  };
}

/** Settles each intent on its own; stops early when Flutterwave itself looks unreachable. */
export async function settleOpenFlutterwaveIntents(
  intents: FlutterwaveIntent[],
  settle: (intent: FlutterwaveIntent) => Promise<FlutterwaveSettlement>,
) {
  const summary = { checked: 0, activated: 0, failed: 0, errors: 0 };
  let errorsInARow = 0;
  let lastError = "";
  for (const intent of intents) {
    summary.checked += 1;
    try {
      const settlement = await settle(intent);
      errorsInARow = 0;
      if (settlement.status === "SUCCESSFUL") summary.activated += 1;
      if (settlement.status === "FAILED" && intent.status !== "FAILED") summary.failed += 1;
    } catch (error) {
      summary.errors += 1;
      errorsInARow += 1;
      lastError = error instanceof Error ? error.message : String(error);
      console.error(`[Flutterwave] Could not settle ${intent._id}:`, error);
      if (errorsInARow >= 3) break;
    }
  }
  // `error` makes the scheduled job runner send its failure alert.
  return summary.errors ? { ...summary, error: `${summary.errors} payment check(s) failed: ${lastError}` } : summary;
}
