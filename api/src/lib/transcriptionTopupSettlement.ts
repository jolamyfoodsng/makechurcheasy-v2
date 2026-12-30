/**
 * Settles Flutterwave transcription top-ups without the buyer coming back to the
 * credits page: used by the webhook and the scheduled check. Flutterwave is always
 * asked for the outcome, and crediting is once per reference.
 */
import clientPromise from "@/lib/mongodb";
import {
  findFlutterwaveTransactionById,
  findFlutterwaveTransactionByReference,
  isFlutterwaveConfigured,
  type FlutterwaveTransaction,
} from "@/lib/flutterwave";
import { creditTopup, paidForTopup } from "@/lib/transcriptionTopups";
import { reportPaymentToTelegram } from "@/lib/paymentTelegramNotifications";

export const FLUTTERWAVE_TOPUP_PREFIX = "topup_fw_";

const CHECK_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** Leaves the buyer's own return to the credits page time to finish first. */
const MIN_AGE_MS = 2 * 60 * 1000;
const MAX_PER_RUN = 40;

export type TopupSettlementStatus = "credited" | "already_credited" | "unpaid" | "unknown";

async function intentsCollection() {
  return (await clientPromise).db().collection<any>("transcription_topup_intents");
}

export async function settleTopupIntent(
  intent: Record<string, any>,
  source: string,
  transactionId = "",
): Promise<TopupSettlementStatus> {
  if (intent.status === "SUCCESSFUL") return "already_credited";
  const reference = String(intent.reference || intent._id);

  let data: FlutterwaveTransaction["data"] | undefined;
  if (transactionId) data = (await findFlutterwaveTransactionById(transactionId))?.data;
  if (!paidForTopup(data, intent)) data = (await findFlutterwaveTransactionByReference(reference))?.data;
  if (!data || !paidForTopup(data, intent)) return "unpaid";

  const seconds = Number(intent.seconds) || 3600;
  const userId = String(intent.userId);
  const amountPaid = Number(data.amount);
  const currency = String(data.currency || intent.currency);
  const { credited } = await creditTopup({
    email: intent.email,
    userId,
    seconds,
    amountPaid,
    currency,
    reference,
    packId: intent.packId,
    description: `Verified top-up purchase (${reference}): ${seconds / 3600}h (${seconds / 60} credits)`,
  });

  // Another request may hold the reference and still fail, so only a recorded credit closes the intent.
  if (!credited) {
    const recorded = await (await clientPromise).db().collection("transcription_transactions")
      .findOne({ requestId: reference, type: "credit_purchase" });
    if (!recorded) return "unpaid";
  }

  await (await intentsCollection()).updateOne(
    { reference },
    { $set: { status: "SUCCESSFUL", providerTransactionId: String(data.id ?? ""), updatedAt: new Date().toISOString() } },
  );
  if (!credited) return "already_credited";

  reportPaymentToTelegram({
    outcome: "success",
    provider: "flutterwave",
    purchase: "credits",
    reference,
    userId,
    email: intent.email,
    credits: Math.round(seconds / 60),
    amount: amountPaid,
    currency,
    source,
  });
  return "credited";
}

/** The webhook's entry point. "unknown" means no top-up was ever started with this reference. */
export async function settleTopupByReference(reference: string, transactionId = ""): Promise<TopupSettlementStatus> {
  if (!reference.startsWith(FLUTTERWAVE_TOPUP_PREFIX)) return "unknown";
  const intents = await intentsCollection();
  const intent = await intents.findOne({ reference });
  if (!intent) return "unknown";
  await intents.updateOne({ reference }, { $set: { lastWebhookAt: new Date().toISOString() } });
  return settleTopupIntent(intent, "Flutterwave webhook", transactionId);
}

/** Scheduled safety net for a buyer who never returned and whose webhook was missed. */
export async function settleRecentFlutterwaveTopups(now = new Date()) {
  if (!isFlutterwaveConfigured()) return { checked: 0 };
  const collection = await intentsCollection();
  const intents = await collection
    .find({
      status: "PENDING",
      reference: { $regex: `^${FLUTTERWAVE_TOPUP_PREFIX}` },
      createdAt: {
        $gte: new Date(now.getTime() - CHECK_WINDOW_MS).toISOString(),
        $lte: new Date(now.getTime() - MIN_AGE_MS).toISOString(),
      },
    })
    // Never-checked payments first, then the ones checked longest ago.
    .sort({ lastCheckedAt: 1, createdAt: -1 })
    .limit(MAX_PER_RUN)
    .toArray();

  const summary = { checked: 0, credited: 0, errors: 0 };
  let errorsInARow = 0;
  let lastError = "";
  for (const intent of intents) {
    summary.checked += 1;
    try {
      await collection.updateOne({ _id: intent._id }, { $set: { lastCheckedAt: new Date().toISOString() } });
      if ((await settleTopupIntent(intent, "Scheduled payment check")) === "credited") summary.credited += 1;
      errorsInARow = 0;
    } catch (error) {
      summary.errors += 1;
      errorsInARow += 1;
      lastError = error instanceof Error ? error.message : String(error);
      console.error(`[Top-up] Could not settle ${intent._id}:`, error);
      // Flutterwave itself looks unreachable.
      if (errorsInARow >= 3) break;
    }
  }
  // `error` makes the scheduled job runner send its failure alert.
  return summary.errors ? { ...summary, error: `${summary.errors} top-up check(s) failed: ${lastError}` } : summary;
}
