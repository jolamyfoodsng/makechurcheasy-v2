import clientPromise from "@/lib/mongodb";
import { COLLECTIONS } from "@/lib/db";
import {
  findFlutterwaveTransactionById,
  findFlutterwaveTransactionByReference,
  isFlutterwaveConfigured,
} from "@/lib/flutterwave";
import { completeFlutterwavePayment } from "@/lib/completeMtnMomoPayment";
import { completeHoursPurchase } from "@/lib/multistreamHoursPayments";
import { MULTISTREAM_HOURS_PURCHASE } from "@/lib/multistreamHours";
import { paymentReceiptEmail, sendEmail } from "@/lib/emailTemplates";
import { formatPlanName } from "@/lib/telegramNotifications";
import { paymentDetailsFromIntent, reportPaymentToTelegram } from "@/lib/paymentTelegramNotifications";
import {
  settleFlutterwaveIntent,
  settleOpenFlutterwaveIntents,
  type FlutterwaveIntent,
  type FlutterwaveSettlementDeps,
} from "@/lib/flutterwaveSettlement";

const CHECK_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** Leaves the customer's own return page time to finish first. */
const MIN_AGE_MS = 2 * 60 * 1000;
const MAX_PER_RUN = 40;

export async function getFlutterwaveIntentsCollection() {
  const db = (await clientPromise).db();
  return db.collection<any>(COLLECTIONS.FLUTTERWAVE_INTENTS);
}

/** The admin's plan email does not confirm the payment itself, so the church still gets a receipt. */
async function sendReceipt(intent: FlutterwaveIntent) {
  const email = String(intent.email || "").trim();
  if (!email) return;
  const amount = Number(intent.expectedAmount ?? intent.amount);
  await sendEmail(paymentReceiptEmail({
    userName: "there",
    userEmail: email,
    planName: formatPlanName(String(intent.plan || intent.metadata?.plan || "")),
    amount: `${intent.expectedCurrency || intent.currency} ${amount}`,
    billingCycle: String(intent.billingCycle || intent.metadata?.billingCycle || "monthly"),
    paidAt: new Date().toISOString(),
    receiptNumber: String(intent.reference || intent._id),
  }));
}

/** Wires settlement to MongoDB, Flutterwave and the shared plan-completion path. */
export async function createFlutterwaveSettlementDeps(source: string): Promise<FlutterwaveSettlementDeps> {
  const db = (await clientPromise).db();
  const intents = await getFlutterwaveIntentsCollection();
  const report = (intent: FlutterwaveIntent, outcome: "success" | "failed", extra: { source: string; failureReason?: string }) =>
    reportPaymentToTelegram(paymentDetailsFromIntent(intent, {
      outcome,
      provider: "flutterwave",
      reference: String(intent.reference || intent._id),
      ...extra,
    }));
  return {
    store: {
      async transition(id, fromStatuses, set) {
        const result = await intents.updateOne({ _id: id, status: { $in: fromStatuses } }, { $set: set });
        return result.modifiedCount === 1;
      },
      async findById(id) {
        return (await intents.findOne({ _id: id })) as FlutterwaveIntent | null;
      },
    },
    getTransactionById: findFlutterwaveTransactionById,
    getTransactionByReference: findFlutterwaveTransactionByReference,
    completePayment: (input) => (input.metadata.type === MULTISTREAM_HOURS_PURCHASE
      ? completeHoursPurchase({
        provider: "flutterwave",
        reference: input.providerReference,
        userId: input.userId,
        email: input.email,
        hours: Number(input.metadata.hours),
        amount: input.amount,
        currency: input.currency,
        source,
      })
      : completeFlutterwavePayment(input)) as Promise<Record<string, unknown>>,
    async activatedByAdmin(intent) {
      // A plan set by an admin does not cover extra hours the church paid for.
      if (!intent.createdAt || intent.metadata?.type === MULTISTREAM_HOURS_PURCHASE) return false;
      const manual = await db.collection("billing_transactions").findOne({
        userId: String(intent.userId),
        paymentProvider: "admin_collected",
        status: "success",
        createdAt: { $gte: intent.createdAt },
      });
      return Boolean(manual);
    },
    reportFailure: (intent, failureReason) => report(intent, "failed", { source, failureReason }),
    async onAlreadyActivated(intent) {
      report(intent, "success", { source: `${source} (plan already set by an admin)` });
      await sendReceipt(intent).catch((error) => console.error("[Flutterwave] Receipt email failed:", error));
    },
  };
}

/**
 * Scheduled safety net: finds churches that paid but never returned to the site,
 * and whose webhook was missed, then gives them the plan they paid for.
 */
export async function settleRecentFlutterwavePayments(now = new Date()) {
  if (!isFlutterwaveConfigured()) return { checked: 0 };
  const collection = await getFlutterwaveIntentsCollection();
  const intents = (await collection
    .find({
      status: { $in: ["PENDING", "FAILED"] },
      // Without a payment link the customer had nothing to pay on.
      paymentUrl: { $exists: true },
      createdAt: {
        $gte: new Date(now.getTime() - CHECK_WINDOW_MS).toISOString(),
        $lte: new Date(now.getTime() - MIN_AGE_MS).toISOString(),
      },
    })
    // Never-checked payments first, then the ones checked longest ago.
    .sort({ lastCheckedAt: 1, createdAt: -1 })
    .limit(MAX_PER_RUN)
    .toArray()) as FlutterwaveIntent[];
  if (!intents.length) return { checked: 0 };

  const deps = await createFlutterwaveSettlementDeps("Scheduled payment check");
  return settleOpenFlutterwaveIntents(intents, async (intent) => {
    await collection.updateOne({ _id: intent._id }, { $set: { lastCheckedAt: new Date().toISOString() } });
    return settleFlutterwaveIntent(intent, deps);
  });
}
